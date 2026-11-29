import Alert from "@oxygen-ui/react/Alert";
import Box from "@oxygen-ui/react/Box";
import Button from "@oxygen-ui/react/Button";
import Chip from "@oxygen-ui/react/Chip";
import MenuItem from "@oxygen-ui/react/MenuItem";
import Table from "@oxygen-ui/react/Table";
import TableBody from "@oxygen-ui/react/TableBody";
import TableCell from "@oxygen-ui/react/TableCell";
import TableContainer from "@oxygen-ui/react/TableContainer";
import TableHead from "@oxygen-ui/react/TableHead";
import TableRow from "@oxygen-ui/react/TableRow";
import TextField from "@oxygen-ui/react/TextField";
import Typography from "@oxygen-ui/react/Typography";
import React, { useState } from "react";
import { useApplicationList } from "@wso2is/admin.applications.v1/api/application";
import { ApplicationListItemInterface } from "@wso2is/admin.applications.v1/models/application";
import { applications, buildMatrix, initialRequests, matrixCsv, recordApprovalEvent } from "./model";
import type { ApprovalEvent, MatrixRow, Role, Status, UAMRequest } from "./model";
import { Cards, Content, Panel, Row } from "./styles";

interface MatrixProps {
    roles: Role[];
    rows: MatrixRow[];
}

const Matrix = ({ roles, rows }: MatrixProps) => (
    rows.length === 0 ? <Typography>Belum ada position dengan assignment role pada aplikasi ini.</Typography> :
        <TableContainer>
            <Table aria-label="Matriks position dan role">
                <TableHead>
                    <TableRow>
                        <TableCell scope="col">Position</TableCell>
                        { roles.map((role) => (
                            <TableCell key={ role.id } align="right" scope="col">{ role.name }</TableCell>
                        )) }
                    </TableRow>
                </TableHead>
                <TableBody>
                    { rows.map(({ position, counts }) => (
                        <TableRow key={ position.id }>
                            <TableCell component="th" scope="row">
                                <Typography>{ position.name }</Typography>
                                <Typography variant="caption">{ position.id }</Typography>
                            </TableCell>
                            { roles.map(({ id }) => (
                                <TableCell key={ id } align="right">{ counts.get(id) ?? 0 }</TableCell>
                            )) }
                        </TableRow>
                    )) }
                </TableBody>
            </Table>
        </TableContainer>
);

const approvalTime = new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta"
});

const ApprovalHistory = ({ events }: { events: ApprovalEvent[] }) => (
    <Panel>
        <Typography variant="h5">Riwayat Approval</Typography>
        { events.length === 0 ? <Typography>Belum ada riwayat approval yang tercatat.</Typography> : (
            <TableContainer>
                <Table aria-label="Riwayat approval UAM">
                    <TableHead>
                        <TableRow>
                            { [ "Waktu (WIB)", "Pelaksana", "Aksi", "Perubahan status", "Catatan" ].map((label) => (
                                <TableCell key={ label } scope="col">{ label }</TableCell>
                            )) }
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        { events.map((event, index) => (
                            <TableRow key={ `${event.at}-${index}` }>
                                <TableCell>{ approvalTime.format(new Date(event.at)) }</TableCell>
                                <TableCell>{ event.actor }</TableCell>
                                <TableCell>{ event.action }</TableCell>
                                <TableCell>{ event.from ? `${event.from} → ${event.to}` : event.to }</TableCell>
                                <TableCell component="td" sx={ { whiteSpace: "pre-wrap" } }>{ event.remarks || "—" }</TableCell>
                            </TableRow>
                        )) }
                    </TableBody>
                </Table>
            </TableContainer>
        ) }
    </Panel>
);

const UAMPage = () => {
    const [ actor, setActor ] = useState("Drafter");
    const [ appId, setAppId ] = useState("");
    const [ requestId, setRequestId ] = useState("");
    const [ requests, setRequests ] = useState<UAMRequest[]>(initialRequests);
    const [ creating, setCreating ] = useState(false);
    const [ name, setName ] = useState("");
    const [ remarks, setRemarks ] = useState("");
    // Fetch real applications from WSO2 IS just like UAR
    const {
        data: applicationList,
        isLoading: isApplicationListLoading
    } = useApplicationList(
        "advancedConfigurations,templateId,clientId,issuer",
        100,
        0,
        undefined,
        true,
        true
    );

    const realApplications = (applicationList?.applications ?? []).map(
        (app: ApplicationListItemInterface) => ({
            id: app.id ?? "",
            name: app.name,
            owner: "AO " + app.name.toUpperCase(),
            roles: [
                { id: "viewer", name: "Viewer" },
                { id: "editor", name: "Editor" },
                { id: "approver", name: "Approver" }
            ],
            assignments: [
                { userId: "real-user-01", roleId: "viewer", positions: [ { id: "POS-101", name: "Standard Employee" } ] }
            ]
        })
    );

    const dummyIds = new Set(applications.map((a) => a.id));
    const combinedApplications = [
        ...applications,
        ...realApplications.filter((app) => !dummyIds.has(app.id))
    ];

    const app = combinedApplications.find(({ id }) => id === appId);
    const appRequests = requests.filter(({ applicationId }) => applicationId === appId);
    const request = appRequests.find(({ id }) => id === requestId);
    const showingMatrix = creating || Boolean(request);
    const roles = request?.roles ?? app?.roles ?? [];
    const rows = request?.rows ?? (creating && app ? buildMatrix(app) : []);
    const drafter = actor === "Drafter";

    const back = (): void => {
        if (showingMatrix) {
            setCreating(false);
            setRequestId("");
            setRemarks("");
        } else {
            setAppId("");
        }
    };

    const saveDraft = (status: "Draft" | "Pending"): void => {
        if (!app || !drafter || !name.trim() || !rows.length) {
            return;
        }

        const id = `UAM-${requests.length + 1}`;
        const history: ApprovalEvent[] = [ {
            action: status === "Pending" ? "Submit ke AO" : "Simpan draft",
            actor: "Drafter UAM",
            at: new Date().toISOString(),
            to: status
        } ];
        setRequests((current) => [
            ...current,
            { applicationId: app.id, history, id, name: name.trim(), roles: app.roles, rows, status }
        ]);
        setCreating(false);
        setRequestId(id);
    };

    const updateStatus = (status: Exclude<Status, "Draft">): void => {
        if (!app || !request) {
            return;
        }

        const canSubmit = drafter && (request.status === "Draft" || request.status === "Returned");
        const canReview = !drafter && request.status === "Pending";
        if (status === "Pending" ? !canSubmit : !canReview) {
            return;
        }
        if (status === "Returned" && !remarks.trim()) {
            return;
        }

        const event: ApprovalEvent = {
            action: status === "Pending"
                ? (request.status === "Returned" ? "Submit ulang ke AO" : "Submit ke AO")
                : (status === "Approved" ? "Approve" : "Return"),
            actor: drafter ? "Drafter UAM" : app.owner,
            at: new Date().toISOString(),
            from: request.status,
            remarks: drafter ? undefined : remarks.trim(),
            to: status
        };
        setRequests((current) => current.map((entry) => entry.id === request.id
            ? recordApprovalEvent(entry, event)
            : entry));
        setRemarks("");
    };

    const download = (): void => {
        const url = URL.createObjectURL(new Blob([ matrixCsv(roles, rows) ], { type: "text/csv;charset=utf-8" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = `${request?.id ?? appId}-matrix.csv`;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    return (
        <Content data-componentid="uam-page">
            <Row>
                <Box flexGrow={ 1 }>
                    <Typography variant="h3">User Access Matrix</Typography>
                    <Typography color="text.secondary" variant="body2">Kelola matriks akses position dan role per aplikasi</Typography>
                </Box>
                <TextField select label="Simulasi peran" value={ actor } onChange={ (event) => {
                    setActor(event.target.value);
                    setCreating(false);
                    setRemarks("");
                } }>
                    <MenuItem value="Drafter">Drafter UAM</MenuItem>
                    <MenuItem value="AO">AO aplikasi</MenuItem>
                </TextField>
            </Row>
            <Alert severity="info">Data contoh. Request tersimpan selama halaman terbuka.</Alert>
            { !app ? (
                <>
                    <Typography variant="h5" gutterBottom>Aplikasi UAM Saya</Typography>
                    <Cards>
                        { combinedApplications.map((entry) => (
                            <Panel key={ entry.id }>
                                <Typography variant="h5">{ entry.name }</Typography>
<Typography paragraph>Owner: { entry.owner }</Typography>
                                <Button variant="contained" onClick={ () => setAppId(entry.id) }>Buka aplikasi</Button>
                            </Panel>
                        )) }
                    </Cards>
                </>
            ) : (
                <>
                    <Row>
                        <Button onClick={ back }>{ showingMatrix ? "Kembali ke daftar request" : "Kembali ke daftar aplikasi" }</Button>
                        <Box flexGrow={ 1 }>
                            <Typography variant="h5">{ app.name }</Typography>
                        </Box>
                        <Chip label={ app.owner } />
                    </Row>
                    { !showingMatrix && (
                        <Panel>
                            <Row className="mb-4">
                                <Box flexGrow={ 1 }><Typography variant="h5">Request UAM</Typography></Box>
                                { drafter && (
                                    <Button variant="contained" onClick={ () => { setName(""); setCreating(true); } }>
                                        Buat Request UAM
                                    </Button>
                                ) }
                            </Row>
                            { appRequests.length === 0 ? (
                                <Typography paragraph>Belum ada request. Klik "Buat Request UAM" untuk memulai.</Typography>
                            ) : (
                                <>
                                    <TableContainer>
                                        <Table aria-label="Daftar request UAM">
                                            <TableHead><TableRow>
                                                <TableCell>Request</TableCell><TableCell>Status</TableCell><TableCell>Aksi</TableCell>
                                            </TableRow></TableHead>
                                            <TableBody>
                                                { appRequests.map((entry) => (
                                                    <TableRow key={ entry.id }>
                                                        <TableCell>
                                                            <Typography>{ entry.id }</Typography>
                                                            <Typography variant="caption">{ entry.name }</Typography>
                                                        </TableCell>
                                                        <TableCell><Chip size="small" label={ entry.status } /></TableCell>
                                                        <TableCell>
                                                            <Button size="small" onClick={ () => setRequestId(entry.id) }>Lihat detail</Button>
                                                        </TableCell>
                                                    </TableRow>
                                                )) }
                                            </TableBody>
                                        </Table>
                                    </TableContainer>
                                </>
                            ) }
                        </Panel>
                    ) }
                    { creating && (
                        <Panel>
                            <Typography variant="h5" gutterBottom>Buat Request UAM</Typography>
                            <TextField fullWidth required margin="normal" label="Nama request" value={ name }
                                onChange={ (event) => setName(event.target.value) } />
                        </Panel>
                    ) }
                    { request && (
                        <Panel>
                            <Row>
                                <Box flexGrow={ 1 }>
                                    <Typography variant="h5">{ request.id }</Typography>
                                    <Typography variant="body2" color="text.secondary">{ request.name }</Typography>
                                </Box>
                                <Chip size="small" label={ request.status } />
                            </Row>
                        </Panel>
                    ) }
                    { showingMatrix && (
                        <Panel>
                            <Row className="mb-4">
                                <Box flexGrow={ 1 }>
                                    <Typography variant="h5">Matriks Position × Role</Typography>
                                    <Typography color="text.secondary" variant="body2">Setiap sel menunjukkan jumlah user unik dengan role tersebut pada position terkait.</Typography>
                                </Box>
                                <Button variant="outlined" disabled={ !rows.length } onClick={ download }>Download CSV</Button>
                            </Row>
                            <Matrix roles={ roles } rows={ rows } />
                        </Panel>
                    ) }
                    { request && <ApprovalHistory events={ request.history ?? [] } /> }
                    { creating && (
                        <Panel>
                            <Row>
                                <Button variant="outlined" disabled={ !name.trim() || !rows.length } onClick={ () => saveDraft("Draft") }>
                                    Simpan draft
                                </Button>
                                <Button variant="contained" disabled={ !name.trim() || !rows.length } onClick={ () => saveDraft("Pending") }>
                                    Submit ke AO
                                </Button>
                            </Row>
                        </Panel>
                    ) }
                    { drafter && request && (request.status === "Draft" || request.status === "Returned") && (
                        <Panel>
                            <Row>
                                <Button variant="contained" onClick={ () => updateStatus("Pending") }>Submit ke AO</Button>
                            </Row>
                        </Panel>
                    ) }
                    { !drafter && request?.status === "Pending" && (
                        <Panel>
                            <Row>
                                <TextField label="Catatan AO" value={ remarks } onChange={ (event) => setRemarks(event.target.value) }
                                    helperText="Wajib diisi untuk Return" />
                                <Button variant="outlined" disabled={ !remarks.trim() } onClick={ () => updateStatus("Returned") }>
                                    Return
                                </Button>
                                <Button variant="contained" onClick={ () => updateStatus("Approved") }>Approve</Button>
                            </Row>
                        </Panel>
                    ) }
                </>
            ) }
        </Content>
    );
};

export default UAMPage;
