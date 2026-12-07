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
import { useApplicationList } from "@wso2is/admin.applications.v1/api/application";
import {
    ActivePeriodInfoInterface,
    ApprovalStep,
    PICAssignment,
    formatPeriodType,
    getActivePeriodInfo,
    isUARConfigured,
    matchesActivePeriod,
    picStorageKey,
    picUserLabel,
    readPICAssignment
} from "@wso2is/admin.applications.v1/components/settings/application-pic-model";
import { ApplicationListItemInterface } from "@wso2is/admin.applications.v1/models/application";
import { AppState } from "@wso2is/admin.core.v1/store";
import { IdentifiableComponentInterface } from "@wso2is/core/models";
import React, { ChangeEvent, FunctionComponent, ReactElement, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import {
    AccessItemInterface,
    HistoryInterface,
    ItemStatus,
    RECOMMENDATION_OPTIONS,
    Recommendation,
    ReviewRequestInterface,
    UARStoreInterface,
    applyUARAction,
    populateItemsFromUAM,
    readUARStore,
    requestStatus,
    uarCampaignCsv,
    writeUARStore
} from "./model";
import { Cards, Content, Panel, Row } from "./styles";

interface ConfiguredUARAppInterface {
    id: string;
    name: string;
    description: string;
    pic: PICAssignment;
}

interface ActorOptionInterface {
    key: string;
    label: string;
    role: "DRAFTER_UAR" | "BPO";
    step: number;
}

const statusColor = (status: ItemStatus): "default" | "warning" | "success" | "error" =>
    status === "Approved"
        ? "success"
        : status === "Pending"
            ? "warning"
            : status === "Returned"
                ? "error"
                : "default";

const UARPage: FunctionComponent<IdentifiableComponentInterface> = (): ReactElement => {
    const tenantDomain: string = useSelector((state: AppState) => state.auth.tenantDomain);
    const consoleBasePath: string = window.location.pathname.replace(/\/(uam|uar|executive-summary)(\/.*)?$/, "");

    const [ store, setStore ] = useState<UARStoreInterface>(readUARStore);
    const [ appId, setAppId ] = useState<string>("");
    const [ actorKey, setActorKey ] = useState<string>("DRAFTER:0");
    const [ requestId, setRequestId ] = useState<string>("");
    const [ search, setSearch ] = useState<string>("");
    const [ filter, setFilter ] = useState<string>("All");
    const [ page, setPage ] = useState<number>(0);
    const [ userSearch, setUserSearch ] = useState<string>("");
    const [ accountFilter, setAccountFilter ] = useState<string>("All");
    const [ selected, setSelected ] = useState<string[]>([]);
    const [ actionModal, setActionModal ] = useState<"SUBMIT" | "APPROVE" | "RETURN" | "">("");
    const [ remarks, setRemarks ] = useState<string>("");
    const [ message, setMessage ] = useState<string>("");

    const { data: applicationList, isLoading: isApplicationListLoading } = useApplicationList(
        "advancedConfigurations,templateId,clientId,issuer",
        100,
        0,
        undefined,
        true,
        true
    );

    // FR-03 / FRS-M4-01: Filter strictly to applications configured for UAR in Tab UAM UAR
    const configuredApps: ConfiguredUARAppInterface[] = useMemo((): ConfiguredUARAppInterface[] => {
        const apps: ApplicationListItemInterface[] = applicationList?.applications ?? [];
        const result: ConfiguredUARAppInterface[] = [];

        for (const item of apps) {
            if (!item.id) {
                continue;
            }
            try {
                const key: string = picStorageKey(tenantDomain, item.id, `${consoleBasePath}/applications`);
                const pic: PICAssignment = readPICAssignment(window.localStorage.getItem(key));

                if (isUARConfigured(pic)) {
                    result.push({
                        description: item.description ?? "",
                        id: item.id,
                        name: item.name,
                        pic
                    });
                }
            } catch {
                // Skip malformed entry
            }
        }

        return result;
    }, [ applicationList, consoleBasePath, tenantDomain ]);

    const selectedApp: ConfiguredUARAppInterface | undefined = configuredApps.find(
        (entry: ConfiguredUARAppInterface): boolean => entry.id === appId
    );

    const persistStore = (updater: (current: UARStoreInterface) => UARStoreInterface): void => {
        setStore((current: UARStoreInterface): UARStoreInterface => {
            const next: UARStoreInterface = updater(current);

            writeUARStore(next);

            return next;
        });
    };

    const actorOptions: ActorOptionInterface[] = useMemo((): ActorOptionInterface[] => {
        if (!selectedApp) {
            return [ { key: "DRAFTER:0", label: "Drafter UAR", role: "DRAFTER_UAR", step: 0 } ];
        }
        const { pic } = selectedApp;

        return [
            {
                key: "DRAFTER:0",
                label: `Drafter UAR · ${picUserLabel(pic.drafterUAR, pic.users)}`,
                role: "DRAFTER_UAR",
                step: 0
            },
            ...pic.bpoSteps.map((step: ApprovalStep, idx: number): ActorOptionInterface => ({
                key: `BPO:${idx + 1}`,
                label: `BPO ${idx + 1} · ${picUserLabel(step.userId, pic.users)}`,
                role: "BPO",
                step: idx + 1
            }))
        ];
    }, [ selectedApp ]);

    const activeActor: ActorOptionInterface = actorOptions.find(
        (option: ActorOptionInterface): boolean => option.key === actorKey
    ) ?? actorOptions[0];

    const appRequests: ReviewRequestInterface[] = store.campaigns.filter(
        (entry: ReviewRequestInterface): boolean => entry.application === appId
    );

    const request: ReviewRequestInterface | undefined = appRequests.find(
        (entry: ReviewRequestInterface): boolean => entry.id === requestId
    );

    const activePeriod: ActivePeriodInfoInterface | null = selectedApp
        ? getActivePeriodInfo(selectedApp.pic.uarPeriodType)
        : null;

    const hasActivePeriodCampaign: boolean = Boolean(
        activePeriod &&
        appRequests.some(
            (entry: ReviewRequestInterface): boolean =>
                matchesActivePeriod(entry.year, entry.period, activePeriod)
        )
    );

    const eligible: AccessItemInterface[] = request?.items.filter((item: AccessItemInterface): boolean =>
        activeActor.role === "DRAFTER_UAR"
            ? item.currentBpoStep === 0 && (item.status === "Draft" || item.status === "Returned")
            : item.currentBpoStep === activeActor.step && (item.status === "Pending" || item.status === "Returned")
    ) ?? [];

    const editableMetadata: boolean = Boolean(
        activeActor.role === "DRAFTER_UAR" &&
        request &&
        request.items.every((item: AccessItemInterface): boolean => item.currentBpoStep === 0)
    );

    const filteredItems: AccessItemInterface[] = request?.items.filter((item: AccessItemInterface): boolean =>
        `${item.user} ${item.email} ${item.role} ${item.unit} ${item.nik}`
            .toLowerCase()
            .includes(userSearch.toLowerCase()) &&
        (accountFilter === "All" || item.status === accountFilter)
    ) ?? [];

    const visibleItems: AccessItemInterface[] = filteredItems.slice(page * 5, page * 5 + 5);

    const updateCampaign = (next: ReviewRequestInterface): void => {
        persistStore((current: UARStoreInterface): UARStoreInterface => ({
            campaigns: current.campaigns.map((entry: ReviewRequestInterface): ReviewRequestInterface =>
                entry.id === next.id ? next : entry
            )
        }));
    };

    const startCreate = (): void => {
        if (!selectedApp || activeActor.role !== "DRAFTER_UAR") {
            return;
        }
        const now: string = new Date().toISOString();
        const year: string = activePeriod?.year ?? String(new Date().getFullYear());
        const period: string = activePeriod?.period ?? `Q${Math.ceil((new Date().getMonth() + 1) / 3)}`;
        const id: string = `UAR-${year}-${period}-${String(store.campaigns.length + 1).padStart(3, "0")}`;
        const created: ReviewRequestInterface = {
            application: selectedApp.id,
            applicationName: selectedApp.name,
            createdAt: now,
            due: activePeriod?.dueDate ?? "",
            history: [],
            id,
            items: [],
            name: `Review akses ${selectedApp.name} — ${period} ${year}`,
            nde: "",
            period,
            returnCount: 0,
            totalBpoSteps: selectedApp.pic.bpoSteps.length,
            updatedAt: now,
            year
        };

        persistStore((current: UARStoreInterface): UARStoreInterface => ({
            campaigns: [ created, ...current.campaigns ]
        }));
        setRequestId(id);
        setSelected([]);
        setPage(0);
        setUserSearch("");
        setAccountFilter("All");
        setMessage("");
    };

    const patchItem = (id: string, change: Partial<AccessItemInterface>): void => {
        if (!request || activeActor.role !== "DRAFTER_UAR") {
            return;
        }
        updateCampaign({
            ...request,
            items: request.items.map((item: AccessItemInterface): AccessItemInterface =>
                item.id === id && item.currentBpoStep === 0 && (item.status === "Draft" || item.status === "Returned")
                    ? { ...item, ...change }
                    : item
            ),
            updatedAt: new Date().toISOString()
        });
    };

    const confirmAction = (): void => {
        if (!request || !actionModal) {
            return;
        }
        if (actionModal === "SUBMIT" && (!request.name.trim() || !request.period.trim() || !request.year.trim())) {
            setMessage("Lengkapi nama campaign, tahun, dan periode sebelum Submit.");

            return;
        }
        const targets: AccessItemInterface[] = eligible.filter((item: AccessItemInterface): boolean =>
            selected.includes(item.id)
        );

        if (!targets.length || (actionModal === "RETURN" && !remarks.trim())) {
            return;
        }
        if (actionModal === "SUBMIT" && targets.some((item: AccessItemInterface): boolean => !item.justification.trim())) {
            setMessage("Lengkapi justifikasi seluruh item yang dipilih.");

            return;
        }

        const updated: ReviewRequestInterface = applyUARAction(request, {
            action: actionModal,
            actorName: activeActor.label,
            actorRole: activeActor.role,
            actorStep: activeActor.step,
            itemIds: targets.map((item: AccessItemInterface): string => item.id),
            remarks
        });

        updateCampaign(updated);
        setSelected([]);
        setActionModal("");
        setRemarks("");
        setMessage(
            actionModal === "RETURN"
                ? `${targets.length} item dikembalikan dari BPO ${activeActor.step} ke `
                    + `${activeActor.step === 1 ? "Drafter UAR" : `BPO ${activeActor.step - 1}`}.`
                : `${actionModal} berhasil untuk ${targets.length} item.`
        );
    };

    const exportCSV = (): void => {
        if (!request) {
            return;
        }
        const url: string = URL.createObjectURL(
            new Blob([ uarCampaignCsv(request) ], { type: "text/csv;charset=utf-8" })
        );
        const link: HTMLAnchorElement = document.createElement("a");

        link.href = url;
        link.download = `${request.id}-uar-handover.csv`;
        link.click();
        window.setTimeout((): void => URL.revokeObjectURL(url), 1000);
    };

    return (
        <Content data-componentid="uar-mockup">
            <Row>
                <Box flexGrow={ 1 }>
                    <Typography variant="h3">User Access Review (UAR)</Typography>
                    <Typography color="text.secondary">
                        Sertifikasi ulang akses aplikasi lanjutan UAM · Drafter UAR → BPO 1..N → Approved (Handover IT Telin)
                    </Typography>
                </Box>
                { selectedApp && (
                    <TextField
                        select
                        size="small"
                        label="Simulasi peran aktif"
                        value={ activeActor.key }
                        onChange={ (event: ChangeEvent<HTMLInputElement>): void => {
                            setActorKey(event.target.value);
                            setSelected([]);
                            setActionModal("");
                        } }
                    >
                        { actorOptions.map((option: ActorOptionInterface): ReactElement => (
                            <MenuItem key={ option.key } value={ option.key }>
                                { option.label }
                            </MenuItem>
                        )) }
                    </TextField>
                ) }
            </Row>

            { message && (
                <Alert severity="info" onClose={ (): void => setMessage("") }>
                    { message }
                </Alert>
            ) }

            { !selectedApp ? (
                <>
                    <Typography variant="h5">
                        Aplikasi Terkonfigurasi UAR ({ configuredApps.length })
                    </Typography>
                    { isApplicationListLoading ? (
                        <Typography>Memuat daftar aplikasi WSO2IS...</Typography>
                    ) : configuredApps.length === 0 ? (
                        <Alert severity="info">
                            Belum ada aplikasi yang memiliki konfigurasi UAR aktif. Buka menu{" "}
                            <strong>Applications → Application Detail → Tab UAM UAR</strong> untuk menetapkan Drafter
                            UAR, minimal satu Business Process Owner (BPO), dan Set Waktu UAR terlebih dahulu.
                        </Alert>
                    ) : (
                        <Cards>
                            { configuredApps.map((entry: ConfiguredUARAppInterface): ReactElement => (
                                <Panel key={ entry.id }>
                                    <Typography variant="h5">{ entry.name }</Typography>
                                    <Typography variant="body2" color="text.secondary" sx={ { mb: 1 } }>
                                        Drafter: { picUserLabel(entry.pic.drafterUAR, entry.pic.users) } ·{ " " }
                                        { entry.pic.bpoSteps.length } tahap BPO
                                    </Typography>
                                    <Typography variant="caption" color="text.secondary" display="block" sx={ { mb: 2 } }>
                                        Tipe Periode: { formatPeriodType(entry.pic.uarPeriodType) }
                                    </Typography>
                                    <Button
                                        variant="contained"
                                        onClick={ (): void => {
                                            setAppId(entry.id);
                                            setActorKey("DRAFTER:0");
                                            setRequestId("");
                                            setSearch("");
                                            setMessage("");
                                        } }
                                    >
                                        Buka aplikasi
                                    </Button>
                                </Panel>
                            )) }
                        </Cards>
                    ) }
                </>
            ) : (
                <>
                    <Row>
                        <Button
                            onClick={ (): void => {
                                if (request) {
                                    setRequestId("");
                                } else {
                                    setAppId("");
                                }
                                setSelected([]);
                                setMessage("");
                            } }
                        >
                            ← { request ? "Daftar campaign UAR" : "Daftar aplikasi UAR" }
                        </Button>
                        <Box flexGrow={ 1 }>
                            <Typography variant="h5">{ selectedApp.name }</Typography>
                            <Typography variant="caption" color="text.secondary">
                                Tipe Periode UAR: { formatPeriodType(selectedApp.pic.uarPeriodType) }
                            </Typography>
                        </Box>
                        <Chip label={ `${selectedApp.pic.bpoSteps.length} Tahap BPO` } />
                    </Row>

                    { /* FR-05 / FRS-M4-02: Alert severity="info" berbasis kalender berjalan (Quarterly / Monthly) */ }
                    { activePeriod && !hasActivePeriodCampaign && (
                        <Alert
                            severity="info"
                            data-componentid="uar-active-period-alert"
                            action={
                                activeActor.role === "DRAFTER_UAR" && !request ? (
                                    <Button color="inherit" size="small" onClick={ startCreate }>
                                        Buat Campaign { activePeriod.periodKey }
                                    </Button>
                                ) : undefined
                            }
                        >
                            Belum ada pengajuan review UAR untuk aplikasi <strong>{ selectedApp.name }</strong> pada{ " " }
                            { activePeriod.periodType === "QUARTERLY" ? "kuartal berjalan" : "bulan berjalan" }{ " " }
                            <strong>{ activePeriod.label }</strong>.
                        </Alert>
                    ) }

                    { !request ? (
                        <>
                            <Cards>
                                { ([ "Draft", "Pending", "Returned", "Approved" ] as ItemStatus[]).map(
                                    (status: ItemStatus): ReactElement => (
                                        <Panel key={ status }>
                                            <Typography color="text.secondary">{ status } · campaign</Typography>
                                            <Typography variant="h3">
                                                { appRequests.filter(
                                                    (entry: ReviewRequestInterface): boolean =>
                                                        requestStatus(entry) === status
                                                ).length }
                                            </Typography>
                                        </Panel>
                                    )
                                ) }
                            </Cards>
                            <Panel>
                                <Row className="mb-4">
                                    <TextField
                                        size="small"
                                        label="Cari campaign"
                                        value={ search }
                                        onChange={ (event: ChangeEvent<HTMLInputElement>): void =>
                                            setSearch(event.target.value)
                                        }
                                    />
                                    <TextField
                                        select
                                        size="small"
                                        label="Status"
                                        value={ filter }
                                        onChange={ (event: ChangeEvent<HTMLInputElement>): void =>
                                            setFilter(event.target.value)
                                        }
                                    >
                                        { [ "All", "Draft", "Pending", "Returned", "Approved" ].map(
                                            (value: string): ReactElement => (
                                                <MenuItem key={ value } value={ value }>
                                                    { value }
                                                </MenuItem>
                                            )
                                        ) }
                                    </TextField>
                                    <Box flexGrow={ 1 } />
                                    { activeActor.role === "DRAFTER_UAR" && (
                                        <Button variant="contained" onClick={ startCreate }>
                                            Buat Campaign UAR
                                        </Button>
                                    ) }
                                </Row>
                                <TableContainer>
                                    <Table aria-label="Daftar campaign UAR">
                                        <TableHead>
                                            <TableRow>
                                                <TableCell>Campaign</TableCell>
                                                <TableCell>Periode</TableCell>
                                                <TableCell>Jatuh Tempo</TableCell>
                                                <TableCell>Item Akses</TableCell>
                                                <TableCell>Status</TableCell>
                                                <TableCell>Aksi</TableCell>
                                            </TableRow>
                                        </TableHead>
                                        <TableBody>
                                            { appRequests
                                                .filter(
                                                    (entry: ReviewRequestInterface): boolean =>
                                                        `${entry.id} ${entry.name}`
                                                            .toLowerCase()
                                                            .includes(search.toLowerCase()) &&
                                                        (filter === "All" || requestStatus(entry) === filter)
                                                )
                                                .map((entry: ReviewRequestInterface): ReactElement => (
                                                    <TableRow key={ entry.id }>
                                                        <TableCell>
                                                            <Typography fontWeight={ 600 }>{ entry.name }</Typography>
                                                            <Typography variant="caption" color="text.secondary">
                                                                { entry.id }
                                                            </Typography>
                                                        </TableCell>
                                                        <TableCell>{ entry.period } { entry.year }</TableCell>
                                                        <TableCell>{ entry.due || "—" }</TableCell>
                                                        <TableCell>{ entry.items.length }</TableCell>
                                                        <TableCell>
                                                            <Chip
                                                                size="small"
                                                                color={ statusColor(requestStatus(entry)) }
                                                                label={ requestStatus(entry) }
                                                            />
                                                        </TableCell>
                                                        <TableCell>
                                                            <Button
                                                                size="small"
                                                                onClick={ (): void => {
                                                                    setRequestId(entry.id);
                                                                    setSelected([]);
                                                                    setPage(0);
                                                                    setUserSearch("");
                                                                    setAccountFilter("All");
                                                                } }
                                                            >
                                                                Lihat detail
                                                            </Button>
                                                        </TableCell>
                                                    </TableRow>
                                                )) }
                                        </TableBody>
                                    </Table>
                                </TableContainer>
                                { !appRequests.length && (
                                    <Typography sx={ { mt: 2 } } color="text.secondary">
                                        Belum ada campaign UAR. Klik &quot;Buat Campaign UAR&quot; untuk memulai review.
                                    </Typography>
                                ) }
                            </Panel>
                        </>
                    ) : (
                        <>
                            <Panel>
                                <Row className="mb-2">
                                    <Box flexGrow={ 1 }>
                                        <Typography variant="h5">{ request.name }</Typography>
                                        <Typography color="text.secondary">
                                            { request.id } · { request.period } { request.year } · NDE:{ " " }
                                            { request.nde || "—" }
                                        </Typography>
                                    </Box>
                                    <Chip
                                        color={ statusColor(requestStatus(request)) }
                                        label={ requestStatus(request) }
                                    />
                                    <Button variant="outlined" onClick={ exportCSV }>
                                        Download CSV (Handover IT Telin)
                                    </Button>
                                </Row>
                                <Typography variant="body2" color="text.secondary" sx={ { mb: 1.5 } }>
                                    Alur: Drafter UAR → BPO 1..{ request.totalBpoSteps } → Approved (Handover manual IT
                                    Telin). Return mundur satu tingkat (BPO N → BPO N-1 → ... → Drafter UAR).
                                </Typography>
                                <Row>
                                    { ([ "Draft", "Pending", "Returned", "Approved" ] as ItemStatus[]).map(
                                        (status: ItemStatus): ReactElement => (
                                            <Chip
                                                key={ status }
                                                label={ `${status}: ${
                                                    request.items.filter(
                                                        (item: AccessItemInterface): boolean => item.status === status
                                                    ).length
                                                } item` }
                                            />
                                        )
                                    ) }
                                </Row>
                            </Panel>

                            <Panel>
                                <Typography variant="h5" gutterBottom>Informasi Campaign</Typography>
                                <Box display="grid" gridTemplateColumns="repeat(auto-fit, minmax(220px, 1fr))" gap={ 2 }>
                                    <TextField fullWidth label="Aplikasi" value={ selectedApp.name } disabled />
                                    <TextField
                                        fullWidth
                                        required
                                        label="Nama Campaign"
                                        value={ request.name }
                                        disabled={ !editableMetadata }
                                        onChange={ (event: ChangeEvent<HTMLInputElement>): void =>
                                            updateCampaign({ ...request, name: event.target.value })
                                        }
                                    />
                                    <TextField
                                        fullWidth
                                        required
                                        label="Tahun"
                                        value={ request.year }
                                        disabled={ !editableMetadata }
                                        onChange={ (event: ChangeEvent<HTMLInputElement>): void =>
                                            updateCampaign({ ...request, year: event.target.value })
                                        }
                                    />
                                    <TextField
                                        fullWidth
                                        required
                                        label="Periode"
                                        value={ request.period }
                                        disabled={ !editableMetadata }
                                        onChange={ (event: ChangeEvent<HTMLInputElement>): void =>
                                            updateCampaign({ ...request, period: event.target.value })
                                        }
                                    />
                                    <TextField
                                        fullWidth
                                        label="Nomor NDE"
                                        placeholder="Contoh: NDE-088/IAM/2026"
                                        value={ request.nde }
                                        disabled={ !editableMetadata }
                                        onChange={ (event: ChangeEvent<HTMLInputElement>): void =>
                                            updateCampaign({ ...request, nde: event.target.value })
                                        }
                                    />
                                </Box>
                                { editableMetadata && (
                                    <Box mt={ 2 }>
                                        <Button
                                            variant="contained"
                                            disabled={ request.items.length > 0 }
                                            onClick={ (): void => {
                                                const items: AccessItemInterface[] = populateItemsFromUAM(selectedApp.id);

                                                updateCampaign({
                                                    ...request,
                                                    history: [
                                                        ...request.history,
                                                        {
                                                            action: "Populate baseline dari UAM",
                                                            actor: activeActor.label,
                                                            actorRole: "DRAFTER_UAR",
                                                            itemIds: items.map((i: AccessItemInterface) => i.id),
                                                            remarks: `Memuat ${items.length} item akses dari UAM.`,
                                                            stepOrder: 0,
                                                            time: new Date().toISOString()
                                                        }
                                                    ],
                                                    items
                                                });
                                                setSelected(items.map((item: AccessItemInterface) => item.id));
                                                setPage(0);
                                            } }
                                        >
                                            Populate Baseline dari UAM
                                        </Button>
                                    </Box>
                                ) }
                            </Panel>

                            <Panel>
                                <Row>
                                    <Typography variant="h5">Item Review Akses Pengguna</Typography>
                                    <Box flexGrow={ 1 } />
                                    <Typography variant="body2">
                                        { selected.length } dipilih · { eligible.length } dapat diproses oleh{ " " }
                                        { activeActor.label }
                                    </Typography>
                                </Row>
                                <Row sx={ { my: 2 } }>
                                    <TextField
                                        size="small"
                                        label="Cari User / Role / Unit"
                                        value={ userSearch }
                                        onChange={ (event: ChangeEvent<HTMLInputElement>): void => {
                                            setUserSearch(event.target.value);
                                            setPage(0);
                                        } }
                                    />
                                    <TextField
                                        select
                                        size="small"
                                        label="Filter Status"
                                        value={ accountFilter }
                                        onChange={ (event: ChangeEvent<HTMLInputElement>): void => {
                                            setAccountFilter(event.target.value);
                                            setPage(0);
                                        } }
                                    >
                                        { [ "All", "Draft", "Pending", "Returned", "Approved" ].map(
                                            (val: string): ReactElement => (
                                                <MenuItem key={ val } value={ val }>{ val }</MenuItem>
                                            )
                                        ) }
                                    </TextField>
                                </Row>
                                <TableContainer>
                                    <Table sx={ { minWidth: 1350 } } aria-label="Item review UAR">
                                        <TableHead>
                                            <TableRow>
                                                <TableCell padding="checkbox">
                                                    <Checkbox
                                                        checked={ eligible.length > 0 && selected.length === eligible.length }
                                                        indeterminate={
                                                            selected.length > 0 && selected.length < eligible.length
                                                        }
                                                        disabled={ !eligible.length }
                                                        onChange={ (
                                                            _event: ChangeEvent<HTMLInputElement>,
                                                            checked: boolean
                                                        ): void =>
                                                            setSelected(
                                                                checked
                                                                    ? eligible.map((i: AccessItemInterface) => i.id)
                                                                    : []
                                                            )
                                                        }
                                                    />
                                                </TableCell>
                                                <TableCell>Pengguna</TableCell>
                                                <TableCell>Position & Role</TableCell>
                                                <TableCell>Status di Aplikasi</TableCell>
                                                <TableCell>Criteria</TableCell>
                                                <TableCell>Recommendation</TableCell>
                                                <TableCell>Justification</TableCell>
                                                <TableCell>Step & Status</TableCell>
                                            </TableRow>
                                        </TableHead>
                                        <TableBody>
                                            { visibleItems.map((item: AccessItemInterface): ReactElement => {
                                                const isEligible: boolean = eligible.some(
                                                    (entry: AccessItemInterface): boolean => entry.id === item.id
                                                );
                                                const canEditItem: boolean =
                                                    activeActor.role === "DRAFTER_UAR" &&
                                                    item.currentBpoStep === 0 &&
                                                    (item.status === "Draft" || item.status === "Returned");

                                                return (
                                                    <TableRow key={ item.id }>
                                                        <TableCell padding="checkbox">
                                                            <Checkbox
                                                                checked={ selected.includes(item.id) }
                                                                disabled={ !isEligible }
                                                                onChange={ (
                                                                    _event: ChangeEvent<HTMLInputElement>,
                                                                    checked: boolean
                                                                ): void =>
                                                                    setSelected(
                                                                        checked
                                                                            ? [ ...selected, item.id ]
                                                                            : selected.filter(
                                                                                (id: string): boolean => id !== item.id
                                                                            )
                                                                    )
                                                                }
                                                            />
                                                        </TableCell>
                                                        <TableCell>
                                                            <Typography fontWeight={ 600 }>{ item.user }</Typography>
                                                            <Typography variant="caption" color="text.secondary">
                                                                NIK { item.nik } · { item.email } · { item.unit }
                                                            </Typography>
                                                        </TableCell>
                                                        <TableCell>
                                                            <Typography>{ item.role }</Typography>
                                                            <Typography variant="caption" color="text.secondary">
                                                                { item.position }
                                                            </Typography>
                                                        </TableCell>
                                                        <TableCell>
                                                            <Chip
                                                                size="small"
                                                                color={ item.appAccessStatus === "ACTIVE" ? "success" : "default" }
                                                                label={ item.appAccessStatus }
                                                            />
                                                        </TableCell>
                                                        <TableCell>{ item.criteria || "—" }</TableCell>
                                                        <TableCell>
                                                            <TextField
                                                                select
                                                                size="small"
                                                                sx={ { minWidth: 220 } }
                                                                value={ item.recommendation }
                                                                disabled={ !canEditItem }
                                                                onChange={ (event: ChangeEvent<HTMLInputElement>): void =>
                                                                    patchItem(item.id, {
                                                                        recommendation: event.target.value as Recommendation
                                                                    })
                                                                }
                                                            >
                                                                { RECOMMENDATION_OPTIONS.map(
                                                                    (option: Recommendation): ReactElement => (
                                                                        <MenuItem key={ option } value={ option }>
                                                                            { option }
                                                                        </MenuItem>
                                                                    )
                                                                ) }
                                                            </TextField>
                                                        </TableCell>
                                                        <TableCell>
                                                            <TextField
                                                                size="small"
                                                                multiline
                                                                value={ item.justification }
                                                                disabled={ !canEditItem }
                                                                onChange={ (event: ChangeEvent<HTMLInputElement>): void =>
                                                                    patchItem(item.id, {
                                                                        justification: event.target.value
                                                                    })
                                                                }
                                                            />
                                                        </TableCell>
                                                        <TableCell>
                                                            <Chip
                                                                size="small"
                                                                color={ statusColor(item.status) }
                                                                label={ `${item.status} (${
                                                                    item.status === "Approved"
                                                                        ? "Final"
                                                                        : item.currentBpoStep === 0
                                                                            ? "Drafter"
                                                                            : `BPO ${item.currentBpoStep}/${request.totalBpoSteps}`
                                                                })` }
                                                            />
                                                            { item.returnedFromStep !== undefined && (
                                                                <Typography variant="caption" color="error" display="block">
                                                                    Return: BPO { item.returnedFromStep } →{ " " }
                                                                    { item.returnedToStep === 0
                                                                        ? "Drafter UAR"
                                                                        : `BPO ${item.returnedToStep}` }
                                                                </Typography>
                                                            ) }
                                                        </TableCell>
                                                    </TableRow>
                                                );
                                            }) }
                                        </TableBody>
                                    </Table>
                                </TableContainer>
                                { !request.items.length && (
                                    <Typography sx={ { py: 2 } } color="text.secondary">
                                        Klik &quot;Populate Baseline dari UAM&quot; untuk memuat daftar akses aplikasi.
                                    </Typography>
                                ) }
                                <Row sx={ { mt: 2 } }>
                                    <Typography variant="body2">
                                        { filteredItems.length } item · Halaman { page + 1 } /{ " " }
                                        { Math.max(1, Math.ceil(filteredItems.length / 5)) }
                                    </Typography>
                                    <Box flexGrow={ 1 } />
                                    <Button disabled={ page === 0 } onClick={ (): void => setPage(page - 1) }>
                                        Sebelumnya
                                    </Button>
                                    <Button
                                        disabled={ (page + 1) * 5 >= filteredItems.length }
                                        onClick={ (): void => setPage(page + 1) }
                                    >
                                        Berikutnya
                                    </Button>
                                </Row>
                            </Panel>

                            <Panel>
                                <Row>
                                    <Typography variant="body2">{ selected.length } item dipilih</Typography>
                                    <Box flexGrow={ 1 } />
                                    { activeActor.role === "DRAFTER_UAR" ? (
                                        <Button
                                            variant="contained"
                                            disabled={ !selected.length }
                                            onClick={ (): void => {
                                                setRemarks("");
                                                setActionModal("SUBMIT");
                                            } }
                                        >
                                            Submit ke BPO 1
                                        </Button>
                                    ) : (
                                        <>
                                            <Button
                                                variant="outlined"
                                                disabled={ !selected.length }
                                                onClick={ (): void => {
                                                    setRemarks("");
                                                    setActionModal("RETURN");
                                                } }
                                            >
                                                Return ke{ " " }
                                                { activeActor.step === 1
                                                    ? "Drafter UAR"
                                                    : `BPO ${activeActor.step - 1}` }
                                            </Button>
                                            <Button
                                                variant="contained"
                                                disabled={ !selected.length }
                                                onClick={ (): void => {
                                                    setRemarks("");
                                                    setActionModal("APPROVE");
                                                } }
                                            >
                                                { activeActor.step >= request.totalBpoSteps
                                                    ? "Final Approve"
                                                    : `Approve → BPO ${activeActor.step + 1}` }
                                            </Button>
                                        </>
                                    ) }
                                </Row>
                            </Panel>

                            <Panel>
                                <Typography variant="h5" gutterBottom>Riwayat Tindakan UAR</Typography>
                                { !request.history.length ? (
                                    <Typography color="text.secondary">Belum ada tindakan.</Typography>
                                ) : (
                                    request.history.map((entry: HistoryInterface, idx: number): ReactElement => (
                                        <Box key={ `${entry.time}-${idx}` } sx={ { borderBottom: "1px solid", borderColor: "divider", py: 1.5 } }>
                                            <Typography fontWeight={ 600 }>
                                                { entry.action } · { entry.actor } ·{ " " }
                                                { new Date(entry.time).toLocaleString("id-ID", {
                                                    timeZone: "Asia/Jakarta"
                                                }) }{ " " }
                                                WIB
                                            </Typography>
                                            <Typography variant="body2" color="text.secondary">
                                                { entry.remarks || "Tanpa catatan" } · Item: { entry.itemIds.join(", ") }
                                            </Typography>
                                        </Box>
                                    ))
                                ) }
                            </Panel>
                        </>
                    ) }
                </>
            ) }

            <Dialog open={ Boolean(actionModal) } onClose={ (): void => setActionModal("") } fullWidth maxWidth="sm">
                <DialogTitle>
                    Konfirmasi { actionModal } ({ selected.length } item)
                </DialogTitle>
                <DialogContent>
                    <Typography paragraph>
                        { actionModal === "RETURN"
                            ? `Item terpilih akan mundur satu tingkat ke ${
                                activeActor.step === 1 ? "Drafter UAR" : `BPO ${activeActor.step - 1}`
                            }.`
                            : actionModal === "APPROVE"
                                ? activeActor.step >= (request?.totalBpoSteps ?? 1)
                                    ? "Final Approve menyelesaikan sertifikasi item untuk handover manual ke IT Telin."
                                    : `Item terpilih akan diteruskan ke BPO ${activeActor.step + 1}.`
                                : "Item terpilih akan dikirim ke BPO 1." }
                    </Typography>
                    <TextField
                        fullWidth
                        multiline
                        margin="normal"
                        required={ actionModal === "RETURN" }
                        label={ actionModal === "RETURN" ? "Alasan Return (wajib)" : "Catatan (opsional)" }
                        value={ remarks }
                        onChange={ (event: ChangeEvent<HTMLInputElement>): void => setRemarks(event.target.value) }
                    />
                </DialogContent>
                <DialogActions>
                    <Button onClick={ (): void => setActionModal("") }>Batal</Button>
                    <Button
                        variant="contained"
                        disabled={ actionModal === "RETURN" && !remarks.trim() }
                        onClick={ confirmAction }
                    >
                        Konfirmasi { actionModal }
                    </Button>
                </DialogActions>
            </Dialog>
        </Content>
    );
};

export default UARPage;
