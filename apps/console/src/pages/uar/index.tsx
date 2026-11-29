/** Custom UAR frontend prototype for the WSO2 Console. No production APIs are called. */
import Alert from "@oxygen-ui/react/Alert";
import Box from "@oxygen-ui/react/Box";
import Button from "@oxygen-ui/react/Button";
import Checkbox from "@oxygen-ui/react/Checkbox";
import Chip from "@oxygen-ui/react/Chip";
import Dialog from "@oxygen-ui/react/Dialog";
import DialogActions from "@oxygen-ui/react/DialogActions";
import DialogContent from "@oxygen-ui/react/DialogContent";
import DialogTitle from "@oxygen-ui/react/DialogTitle";
import MenuItem from "@oxygen-ui/react/MenuItem";
import Table from "@oxygen-ui/react/Table";
import TableBody from "@oxygen-ui/react/TableBody";
import TableCell from "@oxygen-ui/react/TableCell";
import TableContainer from "@oxygen-ui/react/TableContainer";
import TableHead from "@oxygen-ui/react/TableHead";
import TableRow from "@oxygen-ui/react/TableRow";
import TextField from "@oxygen-ui/react/TextField";
import Typography from "@oxygen-ui/react/Typography";
import { IdentifiableComponentInterface } from "@wso2is/core/models";
import React, { ChangeEvent, FunctionComponent, ReactElement, useState } from "react";
import { useApplicationList } from "@wso2is/admin.applications.v1/api/application";
import {
    ApplicationListInterface,
    ApplicationListItemInterface
} from "@wso2is/admin.applications.v1/models/application";
import {
    AccessItemInterface,
    ApplicationInterface,
    HistoryInterface,
    ItemStatus,
    Recommendation,
    ReviewRequestInterface,
    applications,
    initialRequests,
    populateItems,
    requestStatus
} from "./model";
import { Cards, Content, Panel, Row } from "./styles";

const statusColor = (status: ItemStatus): "default" | "warning" | "success" | "error" =>
    status === "Approved" ? "success" : status === "Pending" ? "warning" : status === "Returned" ? "error" : "default";

const UARPage: FunctionComponent<IdentifiableComponentInterface> = (): ReactElement => {
    const [role, setRole] = useState<string>("Drafter");
    const [appId, setAppId] = useState<string>("");
    const [requestId, setRequestId] = useState<string>("");
    const [requests, setRequests] = useState<ReviewRequestInterface[]>(initialRequests);
    const [search, setSearch] = useState<string>("");
    const [filter, setFilter] = useState<string>("All");
    const [page, setPage] = useState<number>(0);
    const [userSearch, setUserSearch] = useState<string>("");
    const [accountFilter, setAccountFilter] = useState<string>("All");
    const [selected, setSelected] = useState<string[]>([]);
    const [action, setAction] = useState<string>("");
    const [remarks, setRemarks] = useState<string>("");
    const [message, setMessage] = useState<string>("");

    // Fetch real applications from WSO2 IS
    const {
        data: applicationList,
        isLoading: isApplicationListLoading,
        error: applicationListError
    } = useApplicationList("advancedConfigurations,templateId,clientId,issuer", 100, 0, undefined, true, true);

    // Map real applications to UAR ApplicationInterface format
    const realApplications: ApplicationInterface[] = (applicationList?.applications ?? []).map(
        (app: ApplicationListItemInterface): ApplicationInterface => ({
            id: app.id ?? "",
            name: app.name,
            description: app.description ?? "",
            ao: "AO " + app.name.toUpperCase(),
            bpo: "BPO " + app.name.toUpperCase()
        })
    );

    // Combine dummy applications with real applications (avoid duplicates by ID)
    const dummyApplicationIds = new Set(applications.map((a: ApplicationInterface) => a.id));
    const combinedApplications: ApplicationInterface[] = [
        ...applications,
        ...realApplications.filter((app: ApplicationInterface) => !dummyApplicationIds.has(app.id))
    ];

    const app: ApplicationInterface | undefined = combinedApplications.find(
        (entry: ApplicationInterface): boolean => entry.id === appId
    );
    const request: ReviewRequestInterface | undefined = requests.find(
        (entry: ReviewRequestInterface): boolean => entry.id === requestId
    );
    const appRequests: ReviewRequestInterface[] = requests.filter(
        (entry: ReviewRequestInterface): boolean => entry.application === appId
    );
    const eligible: AccessItemInterface[] =
        request?.items.filter((item: AccessItemInterface): boolean =>
            role === "BPO" ? item.status === "Pending" : item.status === "Draft" || item.status === "Returned"
        ) ?? [];
    const editable =
        role === "Drafter" && !!request && request.items.every(item => ["Draft", "Returned"].includes(item.status));
    const filteredItems =
        request?.items.filter(
            item =>
                `${item.user} ${item.email} ${item.role} ${item.unit}`
                    .toLowerCase()
                    .includes(userSearch.toLowerCase()) &&
                (accountFilter === "All" || item.status === accountFilter)
        ) ?? [];
    const visibleItems = filteredItems.slice(page * 5, page * 5 + 5);
    const startCreate = (): void => {
        if (!app || role !== "Drafter") {
            return;
        }
        const id = `UAR-${Date.now()}`;
        setRequests(current => [
            ...current,
            {
                id,
                application: app.id,
                name: "",
                period: "",
                year: String(new Date().getFullYear()),
                due: "",
                nde: "",
                items: [],
                history: []
            }
        ]);
        setRequestId(id);
        setSelected([]);
        setPage(0);
        setUserSearch("");
        setAccountFilter("All");
        setMessage("");
    };
    const updateRequest = (next: ReviewRequestInterface): void => {
        setRequests(current =>
            current.map(
                (entry: ReviewRequestInterface): ReviewRequestInterface => (entry.id === next.id ? next : entry)
            )
        );
    };
    const patchItem = (id: string, change: Partial<AccessItemInterface>): void => {
        if (!request || role !== "Drafter") {
            return;
        }
        updateRequest({
            ...request,
            items: request.items.map(
                (item: AccessItemInterface): AccessItemInterface =>
                    item.id === id && (item.status === "Draft" || item.status === "Returned")
                        ? { ...item, ...change }
                        : item
            )
        });
    };
    const openAction = (next: string): void => {
        setAction(next);
        setRemarks("");
        setMessage("");
    };
    const confirmAction = (): void => {
        if (!request) {
            return;
        }
        if (action === "Submit" && (!request.name.trim() || !request.period.trim() || !request.year?.trim())) {
            setMessage("Lengkapi nama request, tahun, dan periode sebelum Submit.");
            return;
        }
        const targets: AccessItemInterface[] = eligible.filter((item: AccessItemInterface): boolean =>
            selected.includes(item.id)
        );
        if (!targets.length || (action === "Return" && !remarks.trim())) {
            return;
        }
        if (action === "Submit" && targets.some((item: AccessItemInterface): boolean => !item.justification.trim())) {
            setMessage("Lengkapi justifikasi seluruh item yang dipilih.");
            return;
        }
        if ((action === "Submit" && role !== "Drafter") || (action !== "Submit" && role !== "BPO")) {
            return;
        }
        const ids: string[] = targets.map((item: AccessItemInterface): string => item.id);
        const status: ItemStatus = action === "Submit" ? "Pending" : action === "Approve" ? "Approved" : "Returned";
        const event: HistoryInterface = {
            action: action === "Submit" ? "Submit ke BPO" : action,
            actor: role === "BPO" ? app?.bpo ?? "BPO" : "Drafter",
            remarks: remarks.trim(),
            time: new Date().toISOString(),
            itemIds: ids
        };
        updateRequest({
            ...request,
            items: request.items.map(
                (item: AccessItemInterface): AccessItemInterface => (ids.includes(item.id) ? { ...item, status } : item)
            ),
            history: [...request.history, event]
        });
        setSelected([]);
        setAction("");
        setMessage(`${action} berhasil untuk ${ids.length} item (simulasi).`);
    };
    const exportCSV = (): void => {
        if (!request) {
            return;
        }
        const rows: string[][] = [
            ["User", "Email", "Unit", "Role", "Last login", "Recommendation", "Justification", "Status"],
            ...request.items.map((item: AccessItemInterface): string[] => [
                item.user,
                item.email,
                item.unit,
                item.role,
                item.lastLogin,
                item.recommendation,
                item.justification,
                item.status
            ])
        ];
        const csv: string =
            "\uFEFF" +
            rows
                .map((row: string[]): string =>
                    row
                        .map(
                            (cell: string): string =>
                                `"${(/^[=+@\-]/.test(cell) ? "'" + cell : cell).replace(/"/g, '""')}"`
                        )
                        .join(",")
                )
                .join("\r\n");
        const url: string = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
        const link: HTMLAnchorElement = document.createElement("a");
        link.href = url;
        link.download = `${request.id}.csv`;
        link.click();
        URL.revokeObjectURL(url);
    };
    return (
        <Content data-componentid="uar-mockup">
            <Row>
                <Box flexGrow={1}>
                    <Typography variant="h3">User Access Review</Typography>
                    <Typography color="text.secondary">
                        Review dan sertifikasi ulang akses aplikasi • Drafter → BPO
                    </Typography>
                </Box>
                <TextField
                    select
                    label="Simulasi peran"
                    value={role}
                    onChange={(event: ChangeEvent<HTMLInputElement>): void => {
                        setRole(event.target.value);
                        setSelected([]);
                        setAction("");
                    }}
                >
                    <MenuItem value="Drafter">Drafter UAR</MenuItem>
                    <MenuItem value="BPO">BPO aplikasi</MenuItem>
                </TextField>
            </Row>
            <Alert severity="info">
                Mockup dengan data contoh. Pergantian peran hanya untuk demonstrasi; perubahan tersimpan selama halaman
                terbuka.
            </Alert>
            {message && (
                <Alert severity="info" onClose={(): void => setMessage("")}>
                    {message}
                </Alert>
            )}
            {!app ? (
                <>
                    <Typography variant="h5">Aplikasi UAR Saya</Typography>
                    <Cards>
                        {combinedApplications.map(
                            (entry: ApplicationInterface): ReactElement => (
                                <Panel key={entry.id}>
                                    <Typography variant="h5">{entry.name}</Typography>
                                    <Typography color="text.secondary">{entry.description}</Typography>
                                    <Typography paragraph>BPO: {entry.bpo}</Typography>
                                    <Button
                                        variant="contained"
                                        onClick={(): void => {
                                            setAppId(entry.id);
                                            setSearch("");
                                        }}
                                    >
                                        Buka aplikasi
                                    </Button>
                                </Panel>
                            )
                        )}
                    </Cards>
                </>
            ) : (
                <>
                    <Row>
                        <Button
                            onClick={(): void => {
                                if (request) {
                                    setRequestId("");
                                } else {
                                    setAppId("");
                                }
                                setSelected([]);
                                setMessage("");
                            }}
                        >
                            ← {request ? "Daftar request" : "Aplikasi UAR Saya"}
                        </Button>
                        <Typography variant="h5">{app.name}</Typography>
                        <Chip label={`BPO: ${app.bpo}`} />
                    </Row>
                    {!request ? (
                        <>
                            <Cards>
                                {(["Draft", "Pending", "Returned", "Approved"] as ItemStatus[]).map(
                                    (status: ItemStatus): ReactElement => (
                                        <Panel key={status}>
                                            <Typography color="text.secondary">{status} · request</Typography>
                                            <Typography variant="h3">
                                                {
                                                    appRequests.filter(
                                                        (entry: ReviewRequestInterface): boolean =>
                                                            requestStatus(entry) === status
                                                    ).length
                                                }
                                            </Typography>
                                        </Panel>
                                    )
                                )}
                            </Cards>
                            <Panel>
                                <Row className="mb-4">
                                    <TextField
                                        label="Cari request"
                                        value={search}
                                        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                                            setSearch(event.target.value)
                                        }
                                    />
                                    <TextField
                                        select
                                        label="Status"
                                        value={filter}
                                        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                                            setFilter(event.target.value)
                                        }
                                    >
                                        {["All", "Draft", "Pending", "Returned", "Approved"].map(
                                            (value: string): ReactElement => (
                                                <MenuItem key={value} value={value}>
                                                    {value}
                                                </MenuItem>
                                            )
                                        )}
                                    </TextField>
                                    <Box flexGrow={1} />
                                    {role === "Drafter" && (
                                        <Button variant="contained" onClick={startCreate}>
                                            Buat Request UAR
                                        </Button>
                                    )}
                                </Row>
                                <TableContainer>
                                    <Table aria-label="Daftar request UAR">
                                        <TableHead>
                                            <TableRow>
                                                {[
                                                    "Request",
                                                    "Periode",
                                                    "Jatuh tempo",
                                                    "Item akses",
                                                    "Status",
                                                    "Aksi"
                                                ].map(
                                                    (label: string): ReactElement => (
                                                        <TableCell key={label}>{label}</TableCell>
                                                    )
                                                )}
                                            </TableRow>
                                        </TableHead>
                                        <TableBody>
                                            {appRequests
                                                .filter(
                                                    (entry: ReviewRequestInterface): boolean =>
                                                        `${entry.id} ${entry.name}`
                                                            .toLowerCase()
                                                            .includes(search.toLowerCase()) &&
                                                        (filter === "All" || requestStatus(entry) === filter)
                                                )
                                                .map(
                                                    (entry: ReviewRequestInterface): ReactElement => (
                                                        <TableRow key={entry.id}>
                                                            <TableCell>
                                                                <Typography>{entry.name}</Typography>
                                                                <Typography variant="caption">{entry.id}</Typography>
                                                            </TableCell>
                                                            <TableCell>{entry.period}</TableCell>
                                                            <TableCell>{entry.due || "—"}</TableCell>
                                                            <TableCell>{entry.items.length}</TableCell>
                                                            <TableCell>
                                                                <Chip
                                                                    size="small"
                                                                    color={statusColor(requestStatus(entry))}
                                                                    label={requestStatus(entry)}
                                                                />
                                                            </TableCell>
                                                            <TableCell>
                                                                <Button
                                                                    onClick={(): void => {
                                                                        setRequestId(entry.id);
                                                                        setSelected([]);
                                                                        setPage(0);
                                                                        setUserSearch("");
                                                                        setAccountFilter("All");
                                                                    }}
                                                                >
                                                                    Lihat detail
                                                                </Button>
                                                            </TableCell>
                                                        </TableRow>
                                                    )
                                                )}
                                        </TableBody>
                                    </Table>
                                </TableContainer>
                                {!appRequests.length && (
                                    <Typography paragraph>
                                        Belum ada request. Buat request untuk memulai review.
                                    </Typography>
                                )}
                            </Panel>
                        </>
                    ) : (
                        <>
                            <Panel>
                                <Row className="mb-2">
                                    <Box flexGrow={1}>
                                        <Typography variant="h5">{request.name || "Create Access Review"}</Typography>
                                        <Typography color="text.secondary">
                                            {request.id} · {request.period || "Periode belum diisi"}{" "}
                                            {request.year || ""}
                                        </Typography>
                                    </Box>
                                    <Chip color={statusColor(requestStatus(request))} label={requestStatus(request)} />
                                    <Button variant="outlined" onClick={exportCSV}>
                                        Download CSV (Excel)
                                    </Button>
                                </Row>
                                <Typography paragraph>
                                    Alur approval: Drafter UAR → BPO aplikasi → Selesai. Return kembali ke Drafter.
                                </Typography>
                                <Row>
                                    {(["Draft", "Pending", "Returned", "Approved"] as ItemStatus[]).map(
                                        (status: ItemStatus): ReactElement => (
                                            <Chip
                                                key={status}
                                                label={`${status}: ${
                                                    request.items.filter(
                                                        (item: AccessItemInterface): boolean => item.status === status
                                                    ).length
                                                } item`}
                                            />
                                        )
                                    )}
                                </Row>
                            </Panel>
                            <Panel>
                                <Typography variant="h5" gutterBottom>
                                    Informasi Request
                                </Typography>
                                <Box display="grid" gridTemplateColumns="repeat(auto-fit, minmax(220px, 1fr))" gap={2}>
                                    <TextField fullWidth label="Aplikasi" value={app.name} disabled />
                                    <TextField
                                        fullWidth
                                        required
                                        label="Batch Name / Nama Request"
                                        value={request.name}
                                        disabled={!editable}
                                        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                                            updateRequest({ ...request, name: event.target.value })
                                        }
                                    />
                                    <TextField
                                        fullWidth
                                        required
                                        label="Tahun"
                                        value={request.year || "2026"}
                                        disabled={!editable}
                                        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                                            updateRequest({ ...request, year: event.target.value })
                                        }
                                    />
                                    <TextField
                                        fullWidth
                                        required
                                        label="Periode"
                                        placeholder="Contoh: Q4 / Semester II"
                                        value={request.period}
                                        disabled={!editable}
                                        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                                            updateRequest({ ...request, period: event.target.value })
                                        }
                                    />
                                </Box>
                                {editable && (
                                    <Box mt={2}>
                                        <Button
                                            variant="contained"
                                            disabled={request.items.length > 0}
                                            onClick={(): void => {
                                                if (
                                                    !request.name.trim() ||
                                                    !request.year?.trim() ||
                                                    !request.period.trim()
                                                ) {
                                                    setMessage(
                                                        "Lengkapi nama request, tahun, dan periode sebelum Populate."
                                                    );
                                                    return;
                                                }
                                                const items = populateItems();
                                                updateRequest({ ...request, items });
                                                setSelected(items.map(item => item.id));
                                                setPage(0);
                                                setMessage("");
                                            }}
                                        >
                                            Populate
                                        </Button>
                                        <Typography variant="caption" display="block">
                                            Populate memuat data contoh untuk direview pada halaman ini.
                                        </Typography>
                                    </Box>
                                )}
                            </Panel>
                            <Panel>
                                <Row>
                                    <Typography variant="h5">Detail pengguna dan role</Typography>
                                    <Box flexGrow={1} />
                                    <Typography>{selected.length} item dipilih</Typography>
                                </Row>
                                <Row sx={{ my: 2 }}>
                                    <TextField
                                        size="small"
                                        label="Search User"
                                        value={userSearch}
                                        onChange={(event: ChangeEvent<HTMLInputElement>): void => {
                                            setUserSearch(event.target.value);
                                            setPage(0);
                                        }}
                                    />
                                    <TextField
                                        select
                                        size="small"
                                        label="Filter akun"
                                        value={accountFilter}
                                        onChange={(event: ChangeEvent<HTMLInputElement>): void => {
                                            setAccountFilter(event.target.value);
                                            setPage(0);
                                        }}
                                    >
                                        {["All", "Draft", "Pending", "Returned", "Approved"].map(value => (
                                            <MenuItem key={value} value={value}>
                                                {value === "All" ? "All Accounts" : value}
                                            </MenuItem>
                                        ))}
                                    </TextField>
                                </Row>
                                <TableContainer>
                                    <Table sx={{ minWidth: 1450 }} aria-label="Item review akses">
                                        <TableHead>
                                            <TableRow>
                                                <TableCell padding="checkbox">
                                                    <Checkbox
                                                        inputProps={{
                                                            "aria-label": "Pilih seluruh item yang dapat diproses"
                                                        }}
                                                        checked={
                                                            eligible.length > 0 && selected.length === eligible.length
                                                        }
                                                        indeterminate={
                                                            selected.length > 0 && selected.length < eligible.length
                                                        }
                                                        disabled={!eligible.length}
                                                        onChange={(
                                                            _event: ChangeEvent<HTMLInputElement>,
                                                            checked: boolean
                                                        ): void =>
                                                            setSelected(
                                                                checked
                                                                    ? eligible.map(
                                                                          (item: AccessItemInterface): string => item.id
                                                                      )
                                                                    : []
                                                            )
                                                        }
                                                    />
                                                </TableCell>
                                                {[
                                                    "Pengguna",
                                                    "Employment / Role",
                                                    "Dates",
                                                    "Unit",
                                                    "Criteria",
                                                    "Exception Name",
                                                    "Previous Position",
                                                    "Recommendation",
                                                    "Justification",
                                                    "Comment",
                                                    "Status"
                                                ].map(
                                                    (label: string): ReactElement => (
                                                        <TableCell key={label}>{label}</TableCell>
                                                    )
                                                )}
                                            </TableRow>
                                        </TableHead>
                                        <TableBody>
                                            {visibleItems.map(
                                                (item: AccessItemInterface): ReactElement => (
                                                    <TableRow key={item.id}>
                                                        <TableCell padding="checkbox">
                                                            <Checkbox
                                                                checked={selected.includes(item.id)}
                                                                disabled={
                                                                    !eligible.some(
                                                                        (entry: AccessItemInterface): boolean =>
                                                                            entry.id === item.id
                                                                    )
                                                                }
                                                                inputProps={{
                                                                    "aria-label": `Pilih ${item.user} ${item.role}`
                                                                }}
                                                                onChange={(
                                                                    _event: ChangeEvent<HTMLInputElement>,
                                                                    checked: boolean
                                                                ): void =>
                                                                    setSelected(
                                                                        checked
                                                                            ? [...selected, item.id]
                                                                            : selected.filter(
                                                                                  (id: string): boolean =>
                                                                                      id !== item.id
                                                                              )
                                                                    )
                                                                }
                                                            />
                                                        </TableCell>
                                                        <TableCell>
                                                            <Typography>{item.user}</Typography>
                                                            <Typography variant="caption">{item.email}</Typography>
                                                        </TableCell>
                                                        <TableCell>
                                                            {item.position || item.role}
                                                            <Typography variant="caption" display="block">
                                                                {item.role}
                                                            </Typography>
                                                        </TableCell>
                                                        <TableCell>
                                                            <Typography variant="caption" display="block">
                                                                Created Date
                                                            </Typography>
                                                            <Chip
                                                                size="small"
                                                                variant="outlined"
                                                                label={item.createdDate || "2025-01-15"}
                                                            />
                                                            <Typography variant="caption" display="block">
                                                                Last Login
                                                            </Typography>
                                                            <Chip
                                                                size="small"
                                                                variant="outlined"
                                                                label={item.lastLogin}
                                                            />
                                                        </TableCell>
                                                        <TableCell>{item.unit}</TableCell>
                                                        <TableCell>{item.criteria || "User active"}</TableCell>
                                                        <TableCell>{item.exception || "None"}</TableCell>
                                                        <TableCell>{item.previousPosition || "—"}</TableCell>
                                                        <TableCell>
                                                            <TextField
                                                                select
                                                                sx={{ minWidth: 230 }}
                                                                label="Choose Recommendation"
                                                                size="small"
                                                                value={item.recommendation}
                                                                disabled={
                                                                    role !== "Drafter" ||
                                                                    !["Draft", "Returned"].includes(item.status)
                                                                }
                                                                onChange={(
                                                                    event: ChangeEvent<HTMLInputElement>
                                                                ): void =>
                                                                    patchItem(item.id, {
                                                                        recommendation: event.target
                                                                            .value as Recommendation
                                                                    })
                                                                }
                                                            >
                                                                {[
                                                                    "User active",
                                                                    "OK according to assignment",
                                                                    "Delete due to retirement",
                                                                    "Delete for not logging in > 90 days",
                                                                    "Delete because it does not match UAM",
                                                                    "Role modification",
                                                                    "Delete role",
                                                                    "Delete due to mutation and/or promotion",
                                                                    "Request exception",
                                                                    "Retain",
                                                                    "Revoke",
                                                                    "Modify"
                                                                ].map(
                                                                    (value: string): ReactElement => (
                                                                        <MenuItem key={value} value={value}>
                                                                            {value}
                                                                        </MenuItem>
                                                                    )
                                                                )}
                                                            </TextField>
                                                        </TableCell>
                                                        <TableCell>
                                                            <TextField
                                                                label="Justifikasi"
                                                                size="small"
                                                                multiline
                                                                value={item.justification}
                                                                disabled={
                                                                    role !== "Drafter" ||
                                                                    !["Draft", "Returned"].includes(item.status)
                                                                }
                                                                onChange={(
                                                                    event: ChangeEvent<HTMLInputElement>
                                                                ): void =>
                                                                    patchItem(item.id, {
                                                                        justification: event.target.value
                                                                    })
                                                                }
                                                            />
                                                        </TableCell>
                                                        <TableCell>
                                                            <TextField
                                                                size="small"
                                                                multiline
                                                                label="Comment"
                                                                value={item.comment || ""}
                                                                disabled={
                                                                    role !== "Drafter" ||
                                                                    !["Draft", "Returned"].includes(item.status)
                                                                }
                                                                onChange={(
                                                                    event: ChangeEvent<HTMLInputElement>
                                                                ): void =>
                                                                    patchItem(item.id, { comment: event.target.value })
                                                                }
                                                            />
                                                        </TableCell>
                                                        <TableCell>
                                                            <Chip
                                                                size="small"
                                                                color={statusColor(item.status)}
                                                                label={item.status}
                                                            />
                                                        </TableCell>
                                                    </TableRow>
                                                )
                                            )}
                                        </TableBody>
                                    </Table>
                                </TableContainer>
                                {!request.items.length && (
                                    <Typography sx={{ py: 3 }}>
                                        Lengkapi informasi request lalu klik Populate untuk memuat data akses.
                                    </Typography>
                                )}
                                <Row sx={{ mt: 2 }}>
                                    <Typography variant="body2">
                                        {filteredItems.length} item · Halaman {page + 1} /{" "}
                                        {Math.max(1, Math.ceil(filteredItems.length / 5))}
                                    </Typography>
                                    <Box flexGrow={1} />
                                    <Button disabled={page === 0} onClick={(): void => setPage(page - 1)}>
                                        Sebelumnya
                                    </Button>
                                    <Button
                                        disabled={(page + 1) * 5 >= filteredItems.length}
                                        onClick={(): void => setPage(page + 1)}
                                    >
                                        Berikutnya
                                    </Button>
                                </Row>
                            </Panel>
                            <Panel>
                                <Typography variant="h5">Attachment NDE</Typography>
                                <Typography paragraph>{request.nde || "Belum ada dokumen dipilih."}</Typography>
                                <Button disabled={!editable} component="label" variant="outlined">
                                    Pilih NDE (simulasi)
                                    <input
                                        hidden
                                        type="file"
                                        onChange={(event: ChangeEvent<HTMLInputElement>): void => {
                                            const file: File | undefined = event.target.files?.[0];
                                            if (file) {
                                                updateRequest({ ...request, nde: file.name });
                                            }
                                        }}
                                    />
                                </Button>
                                <Typography variant="caption" display="block">
                                    Hanya nama file dicatat; file belum diunggah. Aturan wajib, format, dan ukuran NDE
                                    menunggu penetapan scope.
                                </Typography>
                            </Panel>
                            <Panel>
                                <Typography variant="h5">Riwayat tindakan</Typography>
                                {request.history.map(
                                    (entry: HistoryInterface, index: number): ReactElement => (
                                        <Box key={index} my={2}>
                                            <Typography>
                                                {entry.action} · {entry.actor} ·{" "}
                                                {new Date(entry.time).toLocaleString("id-ID", {
                                                    timeZone: "Asia/Jakarta"
                                                })}{" "}
                                                WIB
                                            </Typography>
                                            <Typography color="text.secondary">
                                                {entry.remarks || "Tanpa remarks"} · Item: {entry.itemIds.join(", ")}
                                            </Typography>
                                        </Box>
                                    )
                                )}
                                {!request.history.length && <Typography>Belum ada tindakan.</Typography>}
                            </Panel>
                            <Panel>
                                <Row>
                                    <Typography variant="body2">
                                        {selected.length} item dipilih untuk diproses
                                    </Typography>
                                    <Box flexGrow={1} />
                                    <Button
                                        variant="outlined"
                                        onClick={(): void => {
                                            setRequestId("");
                                            setSelected([]);
                                        }}
                                    >
                                        Kembali ke daftar
                                    </Button>
                                    {role === "Drafter" ? (
                                        <Button
                                            variant="contained"
                                            disabled={!selected.some(id => eligible.some(item => item.id === id))}
                                            onClick={(): void => openAction("Submit")}
                                        >
                                            Submit ke BPO
                                        </Button>
                                    ) : (
                                        <>
                                            <Button
                                                variant="outlined"
                                                disabled={!selected.length}
                                                onClick={(): void => openAction("Return")}
                                            >
                                                Return
                                            </Button>
                                            <Button
                                                variant="contained"
                                                disabled={!selected.length}
                                                onClick={(): void => openAction("Approve")}
                                            >
                                                Approve
                                            </Button>
                                        </>
                                    )}
                                </Row>
                            </Panel>
                        </>
                    )}
                </>
            )}
            <Dialog open={Boolean(action)} onClose={(): void => setAction("")} fullWidth maxWidth="sm">
                <DialogTitle>
                    {action} {selected.length} item akses
                </DialogTitle>
                <DialogContent>
                    <Typography paragraph>
                        {action === "Return"
                            ? "Item kembali ke Drafter UAR untuk diperbaiki."
                            : action === "Approve"
                            ? "Persetujuan BPO menyelesaikan approval item yang dipilih."
                            : "Kirim item yang dipilih kepada BPO aplikasi."}
                    </Typography>
                    {request?.items
                        .filter((item: AccessItemInterface): boolean => selected.includes(item.id))
                        .map(
                            (item: AccessItemInterface): ReactElement => (
                                <Typography key={item.id}>
                                    {item.user} · {item.role} · {item.recommendation}
                                </Typography>
                            )
                        )}
                    <TextField
                        fullWidth
                        multiline
                        margin="normal"
                        label={action === "Return" ? "Alasan / remarks (wajib)" : "Remarks (optional)"}
                        required={action === "Return"}
                        value={remarks}
                        onChange={(event: ChangeEvent<HTMLInputElement>): void => setRemarks(event.target.value)}
                    />
                    {message && <Alert severity="warning">{message}</Alert>}
                </DialogContent>
                <DialogActions>
                    <Button onClick={(): void => setAction("")}>Batal</Button>
                    <Button
                        variant="contained"
                        disabled={action === "Return" && !remarks.trim()}
                        onClick={confirmAction}
                    >
                        Konfirmasi {action}
                    </Button>
                </DialogActions>
            </Dialog>
        </Content>
    );
};
export default UARPage;
