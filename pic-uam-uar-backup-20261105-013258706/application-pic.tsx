/** Application responsibility prototype. UI permission controls are demonstration only. */
import Box from "@oxygen-ui/react/Box";
import Typography from "@oxygen-ui/react/Typography";
import React, { FunctionComponent, ReactElement, useEffect, useState } from "react";
import { Button, Form, Header, Message, Segment, Table } from "semantic-ui-react";
import {
    PICAssignment,
    PICPermissionMode,
    emptyAssignment,
    isSelectableUser,
    picUserLabel,
    readPICAssignment
} from "./application-pic-model";
import ApplicationPICUserPicker from "./application-pic-user-picker";

interface PICPermissionPreviewProps {
    mode: PICPermissionMode;
    onChange: (mode: PICPermissionMode) => void;
}
export const PICPermissionPreview: FunctionComponent<PICPermissionPreviewProps> = ({
    mode,
    onChange
}): ReactElement => (
    <Segment secondary data-componentid="application-pic-permission-preview">
        <Form>
            <Form.Select
                label="Simulasi permission tab Penanggung Jawab"
                aria-label="Simulasi permission tab Penanggung Jawab"
                value={mode}
                options={[
                    { key: "none", value: "none", text: "Tanpa akses — tab disembunyikan" },
                    { key: "view", value: "view", text: "View — hanya melihat" },
                    { key: "update", value: "update", text: "View + Update — dapat mengubah" }
                ]}
                onChange={(_event, data): void => onChange(data.value as PICPermissionMode)}
            />
        </Form>
        <p>
            Mockup: kontrol ini bukan permission WSO2. Mapping disimpan di browser dan belum digunakan workflow UAM/UAR.
            Pencarian user menggunakan API WSO2.
        </p>
    </Segment>
);

interface ApplicationPICProps {
    storageKey: string;
    applicationId: string;
    canView: boolean;
    canUpdate: boolean;
}
type PositionKey = "drafterUAM" | "ao" | "drafterUAR" | "bpo";
const positions: { key: PositionKey; label: string }[] = [
    { key: "drafterUAM", label: "Drafter UAM" },
    { key: "ao", label: "Application Owner (AO)" },
    { key: "drafterUAR", label: "Drafter UAR" },
    { key: "bpo", label: "Business Process Owner (BPO)" }
];
const ApplicationPIC: FunctionComponent<ApplicationPICProps> = ({
    storageKey,
    applicationId,
    canView,
    canUpdate
}): ReactElement => {
    const [saved, setSaved] = useState<PICAssignment>(emptyAssignment);
    const [draft, setDraft] = useState<PICAssignment>(emptyAssignment);
    const [loaded, setLoaded] = useState<boolean>(false);
    const [error, setError] = useState<string>("");
    const [notice, setNotice] = useState<string>("");
    useEffect((): void => {
        setLoaded(false);
        setError("");
        setNotice("");
        try {
            const value = readPICAssignment(window.localStorage.getItem(storageKey));
            setSaved(value);
            setDraft(value);
            setLoaded(true);
        } catch {
            setError("Mapping browser tidak dapat dibaca. Data lama tidak ditimpa.");
        }
    }, [storageKey]);
    useEffect((): void => {
        if (!canUpdate) {
            setDraft(saved);
            setNotice("");
        }
    }, [canUpdate, saved]);
    const changed = positions.some(position => draft[position.key] !== saved[position.key]);
    const complete = positions.every(position => isSelectableUser(draft.users[draft[position.key]]));
    const save = (): void => {
        if (!canView || !canUpdate || !loaded || !changed) {
            return;
        }
        setError("");
        setNotice("");
        if (!complete) {
            setError("Pilih satu user WSO2 untuk masing-masing posisi Drafter UAM, AO, Drafter UAR, dan BPO.");
            return;
        }
        try {
            if (JSON.stringify(readPICAssignment(window.localStorage.getItem(storageKey))) !== JSON.stringify(saved)) {
                setError("Mapping berubah di tab browser lain. Buka ulang tab Penanggung Jawab sebelum menyimpan.");
                return;
            }
            const next: PICAssignment = {
                ...draft,
                history: [
                    {
                        time: new Date().toISOString(),
                        oldAO: saved.ao,
                        newAO: draft.ao,
                        oldBPO: saved.bpo,
                        newBPO: draft.bpo,
                        oldDrafterUAM: saved.drafterUAM,
                        newDrafterUAM: draft.drafterUAM,
                        oldDrafterUAR: saved.drafterUAR,
                        newDrafterUAR: draft.drafterUAR
                    },
                    ...saved.history
                ]
            };
            window.localStorage.setItem(storageKey, JSON.stringify(next));
            setSaved(next);
            setDraft(next);
            setNotice("Penanggung jawab UAM/UAR berhasil disimpan di browser untuk aplikasi ini.");
        } catch {
            setError("Gagal menyimpan mapping. Perubahan belum disimpan.");
        }
    };
    const renderPosition = (key: PositionKey): ReactElement => {
        const label = positions.find(position => position.key === key)?.label || key;
        const user = draft.users[draft[key]];
        return (
            <div key={key} style={{ flex: "1 1 280px", minWidth: 0 }}>
                {canUpdate && loaded ? (
                    <ApplicationPICUserPicker
                        label={label}
                        value={isSelectableUser(user) ? user : null}
                        onChange={(selected): void => {
                            setDraft(current => ({
                                ...current,
                                [key]: selected?.id || "",
                                users: selected ? { ...current.users, [selected.id]: selected } : current.users
                            }));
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
    const renderApprovalLayout = (drafter: PositionKey, approver: PositionKey, title: string): ReactElement => (
        <Box>
            <Box sx={{ maxWidth: 460, mb: 3 }}>{renderPosition(drafter)}</Box>
            <Box
                sx={{
                    border: "1px solid",
                    borderColor: "divider",
                    borderRadius: 2,
                    bgcolor: "background.paper",
                    p: { xs: 2, md: 4 },
                    overflowX: "auto"
                }}
            >
                <Box sx={{ display: "flex", alignItems: "center", minWidth: 590, py: 1 }}>
                    <Box sx={{ width: 400, flexShrink: 0 }}>
                        <Typography variant="body2" sx={{ mb: 2 }}>
                            Step 1 — {title}
                        </Typography>
                        <Box
                            sx={{
                                border: "1px solid",
                                borderColor: "#d4d9e8",
                                borderRadius: 2,
                                bgcolor: "background.paper",
                                px: 3,
                                py: 4,
                                minHeight: 155,
                                display: "flex",
                                alignItems: "center"
                            }}
                        >
                            <Box sx={{ width: "100%", minWidth: 0 }}>{renderPosition(approver)}</Box>
                        </Box>
                    </Box>
                    <Box aria-hidden="true" sx={{ width: 110, flexShrink: 0, mt: 5, px: 1 }}>
                        <svg viewBox="0 0 100 24" width="100%" height="24" fill="none">
                            <path d="M0 12H86" stroke="#606060" strokeWidth="2" />
                            <path d="M86 7L97 12L86 17Z" fill="#606060" />
                        </svg>
                    </Box>
                    <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", mt: 5, gap: 1 }}>
                        <Box
                            role="img"
                            aria-label="Akhir alur approval"
                            sx={{
                                width: 56,
                                height: 56,
                                borderRadius: "50%",
                                bgcolor: "#96e6b3",
                                display: "grid",
                                placeItems: "center"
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
                        <Typography variant="caption">Selesai</Typography>
                    </Box>
                </Box>
            </Box>
            <Typography variant="caption" sx={{ display: "block", mt: 1, color: "text.secondary" }}>
                Diagram konfigurasi: indikator selesai menunjukkan akhir alur, bukan status request.
            </Typography>
        </Box>
    );
    if (!canView) {
        return null;
    }
    return (
        <Segment basic data-componentid="application-pic">
            <Header as="h3">Penanggung Jawab</Header>
            <p>Application ID: {applicationId}. Setiap posisi diisi satu user pada aplikasi ini.</p>
            <Message info>
                Daftar user dibaca dari WSO2 dengan pola pencarian pada Approval Workflow. Assignment masih disimpan di
                browser, belum menjadi konfigurasi workflow server.
            </Message>
            {!canUpdate && (
                <Message>Mode baca. Pengubahan membutuhkan View + Update dan aplikasi yang dapat diedit.</Message>
            )}
            {error && <Message negative role="alert" content={error} />}
            {notice && <Message positive role="status" content={notice} />}
            <Form
                onSubmit={(event): void => {
                    event.preventDefault();
                    save();
                }}
            >
                <Segment data-componentid="application-pic-uam">
                    <Header as="h4">User Access Management (UAM)</Header>
                    <p>Drafter UAM → AO. Return dari AO kembali ke Drafter UAM.</p>
                    {renderApprovalLayout("drafterUAM", "ao", "Application Owner (AO)")}
                </Segment>
                <Segment data-componentid="application-pic-uar">
                    <Header as="h4">User Access Review (UAR)</Header>
                    <p>Drafter UAR → BPO. Return dari BPO kembali ke Drafter UAR.</p>
                    {renderApprovalLayout("drafterUAR", "bpo", "Business Process Owner (BPO)")}
                </Segment>
                {canUpdate && (
                    <div style={{ marginTop: 20 }}>
                        <Button type="submit" primary disabled={!loaded || !changed || !complete}>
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
            <Header as="h4">Riwayat perubahan (simulasi)</Header>
            {!saved.history.length ? (
                <p>Belum ada perubahan mapping.</p>
            ) : (
                <div style={{ overflowX: "auto" }}>
                    <Table celled>
                        <Table.Header>
                            <Table.Row>
                                {["Waktu", "Drafter UAM", "AO", "Drafter UAR", "BPO"].map(label => (
                                    <Table.HeaderCell key={label}>
                                        {label}
                                        {label === "Waktu" ? "" : " · lama → baru"}
                                    </Table.HeaderCell>
                                ))}
                            </Table.Row>
                        </Table.Header>
                        <Table.Body>
                            {saved.history.map((entry, index) => (
                                <Table.Row key={`${entry.time}-${index}`}>
                                    <Table.Cell>
                                        {new Date(entry.time).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}
                                    </Table.Cell>
                                    <Table.Cell>
                                        {picUserLabel(entry.oldDrafterUAM, saved.users)} →{" "}
                                        {picUserLabel(entry.newDrafterUAM, saved.users)}
                                    </Table.Cell>
                                    <Table.Cell>
                                        {picUserLabel(entry.oldAO, saved.users)} →{" "}
                                        {picUserLabel(entry.newAO, saved.users)}
                                    </Table.Cell>
                                    <Table.Cell>
                                        {picUserLabel(entry.oldDrafterUAR, saved.users)} →{" "}
                                        {picUserLabel(entry.newDrafterUAR, saved.users)}
                                    </Table.Cell>
                                    <Table.Cell>
                                        {picUserLabel(entry.oldBPO, saved.users)} →{" "}
                                        {picUserLabel(entry.newBPO, saved.users)}
                                    </Table.Cell>
                                </Table.Row>
                            ))}
                        </Table.Body>
                    </Table>
                </div>
            )}
            <Message warning>
                Riwayat browser ini bukan audit trail server. Assignment tidak mengubah request UAM/UAR berjalan.
            </Message>
        </Segment>
    );
};
export default ApplicationPIC;
