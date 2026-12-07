/** Application responsibility prototype. UI permission controls are demonstration only. */
import React, { FunctionComponent, ReactElement, useEffect, useState } from "react";
import { Button, Form, Header, Message, Segment, Table } from "semantic-ui-react";
import {
    PICAssignment,
    PICPermissionMode,
    PIC_USERS,
    emptyAssignment,
    picUserLabel,
    readPICAssignment
} from "./application-pic-model";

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
        </p>
    </Segment>
);

interface ApplicationPICProps {
    storageKey: string;
    applicationId: string;
    canView: boolean;
    canUpdate: boolean;
}
const ApplicationPIC: FunctionComponent<ApplicationPICProps> = ({
    storageKey,
    applicationId,
    canView,
    canUpdate
}): ReactElement => {
    const [saved, setSaved] = useState<PICAssignment>(emptyAssignment);
    const [ao, setAO] = useState<string>("");
    const [bpo, setBPO] = useState<string>("");
    const [loaded, setLoaded] = useState<boolean>(false);
    const [error, setError] = useState<string>("");
    const [notice, setNotice] = useState<string>("");
    useEffect((): void => {
        setLoaded(false);
        setNotice("");
        setError("");
        try {
            const value = readPICAssignment(window.localStorage.getItem(storageKey));
            setSaved(value);
            setAO(value.ao);
            setBPO(value.bpo);
            setLoaded(true);
        } catch {
            setError("Mapping browser tidak dapat dibaca. Periksa izin penyimpanan atau data mockup pada browser.");
        }
    }, [storageKey]);

    // Dropping update permission discards edits that have not been saved.
    useEffect((): void => {
        if (!canUpdate) {
            setAO(saved.ao);
            setBPO(saved.bpo);
            setNotice("");
        }
    }, [canUpdate, saved]);

    const save = (): void => {
        if (!canView || !canUpdate || !loaded) {
            return;
        }
        setError("");
        setNotice("");
        if (!PIC_USERS.some(user => user.id === ao) || !PIC_USERS.some(user => user.id === bpo)) {
            setError("Pilih satu user AO dan satu user BPO dari daftar.");
            return;
        }
        if (ao === saved.ao && bpo === saved.bpo) {
            return;
        }
        try {
            // Avoid silently overwriting an edit made in another browser tab.
            const current = readPICAssignment(window.localStorage.getItem(storageKey));
            if (JSON.stringify(current) !== JSON.stringify(saved)) {
                setError("Mapping berubah di tab browser lain. Buka ulang tab Penanggung Jawab sebelum menyimpan.");
                return;
            }
            const next: PICAssignment = {
                ao,
                bpo,
                history: [
                    { time: new Date().toISOString(), oldAO: saved.ao, oldBPO: saved.bpo, newAO: ao, newBPO: bpo },
                    ...saved.history
                ]
            };
            window.localStorage.setItem(storageKey, JSON.stringify(next));
            setSaved(next);
            setNotice("Mapping AO/BPO berhasil disimpan di browser untuk aplikasi ini.");
        } catch {
            setError("Gagal menyimpan mapping. Perubahan belum disimpan.");
        }
    };
    if (!canView) {
        return null;
    }
    const options = PIC_USERS.map(user => ({ key: user.id, value: user.id, text: `${user.name} — ${user.username}` }));
    const changed = ao !== saved.ao || bpo !== saved.bpo;
    return (
        <Segment basic data-componentid="application-pic">
            <Header as="h3">Penanggung Jawab</Header>
            <p>Tetapkan satu Application Owner (AO) dan satu Business Process Owner (BPO) pada level aplikasi.</p>
            <Message info>
                <Message.Header>Kewenangan proses</Message.Header>
                <p>UAM: Drafter → AO. UAR: Drafter → BPO. Return kembali ke Drafter masing-masing proses.</p>
                <p>Application ID: {applicationId}</p>
            </Message>
            {!canUpdate && (
                <Message>
                    Mode baca: diperlukan application_pic_view dan application_pic_update untuk mengubah mapping pada
                    implementasi final.
                </Message>
            )}
            {error && <Message negative role="alert" content={error} />}
            {notice && <Message positive role="status" content={notice} />}
            <Form
                onSubmit={(event): void => {
                    event.preventDefault();
                    save();
                }}
            >
                <Form.Group widths="equal">
                    <Form.Select
                        required
                        search
                        selection
                        label="Application Owner (AO)"
                        placeholder="Pilih satu user AO"
                        options={options}
                        value={ao}
                        disabled={!canUpdate || !loaded}
                        onChange={(_event, data): void => {
                            setAO(String(data.value || ""));
                            setNotice("");
                        }}
                    />
                    <Form.Select
                        required
                        search
                        selection
                        label="Business Process Owner (BPO)"
                        placeholder="Pilih satu user BPO"
                        options={options}
                        value={bpo}
                        disabled={!canUpdate || !loaded}
                        onChange={(_event, data): void => {
                            setBPO(String(data.value || ""));
                            setNotice("");
                        }}
                    />
                </Form.Group>
                <p>Daftar user adalah data contoh. Belum terhubung ke pencarian user WSO2.</p>
                {canUpdate && (
                    <>
                        <Button type="submit" primary disabled={!loaded || !changed || !ao || !bpo}>
                            Simpan
                        </Button>
                        <Button
                            type="button"
                            disabled={!changed}
                            onClick={(): void => {
                                setAO(saved.ao);
                                setBPO(saved.bpo);
                                setError("");
                                setNotice("");
                            }}
                        >
                            Batalkan perubahan
                        </Button>
                    </>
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
                                <Table.HeaderCell>Waktu</Table.HeaderCell>
                                <Table.HeaderCell>AO sebelumnya → baru</Table.HeaderCell>
                                <Table.HeaderCell>BPO sebelumnya → baru</Table.HeaderCell>
                            </Table.Row>
                        </Table.Header>
                        <Table.Body>
                            {saved.history.map((entry, index) => (
                                <Table.Row key={`${entry.time}-${index}`}>
                                    <Table.Cell>
                                        {new Date(entry.time).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}
                                    </Table.Cell>
                                    <Table.Cell>
                                        {picUserLabel(entry.oldAO)} → {picUserLabel(entry.newAO)}
                                    </Table.Cell>
                                    <Table.Cell>
                                        {picUserLabel(entry.oldBPO)} → {picUserLabel(entry.newBPO)}
                                    </Table.Cell>
                                </Table.Row>
                            ))}
                        </Table.Body>
                    </Table>
                </div>
            )}
            <Message warning>
                Riwayat ini dapat diubah melalui browser dan bukan audit trail server. Tidak ada perubahan pada request
                UAM/UAR berjalan.
            </Message>
        </Segment>
    );
};
export default ApplicationPIC;
