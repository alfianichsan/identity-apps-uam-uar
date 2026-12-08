/** Application responsibility configuration persisted via /api/uam-uar/v1/applications/{id}/pic. */
import { AsgardeoSPAClient, HttpClientInstance } from "@asgardeo/auth-react";
import Box from "@oxygen-ui/react/Box";
import Chip from "@oxygen-ui/react/Chip";
import Typography from "@oxygen-ui/react/Typography";
import { store } from "@wso2is/admin.core.v1/store";
import { RoleManagementUtils } from "@wso2is/admin.roles.v2/utils/role-management-utils";
import { useUsersList } from "@wso2is/admin.users.v1/api";
import { UserBasicInterface } from "@wso2is/admin.users.v1/models/user";
import { HttpMethods } from "@wso2is/core/models";
import { Hint } from "@wso2is/react-components";
import React, { FunctionComponent, ReactElement, useEffect, useMemo, useState } from "react";
import { Button, Form, Header, Message, Segment, Table } from "semantic-ui-react";
import {
    ApprovalStep,
    PICAssignment,
    PICChange,
    PICUser,
    PeriodType,
    assignmentFingerprint,
    emptyAssignment,
    findPICSoDConflict,
    formatPeriodType,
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
    removeApprovalStep
} from "./application-pic-model";
import ApplicationPICUserPicker from "./application-pic-user-picker";

interface ApiApprovalStepInterface {
    id: string;
    stepOrder: number;
    userId: string;
}

interface ApiApplicationPicInterface {
    applicationId: string;
    tenantDomain: string;
    version: number;
    drafterUAM: string | null;
    drafterUAR: string | null;
    uamPeriodType: PeriodType;
    uarPeriodType: PeriodType;
    aoSteps: ApiApprovalStepInterface[];
    bpoSteps: ApiApprovalStepInterface[];
}

interface ApiPicHistorySnapshotInterface {
    drafterUAM?: string | null;
    drafterUAR?: string | null;
    uamPeriodType?: PeriodType;
    uarPeriodType?: PeriodType;
    aoSteps?: Array<{ stepOrder: number; userId: string }>;
    bpoSteps?: Array<{ stepOrder: number; userId: string }>;
}

interface ApiPicHistoryItemInterface {
    id: string;
    changedAt: string;
    oldSnapshot: ApiPicHistorySnapshotInterface | null;
    newSnapshot: ApiPicHistorySnapshotInterface | null;
}

interface ApiPicHistoryResponseInterface {
    total: number;
    items: ApiPicHistoryItemInterface[];
}

const httpClient: HttpClientInstance = AsgardeoSPAClient.getInstance().httpRequest.bind(
    AsgardeoSPAClient.getInstance()
);

const extractApiError = (err: unknown, fallback: string): string => {
    const responseData: { message?: string } | undefined = (
        err as { response?: { data?: { message?: string } } }
    )?.response?.data;

    return responseData?.message || fallback;
};

const toSnapshotSteps = (steps?: Array<{ stepOrder: number; userId: string }>): ApprovalStep[] =>
    Array.isArray(steps)
        ? steps.map(
              (step: { stepOrder: number; userId: string }, idx: number): ApprovalStep => ({
                  id: `hist-${step.stepOrder ?? idx + 1}`,
                  userId: step.userId
              })
          )
        : [];

const mapApiHistory = (items?: ApiPicHistoryItemInterface[]): PICChange[] =>
    Array.isArray(items)
        ? items.map(
              (entry: ApiPicHistoryItemInterface): PICChange => {
                  const oldStepsAO: ApprovalStep[] = toSnapshotSteps(entry.oldSnapshot?.aoSteps);
                  const newStepsAO: ApprovalStep[] = toSnapshotSteps(entry.newSnapshot?.aoSteps);
                  const oldStepsBPO: ApprovalStep[] = toSnapshotSteps(entry.oldSnapshot?.bpoSteps);
                  const newStepsBPO: ApprovalStep[] = toSnapshotSteps(entry.newSnapshot?.bpoSteps);

                  return {
                      newAO: newStepsAO[0]?.userId || "",
                      newAOSteps: newStepsAO,
                      newBPO: newStepsBPO[0]?.userId || "",
                      newBPOSteps: newStepsBPO,
                      newDrafterUAM: entry.newSnapshot?.drafterUAM || "",
                      newDrafterUAR: entry.newSnapshot?.drafterUAR || "",
                      newUamPeriodType: entry.newSnapshot?.uamPeriodType,
                      newUarPeriodType: entry.newSnapshot?.uarPeriodType,
                      oldAO: oldStepsAO[0]?.userId || "",
                      oldAOSteps: oldStepsAO,
                      oldBPO: oldStepsBPO[0]?.userId || "",
                      oldBPOSteps: oldStepsBPO,
                      oldDrafterUAM: entry.oldSnapshot?.drafterUAM || "",
                      oldDrafterUAR: entry.oldSnapshot?.drafterUAR || "",
                      oldUamPeriodType: entry.oldSnapshot?.uamPeriodType,
                      oldUarPeriodType: entry.oldSnapshot?.uarPeriodType,
                      time: entry.changedAt
                  };
              }
          )
        : [];

const mapApiPicToAssignment = (
    dto: ApiApplicationPicInterface,
    history: PICChange[],
    users: Record<string, PICUser>
): PICAssignment => {
    const aoSteps: ApprovalStep[] =
        dto.aoSteps && dto.aoSteps.length > 0
            ? dto.aoSteps.map((s: ApiApprovalStepInterface): ApprovalStep => ({ id: s.id, userId: s.userId }))
            : [ { id: "ao-initial", userId: "" } ];
    const bpoSteps: ApprovalStep[] =
        dto.bpoSteps && dto.bpoSteps.length > 0
            ? dto.bpoSteps.map((s: ApiApprovalStepInterface): ApprovalStep => ({ id: s.id, userId: s.userId }))
            : [ { id: "bpo-initial", userId: "" } ];

    return {
        ao: aoSteps[0]?.userId || "",
        aoSteps,
        bpo: bpoSteps[0]?.userId || "",
        bpoSteps,
        drafterUAM: dto.drafterUAM || "",
        drafterUAR: dto.drafterUAR || "",
        history,
        uamPeriodType: dto.uamPeriodType === "MONTHLY" ? "MONTHLY" : "QUARTERLY",
        uarPeriodType: dto.uarPeriodType === "QUARTERLY" ? "QUARTERLY" : "MONTHLY",
        users
    };
};

interface ApplicationPICProps {
    applicationId: string;
    canView: boolean;
    canUpdate: boolean;
}

type PositionKey = "drafterUAM" | "drafterUAR";
type StepsKey = "aoSteps" | "bpoSteps";
type PeriodKey = "uamPeriodType" | "uarPeriodType";

const positions: { key: PositionKey; label: string }[] = [
    { key: "drafterUAM", label: "Drafter UAM" },
    { key: "drafterUAR", label: "Drafter UAR" }
];

const ApplicationPIC: FunctionComponent<ApplicationPICProps> = ({
    applicationId,
    canView,
    canUpdate
}: ApplicationPICProps): ReactElement => {
    const [saved, setSaved] = useState<PICAssignment>(emptyAssignment);
    const [draft, setDraft] = useState<PICAssignment>(emptyAssignment);
    const [version, setVersion] = useState<number>(0);
    const [loaded, setLoaded] = useState<boolean>(false);
    const [saving, setSaving] = useState<boolean>(false);
    const [error, setError] = useState<string>("");
    const [notice, setNotice] = useState<string>("");

    const { data: usersListData } = useUsersList(100, 1, null, "userName,name", null, null);

    const directoryUsers: Record<string, PICUser> = useMemo((): Record<string, PICUser> => {
        const map: Record<string, PICUser> = {};
        const list: UserBasicInterface[] = Array.isArray(usersListData?.Resources) ? usersListData.Resources : [];

        for (const u of list) {
            if (!u?.id) {
                continue;
            }
            map[u.id] = {
                displayName:
                    RoleManagementUtils.getNameToDisplayOfUser(u)
                    || RoleManagementUtils.getUserUsername(u)
                    || u.userName,
                id: u.id,
                userName: u.userName
            };
        }

        return map;
    }, [ usersListData ]);

    useEffect((): void => {
        if (Object.keys(directoryUsers).length === 0) {
            return;
        }
        setSaved((cur: PICAssignment): PICAssignment => ({ ...cur, users: { ...directoryUsers, ...cur.users } }));
        setDraft((cur: PICAssignment): PICAssignment => ({ ...cur, users: { ...directoryUsers, ...cur.users } }));
    }, [ directoryUsers ]);

    useEffect((): (() => void) => {
        let active: boolean = true;
        const serverHost: string = store.getState().config.deployment.serverHost;
        const encodedId: string = encodeURIComponent(applicationId);

        setLoaded(false);
        setError("");
        setNotice("");

        const loadFromApi = async (): Promise<void> => {
            try {
                const [ picRes, histRes ] = await Promise.all([
                    httpClient({
                        headers: { Accept: "application/json" },
                        method: HttpMethods.GET,
                        url: `${serverHost}/api/uam-uar/v1/applications/${encodedId}/pic`
                    }),
                    httpClient({
                        headers: { Accept: "application/json" },
                        method: HttpMethods.GET,
                        url: `${serverHost}/api/uam-uar/v1/applications/${encodedId}/pic/history?page=0&limit=50`
                    })
                ]);

                if (!active) {
                    return;
                }
                const dto: ApiApplicationPicInterface = picRes.data as ApiApplicationPicInterface;
                const histData: ApiPicHistoryResponseInterface = histRes.data as ApiPicHistoryResponseInterface;
                const mappedHistory: PICChange[] = mapApiHistory(histData?.items);
                const next: PICAssignment = mapApiPicToAssignment(dto, mappedHistory, { ...directoryUsers });

                setVersion(dto.version ?? 0);
                setSaved(next);
                setDraft(next);
                setLoaded(true);
            } catch (err: unknown) {
                if (!active) {
                    return;
                }
                setError(
                    extractApiError(
                        err,
                        "Gagal memuat konfigurasi PIC dari backend API (/api/uam-uar/v1/applications/{id}/pic)."
                    )
                );
                setLoaded(true);
            }
        };

        void loadFromApi();

        return (): void => {
            active = false;
        };
    }, [ applicationId ]);

    useEffect((): void => {
        if (!canUpdate) {
            setDraft(saved);
            setNotice("");
        }
    }, [canUpdate, saved]);

    const changed: boolean = assignmentFingerprint(draft) !== assignmentFingerprint(saved);
    const sodConflict: string | null = findPICSoDConflict(draft);
    const uamTouched: boolean = isUAMSectionTouched(draft);
    const uarTouched: boolean = isUARSectionTouched(draft);
    const uamReady: boolean = isUAMConfigured(draft);
    const uarReady: boolean = isUARConfigured(draft);
    const complete: boolean =
        !sodConflict && (uamReady || uarReady) && (!uamTouched || uamReady) && (!uarTouched || uarReady);

    const updateSteps = (key: StepsKey, transform: (steps: ApprovalStep[]) => ApprovalStep[]): void => {
        if (!canView || !canUpdate || !loaded) {
            return;
        }
        setDraft(
            (current: PICAssignment): PICAssignment => {
                const nextSteps: ApprovalStep[] = transform(current[key]);

                return {
                    ...current,
                    [key]: nextSteps,
                    [key === "aoSteps" ? "ao" : "bpo"]: nextSteps[0]?.userId || ""
                };
            }
        );
        setNotice("");
    };

    const updatePeriodType = (key: PeriodKey, periodType: PeriodType): void => {
        if (!canView || !canUpdate || !loaded) {
            return;
        }
        setDraft(
            (current: PICAssignment): PICAssignment => ({
                ...current,
                [key]: periodType
            })
        );
        setNotice("");
    };

    const save = async (): Promise<void> => {
        if (!canView || !canUpdate || !loaded || !changed || saving) {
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
                "Lengkapi minimal satu modul (UAM atau UAR): pilih Drafter, minimal satu tahap AO/BPO valid, " +
                    "dan tentukan tipe periode jadwal (Quarterly / Monthly)."
            );

            return;
        }

        setSaving(true);
        try {
            const serverHost: string = store.getState().config.deployment.serverHost;
            const encodedId: string = encodeURIComponent(applicationId);
            const payload: Record<string, unknown> = {
                aoSteps: draft.aoSteps
                    .filter((s: ApprovalStep): boolean => Boolean(s.userId))
                    .map((s: ApprovalStep, idx: number): { stepOrder: number; userId: string } => ({
                        stepOrder: idx + 1,
                        userId: s.userId
                    })),
                bpoSteps: draft.bpoSteps
                    .filter((s: ApprovalStep): boolean => Boolean(s.userId))
                    .map((s: ApprovalStep, idx: number): { stepOrder: number; userId: string } => ({
                        stepOrder: idx + 1,
                        userId: s.userId
                    })),
                drafterUAM: draft.drafterUAM || null,
                drafterUAR: draft.drafterUAR || null,
                uamPeriodType: draft.uamPeriodType,
                uarPeriodType: draft.uarPeriodType,
                version
            };

            const saveRes = await httpClient({
                data: payload,
                headers: {
                    "Accept": "application/json",
                    "Content-Type": "application/json"
                },
                method: HttpMethods.PUT,
                url: `${serverHost}/api/uam-uar/v1/applications/${encodedId}/pic`
            });
            const histRes = await httpClient({
                headers: { Accept: "application/json" },
                method: HttpMethods.GET,
                url: `${serverHost}/api/uam-uar/v1/applications/${encodedId}/pic/history?page=0&limit=50`
            });

            const savedDto: ApiApplicationPicInterface = saveRes.data as ApiApplicationPicInterface;
            const histData: ApiPicHistoryResponseInterface = histRes.data as ApiPicHistoryResponseInterface;
            const mergedUsers: Record<string, PICUser> = { ...directoryUsers, ...draft.users };
            const next: PICAssignment = mapApiPicToAssignment(savedDto, mapApiHistory(histData?.items), mergedUsers);

            setVersion(savedDto.version ?? version + 1);
            setSaved(next);
            setDraft(next);
            setNotice("Pengaturan penanggung jawab dan periode UAM UAR berhasil disimpan ke database.");
        } catch (err: unknown) {
            setError(extractApiError(err, "Gagal menyimpan konfigurasi PIC ke database. Perubahan belum disimpan."));
        } finally {
            setSaving(false);
        }
    };

    const renderPosition = (key: PositionKey, stepsKey: StepsKey): ReactElement => {
        const label: string =
            positions.find((position: { key: PositionKey; label: string }) => position.key === key)?.label || key;
        const user: PICUser | undefined = draft.users[draft[key]];
        const excludedIds: string[] = getExcludedUserIdsForDrafter(draft[stepsKey]);

        return (
            <div key={key} style={{ flex: "1 1 280px", minWidth: 0 }}>
                {canUpdate && loaded ? (
                    <ApplicationPICUserPicker
                        label={label}
                        value={isSelectableUser(user) ? user : null}
                        excludeUserIds={excludedIds}
                        onChange={(selected: PICUser | null): void => {
                            setDraft(
                                (current: PICAssignment): PICAssignment => ({
                                    ...current,
                                    [key]: selected?.id || "",
                                    users: selected ? { ...current.users, [selected.id]: selected } : current.users
                                })
                            );
                            setNotice("");
                        }}
                    />
                ) : (
                    <Form.Input label={label} readOnly value={picUserLabel(draft[key], draft.users)} />
                )}
                {draft[key] && !isSelectableUser(user) && (
                    <p style={{ marginTop: 8 }}>
                        Nilai tersimpan: {picUserLabel(draft[key], draft.users)}. Pilih ulang user WSO2 sebelum
                        menyimpan.
                    </p>
                )}
            </div>
        );
    };

    const renderPeriodConfig = (periodKey: PeriodKey, processLabel: string): ReactElement => {
        const periodType: PeriodType = draft[periodKey];

        return (
            <Box
                data-componentid={`application-pic-schedule-${processLabel.toLowerCase()}`}
                sx={{
                    bgcolor: "background.paper",
                    border: "1px solid",
                    borderColor: "divider",
                    borderRadius: 2,
                    maxWidth: 460,
                    mt: 3,
                    p: 2.5
                }}
            >
                <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 0.5 }}>
                    Periode {processLabel}
                </Typography>
                <Box sx={{ mb: 2 }}>
                    <Hint compact>
                        Pengingat pengajuan aktif mengikuti kuartal berjalan (Quarterly) atau bulan berjalan (Monthly).
                    </Hint>
                </Box>
                {canUpdate && loaded ? (
                    <Form.Select
                        label={`Tipe Periode ${processLabel}`}
                        aria-label={`Tipe Periode ${processLabel}`}
                        value={periodType}
                        options={[
                            { key: "QUARTERLY", text: "Quarterly (Quartal)", value: "QUARTERLY" },
                            { key: "MONTHLY", text: "Monthly (Bulanan)", value: "MONTHLY" }
                        ]}
                        onChange={(_event: React.SyntheticEvent, data: { value?: unknown }): void =>
                            updatePeriodType(periodKey, data.value as PeriodType)
                        }
                    />
                ) : (
                    <Form.Input readOnly label={`Tipe Periode ${processLabel}`} value={formatPeriodType(periodType)} />
                )}
            </Box>
        );
    };

    const renderApprovalLayout = (
        drafter: PositionKey,
        key: StepsKey,
        role: string,
        periodKey: PeriodKey,
        processLabel: string
    ): ReactElement => (
        <Box>
            <Box sx={{ maxWidth: 460, mb: 3 }}>{renderPosition(drafter, key)}</Box>
            <Box
                sx={{
                    bgcolor: "background.paper",
                    border: "1px solid",
                    borderColor: "divider",
                    borderRadius: 2,
                    overflowX: "auto",
                    p: { md: 4, xs: 2 }
                }}
            >
                <Box sx={{ alignItems: "center", display: "flex", minWidth: "100%", py: 1, width: "max-content" }}>
                    {draft[key].map(
                        (step: ApprovalStep, index: number): ReactElement => {
                            const user: PICUser | undefined = draft.users[step.userId];
                            const excludedIds: string[] = getExcludedUserIdsForStep(
                                draft[drafter],
                                draft[key],
                                step.id
                            );

                            return (
                                <React.Fragment key={step.id}>
                                    <Box sx={{ flexShrink: 0, width: 400 }}>
                                        <Typography variant="body2" sx={{ mb: 2 }}>
                                            Step {index + 1} — {role} {index + 1}
                                        </Typography>
                                        <Box
                                            sx={{
                                                bgcolor: "background.paper",
                                                border: "1px solid",
                                                borderColor: "#d4d9e8",
                                                borderRadius: 2,
                                                minHeight: 180,
                                                pb: 2,
                                                position: "relative",
                                                pt: 4,
                                                px: 3
                                            }}
                                        >
                                            {canUpdate && loaded && (
                                                <Button
                                                    type="button"
                                                    size="mini"
                                                    circular
                                                    icon="close"
                                                    aria-label={`Hapus ${role} tahap ${index + 1}`}
                                                    title="Hapus tahap"
                                                    disabled={draft[key].length <= 1}
                                                    style={{ position: "absolute", right: -9, top: -10 }}
                                                    onClick={(): void =>
                                                        updateSteps(key, (steps: ApprovalStep[]) =>
                                                            removeApprovalStep(steps, step.id)
                                                        )
                                                    }
                                                />
                                            )}
                                            {canUpdate && loaded ? (
                                                <ApplicationPICUserPicker
                                                    label={`Users — ${role} ${index + 1}`}
                                                    value={isSelectableUser(user) ? user : null}
                                                    excludeUserIds={excludedIds}
                                                    onChange={(selected: PICUser | null): void => {
                                                        if (!canView || !canUpdate || !loaded) {
                                                            return;
                                                        }
                                                        setDraft(
                                                            (current: PICAssignment): PICAssignment => {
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
                                                            }
                                                        );
                                                        setNotice("");
                                                    }}
                                                />
                                            ) : (
                                                <Form.Input
                                                    readOnly
                                                    label={`Users — ${role} ${index + 1}`}
                                                    value={picUserLabel(step.userId, draft.users)}
                                                />
                                            )}
                                            {step.userId && !isSelectableUser(user) && (
                                                <Typography variant="caption" display="block">
                                                    Tersimpan: {picUserLabel(step.userId, draft.users)}. Pilih ulang
                                                    user WSO2 sebelum Simpan.
                                                </Typography>
                                            )}
                                            {canUpdate && loaded && (
                                                <Box sx={{ display: "flex", justifyContent: "space-between", mt: 2 }}>
                                                    <Button
                                                        type="button"
                                                        size="mini"
                                                        disabled={index === 0}
                                                        aria-label={`Pindahkan ${role} tahap ${index + 1} ke kiri`}
                                                        onClick={(): void =>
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
                                                        disabled={index === draft[key].length - 1}
                                                        aria-label={`Pindahkan ${role} tahap ${index + 1} ke kanan`}
                                                        onClick={(): void =>
                                                            updateSteps(key, (steps: ApprovalStep[]) =>
                                                                moveApprovalStep(steps, index, 1)
                                                            )
                                                        }
                                                    >
                                                        Geser kanan →
                                                    </Button>
                                                </Box>
                                            )}
                                        </Box>
                                    </Box>
                                    <Box
                                        sx={{
                                            alignItems: "center",
                                            display: "flex",
                                            flexShrink: 0,
                                            mt: 5,
                                            position: "relative",
                                            px: 1,
                                            width: 110
                                        }}
                                    >
                                        <svg
                                            viewBox="0 0 100 24"
                                            width="100%"
                                            height="24"
                                            fill="none"
                                            aria-hidden="true"
                                        >
                                            <path d="M0 12H86" stroke="#606060" strokeWidth="2" />
                                            <path d="M86 7L97 12L86 17Z" fill="#606060" />
                                        </svg>
                                        {canUpdate && loaded && (
                                            <Button
                                                type="button"
                                                circular
                                                size="mini"
                                                aria-label={`Tambah tahap ${role} setelah tahap ${index + 1}`}
                                                title={`Tambah ${role} setelah tahap ${index + 1}`}
                                                style={{
                                                    background: "#606060",
                                                    color: "white",
                                                    left: "50%",
                                                    margin: 0,
                                                    minHeight: 26,
                                                    minWidth: 26,
                                                    padding: "6px",
                                                    position: "absolute",
                                                    transform: "translateX(-50%)"
                                                }}
                                                onClick={(): void =>
                                                    updateSteps(key, (steps: ApprovalStep[]) =>
                                                        insertApprovalStep(steps, index)
                                                    )
                                                }
                                            >
                                                +
                                            </Button>
                                        )}
                                    </Box>
                                </React.Fragment>
                            );
                        }
                    )}
                    <Box sx={{ alignItems: "center", display: "flex", flexDirection: "column", gap: 1, mt: 5 }}>
                        <Box
                            role="img"
                            aria-label="Akhir alur approval"
                            sx={{
                                bgcolor: "#96e6b3",
                                borderRadius: "50%",
                                display: "grid",
                                height: 56,
                                placeItems: "center",
                                width: 56
                            }}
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
            <Box sx={{ mt: 2 }}>
                <Hint compact>
                    Drafter tidak dapat merangkap sebagai {role}, dan setiap tahap persetujuan wajib diisi pengguna yang
                    berbeda.
                </Hint>
            </Box>
            {renderPeriodConfig(periodKey, processLabel)}
        </Box>
    );

    if (!canView) {
        return null;
    }

    return (
        <Segment basic data-componentid="application-pic" data-applicationid={applicationId}>
            <Header as="h3" style={{ marginBottom: 4 }}>
                UAM UAR
            </Header>
            <Box sx={{ mb: 2 }}>
                <Hint>
                    Tetapkan penanggung jawab (Drafter dan rantai persetujuan) serta periode pelaksanaan UAM dan UAR
                    untuk aplikasi ini.
                </Hint>
            </Box>
            {!canUpdate && (
                <Box sx={{ mb: 2 }}>
                    <Hint>Anda hanya memiliki akses lihat untuk pengaturan ini.</Hint>
                </Box>
            )}
            {sodConflict && <Message negative role="alert" content={sodConflict} />}
            {error && error !== sodConflict && <Message negative role="alert" content={error} />}
            {notice && <Message positive role="status" content={notice} />}
            <Form
                onSubmit={(event: React.FormEvent): void => {
                    event.preventDefault();
                    save();
                }}
            >
                <Segment data-componentid="application-pic-uam">
                    <Box sx={{ alignItems: "center", display: "flex", justifyContent: "space-between", mb: 1 }}>
                        <Header as="h4" style={{ margin: 0 }}>
                            User Access Management (UAM)
                        </Header>
                        <Chip
                            size="small"
                            color={uamReady ? "success" : "default"}
                            label={uamReady ? "Terkonfigurasi" : "Belum lengkap"}
                        />
                    </Box>
                    <Box sx={{ mb: 2 }}>
                        <Hint compact>
                            Atur Drafter UAM dan urutan persetujuan Application Owner (AO) untuk pengelolaan hak akses
                            aplikasi.
                        </Hint>
                    </Box>
                    {renderApprovalLayout("drafterUAM", "aoSteps", "AO", "uamPeriodType", "UAM")}
                </Segment>
                <Segment data-componentid="application-pic-uar">
                    <Box sx={{ alignItems: "center", display: "flex", justifyContent: "space-between", mb: 1 }}>
                        <Header as="h4" style={{ margin: 0 }}>
                            User Access Review (UAR)
                        </Header>
                        <Chip
                            size="small"
                            color={uarReady ? "success" : "default"}
                            label={uarReady ? "Terkonfigurasi" : "Belum lengkap"}
                        />
                    </Box>
                    <Box sx={{ mb: 2 }}>
                        <Hint compact>
                            Atur Drafter UAR dan urutan persetujuan Business Process Owner (BPO) untuk peninjauan akses
                            berkala.
                        </Hint>
                    </Box>
                    {renderApprovalLayout("drafterUAR", "bpoSteps", "BPO", "uarPeriodType", "UAR")}
                </Segment>
                {canUpdate && (
                    <div style={{ marginTop: 20 }}>
                        <Button type="submit" primary loading={saving} disabled={!loaded || !changed || !complete || saving}>
                            Simpan
                        </Button>
                        <Button
                            type="button"
                            disabled={!changed}
                            onClick={(): void => {
                                setDraft(saved);
                                setError("");
                                setNotice("");
                            }}
                        >
                            Batalkan perubahan
                        </Button>
                    </div>
                )}
            </Form>
            <Header as="h4">Riwayat perubahan</Header>
            {!saved.history.length ? (
                <p>Belum ada perubahan mapping.</p>
            ) : (
                <div style={{ overflowX: "auto" }}>
                    <Table celled>
                        <Table.Header>
                            <Table.Row>
                                {[
                                    "Waktu",
                                    "Drafter UAM",
                                    "Urutan AO",
                                    "Periode UAM",
                                    "Drafter UAR",
                                    "Urutan BPO",
                                    "Periode UAR"
                                ].map(
                                    (label: string): ReactElement => (
                                        <Table.HeaderCell key={label}>
                                            {label}
                                            {label === "Waktu" ? "" : " · lama → baru"}
                                        </Table.HeaderCell>
                                    )
                                )}
                            </Table.Row>
                        </Table.Header>
                        <Table.Body>
                            {saved.history.map(
                                (entry: PICChange, index: number): ReactElement => (
                                    <Table.Row key={`${entry.time}-${index}`}>
                                        <Table.Cell>
                                            {new Date(entry.time).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}
                                        </Table.Cell>
                                        <Table.Cell>
                                            {picUserLabel(entry.oldDrafterUAM, saved.users)} →{" "}
                                            {picUserLabel(entry.newDrafterUAM, saved.users)}
                                        </Table.Cell>
                                        <Table.Cell>
                                            {(entry.oldAOSteps || [{ id: "old", userId: entry.oldAO }])
                                                .map(
                                                    (step: ApprovalStep, i: number): string =>
                                                        `${i + 1}. ${picUserLabel(step.userId, saved.users)}`
                                                )
                                                .join(" → ")}{" "}
                                            menjadi{" "}
                                            {(entry.newAOSteps || [{ id: "new", userId: entry.newAO }])
                                                .map(
                                                    (step: ApprovalStep, i: number): string =>
                                                        `${i + 1}. ${picUserLabel(step.userId, saved.users)}`
                                                )
                                                .join(" → ")}
                                        </Table.Cell>
                                        <Table.Cell>
                                            {formatPeriodType(entry.oldUamPeriodType)} →{" "}
                                            {formatPeriodType(entry.newUamPeriodType)}
                                        </Table.Cell>
                                        <Table.Cell>
                                            {picUserLabel(entry.oldDrafterUAR, saved.users)} →{" "}
                                            {picUserLabel(entry.newDrafterUAR, saved.users)}
                                        </Table.Cell>
                                        <Table.Cell>
                                            {(entry.oldBPOSteps || [{ id: "old", userId: entry.oldBPO }])
                                                .map(
                                                    (step: ApprovalStep, i: number): string =>
                                                        `${i + 1}. ${picUserLabel(step.userId, saved.users)}`
                                                )
                                                .join(" → ")}{" "}
                                            menjadi{" "}
                                            {(entry.newBPOSteps || [{ id: "new", userId: entry.newBPO }])
                                                .map(
                                                    (step: ApprovalStep, i: number): string =>
                                                        `${i + 1}. ${picUserLabel(step.userId, saved.users)}`
                                                )
                                                .join(" → ")}
                                        </Table.Cell>
                                        <Table.Cell>
                                            {formatPeriodType(entry.oldUarPeriodType)} →{" "}
                                            {formatPeriodType(entry.newUarPeriodType)}
                                        </Table.Cell>
                                    </Table.Row>
                                )
                            )}
                        </Table.Body>
                    </Table>
                </div>
            )}
            <Box sx={{ mt: 2 }}>
                <Hint>Perubahan hak akses dieksekusi oleh tim IT Telin setelah seluruh tahap persetujuan selesai.</Hint>
            </Box>
        </Segment>
    );
};

export default ApplicationPIC;
