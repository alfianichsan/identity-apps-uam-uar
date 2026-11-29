/** Application responsibility prototype. UI permission controls are demonstration only. */
import Box from "@oxygen-ui/react/Box";
import Typography from "@oxygen-ui/react/Typography";
import React, { FunctionComponent, ReactElement, useEffect, useState } from "react";
import { Button, Form, Header, Message, Segment, Table } from "semantic-ui-react";
import {
    ApprovalStep, PICAssignment, PICPermissionMode, assignmentFingerprint, emptyAssignment, insertApprovalStep,
    isSelectableUser, moveApprovalStep, picUserLabel, readPICAssignment, removeApprovalStep
} from "./application-pic-model";
import ApplicationPICUserPicker from "./application-pic-user-picker";

interface PICPermissionPreviewProps {
    mode: PICPermissionMode;
    onChange: (mode: PICPermissionMode) => void;
}
export const PICPermissionPreview: FunctionComponent<PICPermissionPreviewProps> = ({
    mode, onChange
}): ReactElement => (
    <Segment secondary data-componentid="application-pic-permission-preview">
        <Form>
            <Form.Select
                label="Simulasi permission tab Penanggung Jawab"
                aria-label="Simulasi permission tab Penanggung Jawab"
                value={ mode }
                options={ [
                    { key: "none", value: "none", text: "Tanpa akses — tab disembunyikan" },
                    { key: "view", value: "view", text: "View — hanya melihat" },
                    { key: "update", value: "update", text: "View + Update — dapat mengubah" }
                ] }
                onChange={ (_event, data): void => onChange(data.value as PICPermissionMode) }
            />
        </Form>
        <p>Mockup: kontrol ini bukan permission WSO2. Mapping disimpan di browser dan belum digunakan workflow UAM/UAR. Pencarian user menggunakan API WSO2.</p>
    </Segment>
);

interface ApplicationPICProps {
    storageKey: string; applicationId: string; canView: boolean; canUpdate: boolean;
}
type PositionKey = "drafterUAM" | "drafterUAR";
type StepsKey = "aoSteps" | "bpoSteps";
const positions: { key: PositionKey; label: string }[] = [
    { key: "drafterUAM", label: "Drafter UAM" }, { key: "drafterUAR", label: "Drafter UAR" }
];
const ApplicationPIC: FunctionComponent<ApplicationPICProps> = ({ storageKey, applicationId, canView, canUpdate }): ReactElement => {
    const [ saved, setSaved ] = useState<PICAssignment>(emptyAssignment);
    const [ draft, setDraft ] = useState<PICAssignment>(emptyAssignment);
    const [ loaded, setLoaded ] = useState<boolean>(false);
    const [ error, setError ] = useState<string>("");
    const [ notice, setNotice ] = useState<string>("");
    useEffect((): void => {
        setLoaded(false); setError(""); setNotice("");
        try {
            const value = readPICAssignment(window.localStorage.getItem(storageKey));
            setSaved(value); setDraft(value); setLoaded(true);
        } catch { setError("Mapping browser tidak dapat dibaca. Data lama tidak ditimpa."); }
    }, [storageKey]);
    useEffect((): void => { if (!canUpdate) { setDraft(saved); setNotice(""); } }, [canUpdate, saved]);
    const changed = assignmentFingerprint(draft) !== assignmentFingerprint(saved);
    const complete = positions.every((position) => isSelectableUser(draft.users[draft[position.key]])) &&
        draft.aoSteps.length > 0 && draft.bpoSteps.length > 0 && [...draft.aoSteps, ...draft.bpoSteps].every(
            (step) => isSelectableUser(draft.users[step.userId]));
    const updateSteps = (key: StepsKey, transform: (steps: ApprovalStep[]) => ApprovalStep[]): void => {
        if (!canView || !canUpdate || !loaded) { return; }
        setDraft((current) => {
            const nextSteps = transform(current[key]);
            return { ...current, [key]: nextSteps, [key === "aoSteps" ? "ao" : "bpo"]: nextSteps[0]?.userId || "" };
        });
        setNotice("");
    };
    const save = (): void => {
        if (!canView || !canUpdate || !loaded || !changed) { return; }
        setError(""); setNotice("");
        if (!complete) { setError("Lengkapi Drafter UAM/UAR dan pilih satu user WSO2 untuk setiap tahap AO/BPO."); return; }
        try {
            if (JSON.stringify(readPICAssignment(window.localStorage.getItem(storageKey))) !== JSON.stringify(saved)) {
                setError("Mapping berubah di tab browser lain. Buka ulang tab Penanggung Jawab sebelum menyimpan."); return;
            }
            const next: PICAssignment = { ...draft, history: [{ time: new Date().toISOString(),
                oldAO: saved.ao, newAO: draft.ao, oldBPO: saved.bpo, newBPO: draft.bpo,
                oldAOSteps: saved.aoSteps, newAOSteps: draft.aoSteps,
                oldBPOSteps: saved.bpoSteps, newBPOSteps: draft.bpoSteps,
                oldDrafterUAM: saved.drafterUAM, newDrafterUAM: draft.drafterUAM,
                oldDrafterUAR: saved.drafterUAR, newDrafterUAR: draft.drafterUAR
            }, ...saved.history] };
            window.localStorage.setItem(storageKey, JSON.stringify(next));
            setSaved(next); setDraft(next); setNotice("Penanggung jawab UAM/UAR berhasil disimpan di browser untuk aplikasi ini.");
        } catch { setError("Gagal menyimpan mapping. Perubahan belum disimpan."); }
    };
    const renderPosition = (key: PositionKey): ReactElement => {
        const label = positions.find((position) => position.key === key)?.label || key;
        const user = draft.users[draft[key]];
        return <div key={ key } style={ { flex: "1 1 280px", minWidth: 0 } }>
            { canUpdate && loaded ? <ApplicationPICUserPicker label={ label }
                value={ isSelectableUser(user) ? user : null }
                onChange={ (selected): void => {
                    setDraft((current) => ({ ...current, [key]: selected?.id || "",
                        users: selected ? { ...current.users, [selected.id]: selected } : current.users }));
                    setNotice("");
                } } /> : <Form.Input label={ label } readOnly value={ picUserLabel(draft[key], draft.users) } /> }
            { draft[key] && !isSelectableUser(user) && <p style={ { marginTop: 8 } }>
                Nilai tersimpan: { picUserLabel(draft[key], draft.users) }. Pilih ulang user WSO2 sebelum menyimpan.
            </p> }
        </div>;
    };
    const flowLabel = (steps: ApprovalStep[], role: string): string => steps.map((step, index) =>
        `${role} ${index + 1}: ${picUserLabel(step.userId, draft.users)}`).join(" → ");
    const renderApprovalLayout = (drafter: PositionKey, key: StepsKey, role: string): ReactElement => (
        <Box>
            <Box sx={ { maxWidth: 460, mb: 3 } }>{ renderPosition(drafter) }</Box>
            <Box sx={ { border: "1px solid", borderColor: "divider", borderRadius: 2,
                bgcolor: "background.paper", p: { xs: 2, md: 4 }, overflowX: "auto" } }>
                <Box sx={ { display: "flex", alignItems: "center", width: "max-content", minWidth: "100%", py: 1 } }>
                    { draft[key].map((step, index) => {
                        const user = draft.users[step.userId];
                        return <React.Fragment key={ step.id }>
                            <Box sx={ { width: 400, flexShrink: 0 } }>
                                <Typography variant="body2" sx={ { mb: 2 } }>Step { index + 1 } — { role } { index + 1 }</Typography>
                                <Box sx={ { position: "relative", border: "1px solid", borderColor: "#d4d9e8", borderRadius: 2,
                                    bgcolor: "background.paper", px: 3, pt: 4, pb: 2, minHeight: 180 } }>
                                    { canUpdate && loaded && <Button type="button" size="mini" circular icon="close"
                                        aria-label={ `Hapus ${role} tahap ${index + 1}` } title="Hapus tahap"
                                        disabled={ draft[key].length <= 1 }
                                        style={ { position: "absolute", right: -9, top: -10 } }
                                        onClick={ (): void => updateSteps(key, (steps) => removeApprovalStep(steps, step.id)) } /> }
                                    { canUpdate && loaded ? <ApplicationPICUserPicker label={ `Users — ${role} ${index + 1}` }
                                        value={ isSelectableUser(user) ? user : null }
                                        onChange={ (selected): void => {
                                            if (!canView || !canUpdate || !loaded) { return; }
                                            setDraft((current) => {
                                                const steps = current[key].map((entry) => entry.id === step.id ? { ...entry, userId: selected?.id || "" } : entry);
                                                return { ...current, [key]: steps, [key === "aoSteps" ? "ao" : "bpo"]: steps[0].userId,
                                                    users: selected ? { ...current.users, [selected.id]: selected } : current.users };
                                            }); setNotice("");
                                        } } /> : <Form.Input readOnly label={ `Users — ${role} ${index + 1}` } value={ picUserLabel(step.userId, draft.users) } /> }
                                    { step.userId && !isSelectableUser(user) && <Typography variant="caption" display="block">
                                        Tersimpan: { picUserLabel(step.userId, draft.users) }. Pilih ulang user WSO2 sebelum Simpan.
                                    </Typography> }
                                    { canUpdate && loaded && <Box sx={ { display: "flex", justifyContent: "space-between", mt: 2 } }>
                                        <Button type="button" size="mini" disabled={ index === 0 }
                                            aria-label={ `Pindahkan ${role} tahap ${index + 1} ke kiri` }
                                            onClick={ (): void => updateSteps(key, (steps) => moveApprovalStep(steps, index, -1)) }>← Geser kiri</Button>
                                        <Button type="button" size="mini" disabled={ index === draft[key].length - 1 }
                                            aria-label={ `Pindahkan ${role} tahap ${index + 1} ke kanan` }
                                            onClick={ (): void => updateSteps(key, (steps) => moveApprovalStep(steps, index, 1)) }>Geser kanan →</Button>
                                    </Box> }
                                </Box>
                            </Box>
                            <Box sx={ { width: 110, flexShrink: 0, mt: 5, px: 1, position: "relative", display: "flex", alignItems: "center" } }>
                                <svg viewBox="0 0 100 24" width="100%" height="24" fill="none" aria-hidden="true">
                                    <path d="M0 12H86" stroke="#606060" strokeWidth="2" /><path d="M86 7L97 12L86 17Z" fill="#606060" />
                                </svg>
                                { canUpdate && loaded && <Button type="button" circular size="mini"
                                    aria-label={ `Tambah tahap ${role} setelah tahap ${index + 1}` } title={ `Tambah ${role} setelah tahap ${index + 1}` }
                                    style={ { position: "absolute", left: "50%", transform: "translateX(-50%)", margin: 0, background: "#606060", color: "white", padding: "6px", minWidth: 26, minHeight: 26 } }
                                    onClick={ (): void => updateSteps(key, (steps) => insertApprovalStep(steps, index)) }>+</Button> }
                            </Box>
                        </React.Fragment>;
                    }) }
                    <Box sx={ { display: "flex", flexDirection: "column", alignItems: "center", mt: 5, gap: 1 } }>
                        <Box role="img" aria-label="Akhir alur approval" sx={ { width: 56, height: 56, borderRadius: "50%", bgcolor: "#96e6b3", display: "grid", placeItems: "center" } }>
                            <svg viewBox="0 0 32 32" width="30" height="30" fill="none" aria-hidden="true">
                                <path d="M7 16L13 22L25 10" stroke="#32965b" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                        </Box><Typography variant="caption">Selesai</Typography>
                    </Box>
                </Box>
            </Box>
            <Typography variant="body2" sx={ { mt: 2 } }>Urutan: Drafter → { flowLabel(draft[key], role) } → Selesai</Typography>
            <Typography variant="caption" sx={ { display: "block", mt: 1, color: "text.secondary" } }>
                Posisi kiri ke kanan menentukan urutan approval. Setiap tahap satu user; minimal satu tahap. Klik + untuk menyisipkan tahap baru.
            </Typography>
        </Box>
    );
    if (!canView) { return null; }
    return <Segment basic data-componentid="application-pic">
        <Header as="h3">Penanggung Jawab</Header>
        <p>Application ID: { applicationId }. Setiap posisi diisi satu user pada aplikasi ini.</p>
        <Message info>Daftar user dibaca dari WSO2 dengan pola pencarian pada Approval Workflow. Assignment masih disimpan di browser, belum menjadi konfigurasi workflow server.</Message>
        { !canUpdate && <Message>Mode baca. Pengubahan membutuhkan View + Update dan aplikasi yang dapat diedit.</Message> }
        { error && <Message negative role="alert" content={ error } /> }
        { notice && <Message positive role="status" content={ notice } /> }
        <Form onSubmit={ (event): void => { event.preventDefault(); save(); } }>
            <Segment data-componentid="application-pic-uam">
                <Header as="h4">User Access Management (UAM)</Header>
                <p>Drafter UAM → rangkaian AO secara berurutan. Return kembali ke Drafter UAM.</p>
                { renderApprovalLayout("drafterUAM", "aoSteps", "AO") }
            </Segment>
            <Segment data-componentid="application-pic-uar">
                <Header as="h4">User Access Review (UAR)</Header>
                <p>Drafter UAR → rangkaian BPO secara berurutan. Return kembali ke Drafter UAR.</p>
                { renderApprovalLayout("drafterUAR", "bpoSteps", "BPO") }
            </Segment>
            { canUpdate && <div style={ { marginTop: 20 } }>
                <Button type="submit" primary disabled={ !loaded || !changed || !complete }>Simpan</Button>
                <Button type="button" disabled={ !changed } onClick={ (): void => { setDraft(saved); setError(""); setNotice(""); } }>Batalkan perubahan</Button>
            </div> }
        </Form>
        <Header as="h4">Riwayat perubahan</Header>
        { !saved.history.length ? <p>Belum ada perubahan mapping.</p> : <div style={ { overflowX: "auto" } }>
            <Table celled>
                <Table.Header><Table.Row>
                    { ["Waktu (WIB)", "Drafter UAM", "Urutan AO", "Drafter UAR", "Urutan BPO"].map((label) => <Table.HeaderCell key={ label }>{ label }{ label === "Waktu (WIB)" ? "" : " · lama → baru" }</Table.HeaderCell>) }
                </Table.Row></Table.Header>
                <Table.Body>{ saved.history.map((entry, index) => <Table.Row key={ `${entry.time}-${index}` }>
                    <Table.Cell>{ new Date(entry.time).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }) }</Table.Cell>
                    <Table.Cell>{ picUserLabel(entry.oldDrafterUAM, saved.users) } → { picUserLabel(entry.newDrafterUAM, saved.users) }</Table.Cell>
                    <Table.Cell>{ (entry.oldAOSteps || [{ id: "old", userId: entry.oldAO }]).map((step, i) => `${i + 1}. ${picUserLabel(step.userId, saved.users)}`).join(" → ") } menjadi { (entry.newAOSteps || [{ id: "new", userId: entry.newAO }]).map((step, i) => `${i + 1}. ${picUserLabel(step.userId, saved.users)}`).join(" → ") }</Table.Cell>
                    <Table.Cell>{ picUserLabel(entry.oldDrafterUAR, saved.users) } → { picUserLabel(entry.newDrafterUAR, saved.users) }</Table.Cell>
                    <Table.Cell>{ (entry.oldBPOSteps || [{ id: "old", userId: entry.oldBPO }]).map((step, i) => `${i + 1}. ${picUserLabel(step.userId, saved.users)}`).join(" → ") } menjadi { (entry.newBPOSteps || [{ id: "new", userId: entry.newBPO }]).map((step, i) => `${i + 1}. ${picUserLabel(step.userId, saved.users)}`).join(" → ") }</Table.Cell>
                </Table.Row>) }</Table.Body>
            </Table>
        </div> }
        <Message warning>Riwayat browser ini bukan audit trail server. Assignment tidak mengubah request UAM/UAR berjalan.</Message>
    </Segment>;
};
export default ApplicationPIC;
