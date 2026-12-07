/** Application responsibility prototype. UI permission controls are demonstration only. */
import Box from "@oxygen-ui/react/Box";
import Chip from "@oxygen-ui/react/Chip";
import Typography from "@oxygen-ui/react/Typography";
import React, { FunctionComponent, ReactElement, useEffect, useState } from "react";
import { Button, Form, Header, Message, Segment, Table } from "semantic-ui-react";
import {
    ApprovalStep,
    GovernanceScheduleInterface,
    MONTH_OPTIONS,
    PICAssignment,
    PICChange,
    PICPermissionMode,
    PICUser,
    QUARTER_OPTIONS,
    ScheduleFrequency,
    assignmentFingerprint,
    defaultSchedule,
    emptyAssignment,
    findPICSoDConflict,
    formatScheduleSummary,
    getExcludedUserIdsForDrafter,
    getExcludedUserIdsForStep,
    insertApprovalStep,
    isSelectableUser,
    isUAMConfigured,
    isUAMSectionTouched,
    isUARConfigured,
    isUARSectionTouched,
    moveApprovalStep,
    picUserLabel,
    readPICAssignment,
    removeApprovalStep
} from "./application-pic-model";
import ApplicationPICUserPicker from "./application-pic-user-picker";

interface PICPermissionPreviewProps {
    mode: PICPermissionMode;
    onChange: (mode: PICPermissionMode) => void;
}

export const PICPermissionPreview: FunctionComponent<PICPermissionPreviewProps> = ({
    mode,
    onChange
}: PICPermissionPreviewProps): ReactElement => (
    <Segment secondary data-componentid="application-pic-permission-preview">
        <Form>
            <Form.Select
                label="Simulasi permission tab UAM UAR"
                aria-label="Simulasi permission tab UAM UAR"
                value={ mode }
                options={ [
                    { key: "none", text: "Tanpa akses — tab disembunyikan", value: "none" },
                    { key: "view", text: "View — hanya melihat", value: "view" },
                    { key: "update", text: "View + Update — dapat mengubah", value: "update" }
                ] }
                onChange={ (_event: React.SyntheticEvent, data: { value?: unknown }): void =>
                    onChange(data.value as PICPermissionMode)
                }
            />
        </Form>
        <p>
            Mockup: kontrol ini bukan permission WSO2. Mapping disimpan di browser. Pencarian user menggunakan API WSO2.
        </p>
    </Segment>
);

interface ApplicationPICProps {
    storageKey: string;
    applicationId: string;
    canView: boolean;
    canUpdate: boolean;
}

type PositionKey = "drafterUAM" | "drafterUAR";
type StepsKey = "aoSteps" | "bpoSteps";
type ScheduleKey = "uamSchedule" | "uarSchedule";

const positions: { key: PositionKey; label: string }[] = [
    { key: "drafterUAM", label: "Drafter UAM" },
    { key: "drafterUAR", label: "Drafter UAR" }
];

const ApplicationPIC: FunctionComponent<ApplicationPICProps> = ({
    storageKey,
    applicationId,
    canView,
    canUpdate
}: ApplicationPICProps): ReactElement => {
    const [ saved, setSaved ] = useState<PICAssignment>(emptyAssignment);
    const [ draft, setDraft ] = useState<PICAssignment>(emptyAssignment);
    const [ loaded, setLoaded ] = useState<boolean>(false);
    const [ error, setError ] = useState<string>("");
    const [ notice, setNotice ] = useState<string>("");

    useEffect((): void => {
        setLoaded(false);
        setError("");
        setNotice("");
        try {
            const value: PICAssignment = readPICAssignment(window.localStorage.getItem(storageKey));

            setSaved(value);
            setDraft(value);
            setLoaded(true);
        } catch {
            setError("Mapping browser tidak dapat dibaca. Data lama tidak ditimpa.");
        }
    }, [ storageKey ]);

    useEffect((): void => {
        if (!canUpdate) {
            setDraft(saved);
            setNotice("");
        }
    }, [ canUpdate, saved ]);

    const changed: boolean = assignmentFingerprint(draft) !== assignmentFingerprint(saved);
    const sodConflict: string | null = findPICSoDConflict(draft);
    const uamTouched: boolean = isUAMSectionTouched(draft);
    const uarTouched: boolean = isUARSectionTouched(draft);
    const uamReady: boolean = isUAMConfigured(draft);
    const uarReady: boolean = isUARConfigured(draft);
    const complete: boolean =
        !sodConflict &&
        (uamReady || uarReady) &&
        (!uamTouched || uamReady) &&
        (!uarTouched || uarReady);

    const updateSteps = (key: StepsKey, transform: (steps: ApprovalStep[]) => ApprovalStep[]): void => {
        if (!canView || !canUpdate || !loaded) {
            return;
        }
        setDraft((current: PICAssignment): PICAssignment => {
            const nextSteps: ApprovalStep[] = transform(current[key]);

            return {
                ...current,
                [key]: nextSteps,
                [key === "aoSteps" ? "ao" : "bpo"]: nextSteps[0]?.userId || ""
            };
        });
        setNotice("");
    };

    const updateSchedule = (
        key: ScheduleKey,
        updater: (schedule: GovernanceScheduleInterface) => GovernanceScheduleInterface
    ): void => {
        if (!canView || !canUpdate || !loaded) {
            return;
        }
        setDraft((current: PICAssignment): PICAssignment => ({
            ...current,
            [key]: updater(current[key] ?? defaultSchedule("QUARTERLY"))
        }));
        setNotice("");
    };

    const save = (): void => {
        if (!canView || !canUpdate || !loaded || !changed) {
            return;
        }
        setError("");
        setNotice("");
        if (sodConflict) {
            setError(sodConflict);

            return;
        }
        if (!complete) {
            setError(
                "Lengkapi minimal satu modul (UAM atau UAR): pilih Drafter, minimal satu tahap AO/BPO valid, "
                + "dan tentukan jadwal aktif beserta periode."
            );

            return;
        }
        try {
            if (JSON.stringify(readPICAssignment(window.localStorage.getItem(storageKey))) !== JSON.stringify(saved)) {
                setError("Mapping berubah di tab browser lain. Buka ulang tab UAM UAR sebelum menyimpan.");

                return;
            }
            const next: PICAssignment = {
                ...draft,
                history: [
                    {
                        newAO: draft.ao,
                        newAOSteps: draft.aoSteps,
                        newBPO: draft.bpo,
                        newBPOSteps: draft.bpoSteps,
                        newDrafterUAM: draft.drafterUAM,
                        newDrafterUAR: draft.drafterUAR,
                        newUamSchedule: draft.uamSchedule,
                        newUarSchedule: draft.uarSchedule,
                        oldAO: saved.ao,
                        oldAOSteps: saved.aoSteps,
                        oldBPO: saved.bpo,
                        oldBPOSteps: saved.bpoSteps,
                        oldDrafterUAM: saved.drafterUAM,
                        oldDrafterUAR: saved.drafterUAR,
                        oldUamSchedule: saved.uamSchedule,
                        oldUarSchedule: saved.uarSchedule,
                        time: new Date().toISOString()
                    },
                    ...saved.history
                ]
            };

            window.localStorage.setItem(storageKey, JSON.stringify(next));
            setSaved(next);
            setDraft(next);
            setNotice("Mapping & jadwal UAM UAR berhasil disimpan di browser untuk aplikasi ini.");
        } catch {
            setError("Gagal menyimpan mapping. Perubahan belum disimpan.");
        }
    };

    const renderPosition = (key: PositionKey, stepsKey: StepsKey): ReactElement => {
        const label: string = positions.find((position: { key: PositionKey; label: string }) => position.key === key)
            ?.label || key;
        const user: PICUser | undefined = draft.users[draft[key]];
        const excludedIds: string[] = getExcludedUserIdsForDrafter(draft[stepsKey]);

        return (
            <div key={ key } style={ { flex: "1 1 280px", minWidth: 0 } }>
                { canUpdate && loaded ? (
                    <ApplicationPICUserPicker
                        label={ label }
                        value={ isSelectableUser(user) ? user : null }
                        excludeUserIds={ excludedIds }
                        onChange={ (selected: PICUser | null): void => {
                            setDraft((current: PICAssignment): PICAssignment => ({
                                ...current,
                                [key]: selected?.id || "",
                                users: selected ? { ...current.users, [selected.id]: selected } : current.users
                            }));
                            setNotice("");
                        } }
                    />
                ) : (
                    <Form.Input label={ label } readOnly value={ picUserLabel(draft[key], draft.users) } />
                ) }
                { draft[key] && !isSelectableUser(user) && (
                    <p style={ { marginTop: 8 } }>
                        Nilai tersimpan: { picUserLabel(draft[key], draft.users) }. Pilih ulang user WSO2 sebelum
                        menyimpan.
                    </p>
                ) }
            </div>
        );
    };

    const renderScheduleConfig = (scheduleKey: ScheduleKey, processLabel: string): ReactElement => {
        const schedule: GovernanceScheduleInterface = draft[scheduleKey] ?? defaultSchedule("QUARTERLY");
        const isQuarterly: boolean = schedule.frequency === "QUARTERLY";
        const periodChoices: { value: string; label: string }[] = isQuarterly
            ? QUARTER_OPTIONS.map((q: string): { value: string; label: string } => ({ label: q, value: q }))
            : MONTH_OPTIONS;

        const togglePeriod = (periodValue: string): void => {
            updateSchedule(scheduleKey, (current: GovernanceScheduleInterface): GovernanceScheduleInterface => {
                const exists: boolean = current.selectedPeriods.includes(periodValue);
                const nextPeriods: string[] = exists
                    ? current.selectedPeriods.filter((item: string): boolean => item !== periodValue)
                    : [ ...current.selectedPeriods, periodValue ].sort();

                return { ...current, selectedPeriods: nextPeriods };
            });
        };

        return (
            <Box
                data-componentid={ `application-pic-schedule-${processLabel.toLowerCase()}` }
                sx={ {
                    bgcolor: "background.paper",
                    border: "1px solid",
                    borderColor: "divider",
                    borderRadius: 2,
                    mt: 3,
                    p: 2.5
                } }
            >
                <Box sx={ { alignItems: "center", display: "flex", flexWrap: "wrap", gap: 2, justifyContent: "space-between", mb: 2 } }>
                    <Box>
                        <Typography variant="subtitle1" fontWeight={ 600 }>
                            Set Waktu / Jadwal Periode { processLabel }
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                            Menentukan periode aktif ({ processLabel }) untuk notifikasi pengingat di halaman { processLabel }.
                        </Typography>
                    </Box>
                    { canUpdate && loaded ? (
                        <Form.Checkbox
                            toggle
                            label={ schedule.isActive ? "Jadwal Aktif" : "Jadwal Nonaktif" }
                            checked={ schedule.isActive }
                            onChange={ (_event: React.FormEvent, data: { checked?: boolean }): void =>
                                updateSchedule(scheduleKey, (current: GovernanceScheduleInterface) => ({
                                    ...current,
                                    isActive: Boolean(data.checked)
                                }))
                            }
                        />
                    ) : (
                        <Chip
                            size="small"
                            color={ schedule.isActive ? "success" : "default" }
                            label={ formatScheduleSummary(schedule) }
                        />
                    ) }
                </Box>
                { schedule.isActive && (
                    <Box sx={ { display: "flex", flexDirection: "column", gap: 2 } }>
                        <Box sx={ { alignItems: "flex-end", display: "flex", flexWrap: "wrap", gap: 2 } }>
                            <Form.Select
                                label="Frekuensi Periode"
                                disabled={ !canUpdate || !loaded }
                                value={ schedule.frequency }
                                options={ [
                                    { key: "QUARTERLY", text: "Quartal (Q1, Q2, Q3, Q4)", value: "QUARTERLY" },
                                    { key: "MONTHLY", text: "Monthly (Bulanan Jan–Des)", value: "MONTHLY" }
                                ] }
                                onChange={ (_event: React.SyntheticEvent, data: { value?: unknown }): void => {
                                    const nextFreq: ScheduleFrequency = data.value as ScheduleFrequency;

                                    updateSchedule(scheduleKey, (current: GovernanceScheduleInterface) => ({
                                        ...defaultSchedule(nextFreq),
                                        isActive: current.isActive
                                    }));
                                } }
                            />
                            <Form.Input
                                label="Batas Hari Jatuh Tempo (1–28)"
                                type="number"
                                min={ 1 }
                                max={ 28 }
                                disabled={ !canUpdate || !loaded }
                                value={ schedule.dueDayOfPeriod }
                                onChange={ (_event: React.ChangeEvent<HTMLInputElement>, data: { value: string }): void => {
                                    const parsed: number = Math.max(1, Math.min(28, Number(data.value) || 1));

                                    updateSchedule(scheduleKey, (current: GovernanceScheduleInterface) => ({
                                        ...current,
                                        dueDayOfPeriod: parsed
                                    }));
                                } }
                            />
                        </Box>
                        <Box>
                            <Typography variant="caption" color="text.secondary" display="block" sx={ { mb: 1 } }>
                                Pilih periode aktif ({ isQuarterly ? "Quartal" : "Bulan" }):
                            </Typography>
                            <Box sx={ { display: "flex", flexWrap: "wrap", gap: 1 } }>
                                { periodChoices.map((choice: { value: string; label: string }): ReactElement => {
                                    const active: boolean = schedule.selectedPeriods.includes(choice.value);

                                    return (
                                        <Chip
                                            key={ choice.value }
                                            label={ choice.label }
                                            color={ active ? "primary" : "default" }
                                            variant={ active ? "filled" : "outlined" }
                                            disabled={ !canUpdate || !loaded }
                                            onClick={ canUpdate && loaded ? (): void => togglePeriod(choice.value) : undefined }
                                        />
                                    );
                                }) }
                            </Box>
                            { schedule.selectedPeriods.length === 0 && (
                                <Typography variant="caption" color="error" display="block" sx={ { mt: 1 } }>
                                    Pilih minimal satu periode { isQuarterly ? "quartal" : "bulan" }.
                                </Typography>
                            ) }
                        </Box>
                    </Box>
                ) }
            </Box>
        );
    };

    const flowLabel = (steps: ApprovalStep[], role: string): string =>
        steps.map((step: ApprovalStep, index: number): string =>
            `${role} ${index + 1}: ${picUserLabel(step.userId, draft.users)}`
        ).join(" → ");

    const renderApprovalLayout = (
        drafter: PositionKey,
        key: StepsKey,
        role: string,
        scheduleKey: ScheduleKey,
        processLabel: string
    ): ReactElement => (
        <Box>
            <Box sx={ { maxWidth: 460, mb: 3 } }>{ renderPosition(drafter, key) }</Box>
            <Box
                sx={ {
                    bgcolor: "background.paper",
                    border: "1px solid",
                    borderColor: "divider",
                    borderRadius: 2,
                    overflowX: "auto",
                    p: { md: 4, xs: 2 }
                } }
            >
                <Box sx={ { alignItems: "center", display: "flex", minWidth: "100%", py: 1, width: "max-content" } }>
                    { draft[key].map((step: ApprovalStep, index: number): ReactElement => {
                        const user: PICUser | undefined = draft.users[step.userId];
                        const excludedIds: string[] = getExcludedUserIdsForStep(draft[drafter], draft[key], step.id);

                        return (
                            <React.Fragment key={ step.id }>
                                <Box sx={ { flexShrink: 0, width: 400 } }>
                                    <Typography variant="body2" sx={ { mb: 2 } }>
                                        Step { index + 1 } — { role } { index + 1 }
                                    </Typography>
                                    <Box
                                        sx={ {
                                            bgcolor: "background.paper",
                                            border: "1px solid",
                                            borderColor: "#d4d9e8",
                                            borderRadius: 2,
                                            minHeight: 180,
                                            pb: 2,
                                            position: "relative",
                                            pt: 4,
                                            px: 3
                                        } }
                                    >
                                        { canUpdate && loaded && (
                                            <Button
                                                type="button"
                                                size="mini"
                                                circular
                                                icon="close"
                                                aria-label={ `Hapus ${role} tahap ${index + 1}` }
                                                title="Hapus tahap"
                                                disabled={ draft[key].length <= 1 }
                                                style={ { position: "absolute", right: -9, top: -10 } }
                                                onClick={ (): void =>
                                                    updateSteps(key, (steps: ApprovalStep[]) =>
                                                        removeApprovalStep(steps, step.id)
                                                    )
                                                }
                                            />
                                        ) }
                                        { canUpdate && loaded ? (
                                            <ApplicationPICUserPicker
                                                label={ `Users — ${role} ${index + 1}` }
                                                value={ isSelectableUser(user) ? user : null }
                                                excludeUserIds={ excludedIds }
                                                onChange={ (selected: PICUser | null): void => {
                                                    if (!canView || !canUpdate || !loaded) {
                                                        return;
                                                    }
                                                    setDraft((current: PICAssignment): PICAssignment => {
                                                        const steps: ApprovalStep[] = current[key].map(
                                                            (entry: ApprovalStep): ApprovalStep =>
                                                                entry.id === step.id
                                                                    ? { ...entry, userId: selected?.id || "" }
                                                                    : entry
                                                        );

                                                        return {
                                                            ...current,
                                                            [key]: steps,
                                                            [key === "aoSteps" ? "ao" : "bpo"]: steps[0].userId,
                                                            users: selected
                                                                ? { ...current.users, [selected.id]: selected }
                                                                : current.users
                                                        };
                                                    });
                                                    setNotice("");
                                                } }
                                            />
                                        ) : (
                                            <Form.Input
                                                readOnly
                                                label={ `Users — ${role} ${index + 1}` }
                                                value={ picUserLabel(step.userId, draft.users) }
                                            />
                                        ) }
                                        { step.userId && !isSelectableUser(user) && (
                                            <Typography variant="caption" display="block">
                                                Tersimpan: { picUserLabel(step.userId, draft.users) }. Pilih ulang user
                                                WSO2 sebelum Simpan.
                                            </Typography>
                                        ) }
                                        { canUpdate && loaded && (
                                            <Box sx={ { display: "flex", justifyContent: "space-between", mt: 2 } }>
                                                <Button
                                                    type="button"
                                                    size="mini"
                                                    disabled={ index === 0 }
                                                    aria-label={ `Pindahkan ${role} tahap ${index + 1} ke kiri` }
                                                    onClick={ (): void =>
                                                        updateSteps(key, (steps: ApprovalStep[]) =>
                                                            moveApprovalStep(steps, index, -1)
                                                        )
                                                    }
                                                >
                                                    ← Geser kiri
                                                </Button>
                                                <Button
                                                    type="button"
                                                    size="mini"
                                                    disabled={ index === draft[key].length - 1 }
                                                    aria-label={ `Pindahkan ${role} tahap ${index + 1} ke kanan` }
                                                    onClick={ (): void =>
                                                        updateSteps(key, (steps: ApprovalStep[]) =>
                                                            moveApprovalStep(steps, index, 1)
                                                        )
                                                    }
                                                >
                                                    Geser kanan →
                                                </Button>
                                            </Box>
                                        ) }
                                    </Box>
                                </Box>
                                <Box
                                    sx={ {
                                        alignItems: "center",
                                        display: "flex",
                                        flexShrink: 0,
                                        mt: 5,
                                        position: "relative",
                                        px: 1,
                                        width: 110
                                    } }
                                >
                                    <svg viewBox="0 0 100 24" width="100%" height="24" fill="none" aria-hidden="true">
                                        <path d="M0 12H86" stroke="#606060" strokeWidth="2" />
                                        <path d="M86 7L97 12L86 17Z" fill="#606060" />
                                    </svg>
                                    { canUpdate && loaded && (
                                        <Button
                                            type="button"
                                            circular
                                            size="mini"
                                            aria-label={ `Tambah tahap ${role} setelah tahap ${index + 1}` }
                                            title={ `Tambah ${role} setelah tahap ${index + 1}` }
                                            style={ {
                                                background: "#606060",
                                                color: "white",
                                                left: "50%",
                                                margin: 0,
                                                minHeight: 26,
                                                minWidth: 26,
                                                padding: "6px",
                                                position: "absolute",
                                                transform: "translateX(-50%)"
                                            } }
                                            onClick={ (): void =>
                                                updateSteps(key, (steps: ApprovalStep[]) =>
                                                    insertApprovalStep(steps, index)
                                                )
                                            }
                                        >
                                            +
                                        </Button>
                                    ) }
                                </Box>
                            </React.Fragment>
                        );
                    }) }
                    <Box sx={ { alignItems: "center", display: "flex", flexDirection: "column", gap: 1, mt: 5 } }>
                        <Box
                            role="img"
                            aria-label="Akhir alur approval"
                            sx={ {
                                bgcolor: "#96e6b3",
                                borderRadius: "50%",
                                display: "grid",
                                height: 56,
                                placeItems: "center",
                                width: 56
                            } }
                        >
                            <svg viewBox="0 0 32 32" width="30" height="30" fill="none" aria-hidden="true">
                                <path
                                    d="M7 16L13 22L25 10"
                                    stroke="#32965b"
                                    strokeWidth="2.8"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                />
                            </svg>
                        </Box>
                        <Typography variant="caption">Approved</Typography>
                    </Box>
                </Box>
            </Box>
            <Typography variant="body2" sx={ { mt: 2 } }>
                Urutan: Drafter → { flowLabel(draft[key], role) } → Approved (Handover IT Telin)
            </Typography>
            <Typography variant="caption" sx={ { color: "text.secondary", display: "block", mt: 1 } }>
                SoD aktif: user yang menjadi Drafter tidak dapat dipilih sebagai { role } (dan sebaliknya); tiap tahap
                unik. Return berjalan mundur satu tingkat ({ role } N → { role } N-1 → ... → Drafter).
            </Typography>
            { renderScheduleConfig(scheduleKey, processLabel) }
        </Box>
    );

    if (!canView) {
        return null;
    }

    return (
        <Segment basic data-componentid="application-pic">
            <Header as="h3">UAM UAR</Header>
            <p>Application ID: { applicationId }. Setiap posisi diisi satu user WSO2 (SoD Mutual Exclusion aktif).</p>
            <Message info>
                Daftar user dibaca dari WSO2 SCIM2. Konfigurasi PIC dan jadwal (Quartal / Bulanan) tersimpan di browser
                serta langsung menyaring daftar aplikasi dan notifikasi jadwal di halaman UAM & UAR.
            </Message>
            { !canUpdate && (
                <Message>Mode baca. Pengubahan membutuhkan View + Update dan aplikasi yang dapat diedit.</Message>
            ) }
            { sodConflict && <Message negative role="alert" content={ sodConflict } /> }
            { error && error !== sodConflict && <Message negative role="alert" content={ error } /> }
            { notice && <Message positive role="status" content={ notice } /> }
            <Form
                onSubmit={ (event: React.FormEvent): void => {
                    event.preventDefault();
                    save();
                } }
            >
                <Segment data-componentid="application-pic-uam">
                    <Box sx={ { alignItems: "center", display: "flex", justifyContent: "space-between", mb: 1 } }>
                        <Header as="h4" style={ { margin: 0 } }>User Access Management (UAM)</Header>
                        <Chip
                            size="small"
                            color={ uamReady ? "success" : "default" }
                            label={ uamReady ? "Siap tampil di menu UAM" : "Belum lengkap" }
                        />
                    </Box>
                    <p>
                        Drafter UAM → rangkaian Application Owner (AO 1..N) berurutan. Return mundur satu tingkat
                        (AO N → AO N-1 → ... → AO 1 → Drafter UAM).
                    </p>
                    { renderApprovalLayout("drafterUAM", "aoSteps", "AO", "uamSchedule", "UAM") }
                </Segment>
                <Segment data-componentid="application-pic-uar">
                    <Box sx={ { alignItems: "center", display: "flex", justifyContent: "space-between", mb: 1 } }>
                        <Header as="h4" style={ { margin: 0 } }>User Access Review (UAR)</Header>
                        <Chip
                            size="small"
                            color={ uarReady ? "success" : "default" }
                            label={ uarReady ? "Siap tampil di menu UAR" : "Belum lengkap" }
                        />
                    </Box>
                    <p>
                        Drafter UAR → rangkaian Business Process Owner (BPO 1..N) berurutan. Return mundur satu tingkat
                        (BPO N → BPO N-1 → ... → BPO 1 → Drafter UAR).
                    </p>
                    { renderApprovalLayout("drafterUAR", "bpoSteps", "BPO", "uarSchedule", "UAR") }
                </Segment>
                { canUpdate && (
                    <div style={ { marginTop: 20 } }>
                        <Button type="submit" primary disabled={ !loaded || !changed || !complete }>
                            Simpan
                        </Button>
                        <Button
                            type="button"
                            disabled={ !changed }
                            onClick={ (): void => {
                                setDraft(saved);
                                setError("");
                                setNotice("");
                            } }
                        >
                            Batalkan perubahan
                        </Button>
                    </div>
                ) }
            </Form>
            <Header as="h4">Riwayat perubahan</Header>
            { !saved.history.length ? (
                <p>Belum ada perubahan mapping.</p>
            ) : (
                <div style={ { overflowX: "auto" } }>
                    <Table celled>
                        <Table.Header>
                            <Table.Row>
                                { [
                                    "Waktu (WIB)",
                                    "Drafter UAM",
                                    "Urutan AO",
                                    "Jadwal UAM",
                                    "Drafter UAR",
                                    "Urutan BPO",
                                    "Jadwal UAR"
                                ].map((label: string): ReactElement => (
                                    <Table.HeaderCell key={ label }>
                                        { label }
                                        { label === "Waktu (WIB)" ? "" : " · lama → baru" }
                                    </Table.HeaderCell>
                                )) }
                            </Table.Row>
                        </Table.Header>
                        <Table.Body>
                            { saved.history.map((entry: PICChange, index: number): ReactElement => (
                                <Table.Row key={ `${entry.time}-${index}` }>
                                    <Table.Cell>
                                        { new Date(entry.time).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }) }
                                    </Table.Cell>
                                    <Table.Cell>
                                        { picUserLabel(entry.oldDrafterUAM, saved.users) } →{ " " }
                                        { picUserLabel(entry.newDrafterUAM, saved.users) }
                                    </Table.Cell>
                                    <Table.Cell>
                                        { (entry.oldAOSteps || [ { id: "old", userId: entry.oldAO } ])
                                            .map((step: ApprovalStep, i: number): string =>
                                                `${i + 1}. ${picUserLabel(step.userId, saved.users)}`
                                            )
                                            .join(" → ") }{ " " }
                                        menjadi{ " " }
                                        { (entry.newAOSteps || [ { id: "new", userId: entry.newAO } ])
                                            .map((step: ApprovalStep, i: number): string =>
                                                `${i + 1}. ${picUserLabel(step.userId, saved.users)}`
                                            )
                                            .join(" → ") }
                                    </Table.Cell>
                                    <Table.Cell>
                                        { formatScheduleSummary(entry.oldUamSchedule) } →{ " " }
                                        { formatScheduleSummary(entry.newUamSchedule) }
                                    </Table.Cell>
                                    <Table.Cell>
                                        { picUserLabel(entry.oldDrafterUAR, saved.users) } →{ " " }
                                        { picUserLabel(entry.newDrafterUAR, saved.users) }
                                    </Table.Cell>
                                    <Table.Cell>
                                        { (entry.oldBPOSteps || [ { id: "old", userId: entry.oldBPO } ])
                                            .map((step: ApprovalStep, i: number): string =>
                                                `${i + 1}. ${picUserLabel(step.userId, saved.users)}`
                                            )
                                            .join(" → ") }{ " " }
                                        menjadi{ " " }
                                        { (entry.newBPOSteps || [ { id: "new", userId: entry.newBPO } ])
                                            .map((step: ApprovalStep, i: number): string =>
                                                `${i + 1}. ${picUserLabel(step.userId, saved.users)}`
                                            )
                                            .join(" → ") }
                                    </Table.Cell>
                                    <Table.Cell>
                                        { formatScheduleSummary(entry.oldUarSchedule) } →{ " " }
                                        { formatScheduleSummary(entry.newUarSchedule) }
                                    </Table.Cell>
                                </Table.Row>
                            )) }
                        </Table.Body>
                    </Table>
                </div>
            ) }
            <Message warning>
                Riwayat browser ini bukan audit trail server. Eksekusi perubahan akses dilakukan manual oleh tim IT
                Telin setelah approval selesai.
            </Message>
        </Segment>
    );
};

export default ApplicationPIC;
