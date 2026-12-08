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
import TableHead from "@oxygen-ui/react/TableHead";
import TableRow from "@oxygen-ui/react/TableRow";
import TextField from "@oxygen-ui/react/TextField";
import Typography from "@oxygen-ui/react/Typography";
import { useApplicationList } from "@wso2is/admin.applications.v1/api/application";
import { useGetApplication } from "@wso2is/admin.applications.v1/api/use-get-application";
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
import useGetRolesList from "@wso2is/admin.roles.v2/api/use-get-roles-list";
import { RoleAudienceTypes } from "@wso2is/admin.roles.v2/constants/role-constants";
import { BasicRoleInterface } from "@wso2is/admin.roles.v2/models/roles";
import { IdentifiableComponentInterface, RolesInterface } from "@wso2is/core/models";
import { Hint } from "@wso2is/react-components";
import React, { ChangeEvent, FunctionComponent, ReactElement, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import {
    DEFAULT_ROWS_PER_PAGE,
    Role,
    clampPage,
    computeSlaDueDate
} from "../uam/model";
import { CompactTableContainer } from "../uam/styles";
import TablePaginationBar from "../uam/table-pagination-bar";
import {
    AccessItemInterface,
    GeneralVariableLoVInterface,
    HistoryInterface,
    ItemStatus,
    ReviewRequestInterface,
    UARItemRevisionDiffInterface,
    UARStoreInterface,
    appendUARRevisionLog,
    applyUARAction,
    canEditUARItem,
    canEditUARRequest,
    diffUARItems,
    getFollowUpActionSpec,
    getUarFollowUpActionLoV,
    populateItemsFromUAM,
    readUARStore,
    requestStatus,
    resolveFollowUpActionCode,
    uarCampaignCsv,
    validateUARItemForSubmit,
    writeUARStore
} from "./model";
import { Cards, Content, Panel, Row } from "./styles";

interface ConfiguredUARAppInterface {
    id: string;
    name: string;
    pic: PICAssignment;
}

interface ActorOptionInterface {
    key: string;
    label: string;
    role: "DRAFTER_UAR" | "BPO";
    step: number;
}

const statusColor = (status: ItemStatus): "default" | "warning" | "error" | "success" =>
    status === "Approved"
        ? "success"
        : status === "Returned"
            ? "error"
            : status === "Pending"
                ? "warning"
                : "default";

const UARPage: FunctionComponent<IdentifiableComponentInterface> = (): ReactElement => {
    const tenantDomain: string = useSelector((state: AppState) => state.auth.tenantDomain);
    const consoleBasePath: string = window.location.pathname.replace(/\/(uam|uar|executive-summary)(\/.*)?$/, "");

    const [ store, setStore ] = useState<UARStoreInterface>(readUARStore);
    const [ appId, setAppId ] = useState<string>("");
    const [ actorKey, setActorKey ] = useState<string>("DRAFTER:0");
    const [ requestId, setRequestId ] = useState<string>("");
    const [ search, setSearch ] = useState<string>("");
    const [ userSearch, setUserSearch ] = useState<string>("");
    const [ accountFilter, setAccountFilter ] = useState<string>("All");
    const [ campaignPage, setCampaignPage ] = useState<number>(0);
    const [ campaignRowsPerPage, setCampaignRowsPerPage ] = useState<number>(DEFAULT_ROWS_PER_PAGE);
    const [ page, setPage ] = useState<number>(0);
    const [ itemRowsPerPage, setItemRowsPerPage ] = useState<number>(DEFAULT_ROWS_PER_PAGE);
    const [ selected, setSelected ] = useState<string[]>([]);
    const [ bulkFollowUpCode, setBulkFollowUpCode ] = useState<string>("");
    const [ turnBaseline, setTurnBaseline ] = useState<{ items: AccessItemInterface[]; key: string }>({
        items: [],
        key: ""
    });
    const [ actionModal, setActionModal ] = useState<"" | "SUBMIT" | "APPROVE" | "RETURN">("");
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

    const { data: appDetail, isLoading: isAppDetailLoading } = useGetApplication(appId, Boolean(appId));
    const allowedAudience: RoleAudienceTypes =
        appDetail?.associatedRoles?.allowedAudience ?? RoleAudienceTypes.APPLICATION;
    const shouldFetchAppRoles: boolean =
        Boolean(appId) && !isAppDetailLoading && allowedAudience === RoleAudienceTypes.APPLICATION;
    const { data: appRolesData } = useGetRolesList(
        100,
        1,
        appId ? `audience.value eq ${appId}` : undefined,
        "users,groups,permissions,associatedApplications",
        shouldFetchAppRoles
    );

    const liveRoles: Role[] = useMemo((): Role[] => {
        if (!appId) {
            return [];
        }
        const associated: Role[] = (appDetail?.associatedRoles?.roles ?? [])
            .filter((role: BasicRoleInterface): boolean => Boolean(role.id))
            .map((role: BasicRoleInterface): Role => ({ id: role.id, name: role.name || role.id }));

        if (allowedAudience === RoleAudienceTypes.ORGANIZATION) {
            return associated;
        }
        const scimRoles: Role[] = (appRolesData?.Resources ?? [])
            .filter((role: RolesInterface): boolean => Boolean(role.id) && Boolean(role.displayName))
            .map((role: RolesInterface): Role => ({ id: role.id, name: role.displayName }));

        return scimRoles.length > 0 ? scimRoles : associated;
    }, [ allowedAudience, appDetail, appId, appRolesData ]);

    const followUpOptions: GeneralVariableLoVInterface[] = useMemo(
        (): GeneralVariableLoVInterface[] => getUarFollowUpActionLoV(),
        []
    );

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
                    result.push({ id: item.id, name: item.name, pic });
                }
            } catch {
                // Skip invalid entry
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

    const activePeriodSla: string = activePeriod
        ? computeSlaDueDate(activePeriod.year, activePeriod.period)
        : computeSlaDueDate(
            String(new Date().getFullYear()),
            String(new Date().getMonth() + 1).padStart(2, "0")
        );

    const hasActivePeriodCampaign: boolean = Boolean(
        activePeriod &&
        appRequests.some(
            (entry: ReviewRequestInterface): boolean =>
                matchesActivePeriod(entry.year, entry.period, activePeriod)
        )
    );

    const currentTurnKey: string = request ? `${request.id}:${activeActor.key}` : "";
    const effectiveBaselineItems: AccessItemInterface[] =
        turnBaseline.key === currentTurnKey ? turnBaseline.items : (request?.items ?? []);

    const canEditCampaign: boolean = canEditUARRequest(request, activeActor);

    const eligible: AccessItemInterface[] = request?.items.filter((item: AccessItemInterface): boolean =>
        canEditUARItem(item, activeActor)
    ) ?? [];

    const pendingRevisionDiff: UARItemRevisionDiffInterface | null = useMemo(
        (): UARItemRevisionDiffInterface | null =>
            request ? diffUARItems(effectiveBaselineItems, request.items, activeActor) : null,
        [ activeActor, effectiveBaselineItems, request ]
    );

    const editableMetadata: boolean = Boolean(
        activeActor.role === "DRAFTER_UAR" &&
        request &&
        request.items.every((item: AccessItemInterface): boolean => item.currentBpoStep === 0)
    );

    const roleCountByUser: Record<string, number> = useMemo((): Record<string, number> => {
        const counts: Record<string, number> = {};

        for (const item of request?.items ?? []) {
            counts[item.targetUserId] = (counts[item.targetUserId] ?? 0) + 1;
        }

        return counts;
    }, [ request?.items ]);

    const filteredCampaigns: ReviewRequestInterface[] = useMemo(
        (): ReviewRequestInterface[] =>
            appRequests.filter((entry: ReviewRequestInterface): boolean =>
                `${entry.id} ${entry.name} ${entry.nde}`.toLowerCase().includes(search.toLowerCase())
            ),
        [ appRequests, search ]
    );

    const safeCampaignPage: number = clampPage(campaignPage, filteredCampaigns.length, campaignRowsPerPage);
    const paginatedCampaigns: ReviewRequestInterface[] = useMemo(
        (): ReviewRequestInterface[] =>
            filteredCampaigns.slice(
                safeCampaignPage * campaignRowsPerPage,
                (safeCampaignPage + 1) * campaignRowsPerPage
            ),
        [ campaignRowsPerPage, filteredCampaigns, safeCampaignPage ]
    );

    const filteredItems: AccessItemInterface[] = request?.items.filter((item: AccessItemInterface): boolean =>
        `${item.user} ${item.email} ${item.role} ${item.unit} ${item.nik}`
            .toLowerCase()
            .includes(userSearch.toLowerCase()) &&
        (accountFilter === "All" || item.status === accountFilter)
    ) ?? [];

    const safeItemPage: number = clampPage(page, filteredItems.length, itemRowsPerPage);
    const visibleItems: AccessItemInterface[] = filteredItems.slice(
        safeItemPage * itemRowsPerPage,
        (safeItemPage + 1) * itemRowsPerPage
    );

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
        const period: string = activePeriod?.period ?? String(new Date().getMonth() + 1).padStart(2, "0");
        const slaDueDate: string = computeSlaDueDate(year, period);
        const id: string = `UAR-${year}-${period}-${String(store.campaigns.length + 1).padStart(3, "0")}`;
        const created: ReviewRequestInterface = {
            application: selectedApp.id,
            applicationName: selectedApp.name,
            createdAt: now,
            due: slaDueDate,
            history: [],
            id,
            items: [],
            name: `Review akses ${selectedApp.name} — ${period} ${year}`,
            nde: "",
            period,
            returnCount: 0,
            slaDueDate,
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
        setMessage(`Campaign ${id} dibuat. Klik "Populate Baseline dari UAM" untuk memuat daftar akses.`);
    };

    const captureTurnBaseline = (): void => {
        if (!request || turnBaseline.key === currentTurnKey) {
            return;
        }
        setTurnBaseline({
            items: request.items.map((item: AccessItemInterface): AccessItemInterface => ({ ...item })),
            key: currentTurnKey
        });
    };

    const patchItem = (id: string, patch: Partial<AccessItemInterface>): void => {
        if (!request) {
            return;
        }
        const target: AccessItemInterface | undefined = request.items.find(
            (item: AccessItemInterface): boolean => item.id === id
        );

        if (!canEditUARItem(target, activeActor)) {
            return;
        }
        captureTurnBaseline();
        updateCampaign({
            ...request,
            items: request.items.map((item: AccessItemInterface): AccessItemInterface =>
                item.id === id ? { ...item, ...patch } : item
            )
        });
    };

    const applyBulkFollowUp = (): void => {
        if (!request || !canEditCampaign || !selected.length || !bulkFollowUpCode) {
            return;
        }
        const nextSpec: GeneralVariableLoVInterface | undefined = getFollowUpActionSpec(bulkFollowUpCode);

        if (!nextSpec) {
            return;
        }
        const selectedSet: Set<string> = new Set(selected);
        let updatedCount: number = 0;

        captureTurnBaseline();
        const nextItems: AccessItemInterface[] = request.items.map(
            (item: AccessItemInterface): AccessItemInterface => {
                if (!selectedSet.has(item.id) || !canEditUARItem(item, activeActor)) {
                    return item;
                }
                updatedCount += 1;

                return {
                    ...item,
                    actionType: nextSpec.extraConfig.directAppUserRemoval ? "DEACTIVATE_APP_USER" : "CERTIFY",
                    followUpActionCode: nextSpec.variableCode,
                    recommendation: nextSpec.variableLabel
                };
            }
        );

        if (updatedCount === 0) {
            return;
        }
        updateCampaign({ ...request, items: nextItems });
        setBulkFollowUpCode("");
        setMessage(`${updatedCount} item diperbarui ke "${nextSpec.variableLabel}".`);
    };

    const saveRevisions = (): void => {
        if (!request || !canEditCampaign || !pendingRevisionDiff) {
            return;
        }
        const withRevision: ReviewRequestInterface = appendUARRevisionLog(request, effectiveBaselineItems, {
            actorName: activeActor.label,
            actorRole: activeActor.role,
            actorStep: activeActor.step
        });

        updateCampaign(withRevision);
        setTurnBaseline({ items: [], key: "" });
        setMessage("Revisi item UAR disimpan dan dicatat pada riwayat.");
    };

    const confirmAction = (): void => {
        if (!request || !actionModal || !selected.length) {
            return;
        }
        if (actionModal === "SUBMIT" && (!request.name.trim() || !request.period.trim() || !request.year.trim())) {
            setMessage("Lengkapi nama campaign, tahun, dan periode sebelum Submit.");

            return;
        }
        if (actionModal === "SUBMIT" || actionModal === "APPROVE") {
            for (const item of request.items) {
                if (!selected.includes(item.id)) {
                    continue;
                }
                const err: string | null = validateUARItemForSubmit(item, request.nde);

                if (err) {
                    setMessage(err);
                    setActionModal("");

                    return;
                }
            }
        }
        if (actionModal === "RETURN" && !remarks.trim()) {
            setMessage("Catatan alasan wajib diisi saat Return.");

            return;
        }

        const withRevision: ReviewRequestInterface = appendUARRevisionLog(request, effectiveBaselineItems, {
            actorName: activeActor.label,
            actorRole: activeActor.role,
            actorStep: activeActor.step
        });

        const updated: ReviewRequestInterface = applyUARAction(withRevision, {
            action: actionModal,
            actorName: activeActor.label,
            actorRole: activeActor.role,
            actorStep: activeActor.step,
            itemIds: selected,
            remarks
        });

        updateCampaign(updated);
        setTurnBaseline({ items: [], key: "" });
        setBulkFollowUpCode("");
        setSelected([]);
        setRemarks("");
        setActionModal("");
        setMessage(
            actionModal === "RETURN"
                ? `${selected.length} item dikembalikan ke ${
                    activeActor.step === 1 ? "Drafter UAR" : `BPO ${activeActor.step - 1}`
                }.`
                : actionModal === "APPROVE"
                    ? `${selected.length} item disetujui oleh ${activeActor.label}.`
                    : `${selected.length} item diajukan ke BPO 1.`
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
                    <Box sx={ { mt: 0.75 } }>
                        <Hint compact>
                            Tinjau kesesuaian hak akses pengguna secara berkala dan kelola persetujuan Business Process
                            Owner (BPO).
                        </Hint>
                    </Box>
                </Box>
                { selectedApp && (
                    <TextField
                        select
                        size="small"
                        label="Peran aktif"
                        value={ activeActor.key }
                        onChange={ (event: ChangeEvent<HTMLInputElement>): void => {
                            setActorKey(event.target.value);
                            setSelected([]);
                            setBulkFollowUpCode("");
                            setTurnBaseline({ items: [], key: "" });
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
                        Daftar Aplikasi ({ configuredApps.length })
                    </Typography>
                    { isApplicationListLoading ? (
                        <Typography>Memuat daftar aplikasi...</Typography>
                    ) : configuredApps.length === 0 ? (
                        <Alert severity="info">
                            Belum ada aplikasi yang dikonfigurasi untuk UAR. Lengkapi penanggung jawab dan periode pada
                            menu <strong>Applications → Detail Aplikasi → Tab UAM UAR</strong>.
                        </Alert>
                    ) : (
                        <Cards>
                            { configuredApps.map((entry: ConfiguredUARAppInterface): ReactElement => (
                                <Panel key={ entry.id }>
                                    <Typography variant="h5" gutterBottom>{ entry.name }</Typography>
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
                                            setCampaignPage(0);
                                            setPage(0);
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
                                Tipe Periode UAR: { formatPeriodType(selectedApp.pic.uarPeriodType) } · SLA Pelaporan:{ " " }
                                { activePeriodSla }
                            </Typography>
                        </Box>
                        <Chip label={ `${selectedApp.pic.bpoSteps.length} Tahap BPO` } />
                    </Row>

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
                            <strong>{ activePeriod.label }</strong> (SLA pelaporan: <strong>{ activePeriodSla }</strong>
                            ).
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
                                <Row className="mb-3">
                                    <TextField
                                        size="small"
                                        label="Cari campaign / NDE"
                                        value={ search }
                                        onChange={ (event: ChangeEvent<HTMLInputElement>): void => {
                                            setSearch(event.target.value);
                                            setCampaignPage(0);
                                        } }
                                    />
                                    <Box flexGrow={ 1 } />
                                    { activeActor.role === "DRAFTER_UAR" && (
                                        <Button variant="contained" onClick={ startCreate }>
                                            Buat Campaign UAR
                                        </Button>
                                    ) }
                                </Row>
                                <CompactTableContainer>
                                    <Table aria-label="Daftar campaign UAR">
                                        <TableHead>
                                            <TableRow>
                                                <TableCell>Campaign</TableCell>
                                                <TableCell>Periode</TableCell>
                                                <TableCell>SLA Pelaporan</TableCell>
                                                <TableCell>NDE</TableCell>
                                                <TableCell>Item (User × Role)</TableCell>
                                                <TableCell>Status UAR</TableCell>
                                                <TableCell>Aksi</TableCell>
                                            </TableRow>
                                        </TableHead>
                                        <TableBody>
                                            { paginatedCampaigns.length === 0 && appRequests.length > 0 ? (
                                                <TableRow>
                                                    <TableCell colSpan={ 7 } align="center" sx={ { py: 3 } }>
                                                        <Typography variant="body2" color="text.secondary">
                                                            Tidak ada campaign yang cocok dengan pencarian &quot;
                                                            { search.trim() }&quot;.
                                                        </Typography>
                                                    </TableCell>
                                                </TableRow>
                                            ) : (
                                                paginatedCampaigns.map(
                                                    (entry: ReviewRequestInterface): ReactElement => (
                                                        <TableRow key={ entry.id }>
                                                            <TableCell>
                                                                <Typography fontWeight={ 600 }>
                                                                    { entry.id }
                                                                </Typography>
                                                                <Typography variant="caption" color="text.secondary">
                                                                    { entry.name }
                                                                </Typography>
                                                            </TableCell>
                                                            <TableCell>{ entry.period } { entry.year }</TableCell>
                                                            <TableCell>{ entry.slaDueDate }</TableCell>
                                                            <TableCell>{ entry.nde || "—" }</TableCell>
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
                                                                        setBulkFollowUpCode("");
                                                                        setTurnBaseline({ items: [], key: "" });
                                                                        setPage(0);
                                                                        setUserSearch("");
                                                                        setAccountFilter("All");
                                                                    } }
                                                                >
                                                                    Lihat detail
                                                                </Button>
                                                            </TableCell>
                                                        </TableRow>
                                                    )
                                                )
                                            ) }
                                        </TableBody>
                                    </Table>
                                </CompactTableContainer>
                                { !appRequests.length ? (
                                    <Typography sx={ { mt: 2 } } color="text.secondary">
                                        Belum ada campaign UAR. Klik &quot;Buat Campaign UAR&quot; untuk memulai review.
                                    </Typography>
                                ) : (
                                    <TablePaginationBar
                                        count={ filteredCampaigns.length }
                                        page={ safeCampaignPage }
                                        rowsPerPage={ campaignRowsPerPage }
                                        data-componentid="uar-campaigns-pagination"
                                        onPageChange={ setCampaignPage }
                                        onRowsPerPageChange={ (nextRows: number): void => {
                                            setCampaignRowsPerPage(nextRows);
                                            setCampaignPage(0);
                                        } }
                                    />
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
                                            { request.id } · { request.period } { request.year } · SLA:{ " " }
                                            { request.slaDueDate } · NDE: { request.nde || "—" }
                                        </Typography>
                                    </Box>
                                    <Chip
                                        color={ statusColor(requestStatus(request)) }
                                        label={ requestStatus(request) }
                                    />
                                    <Button variant="outlined" onClick={ exportCSV }>
                                        Download CSV
                                    </Button>
                                </Row>
                                <Box sx={ { mb: 1.5 } }>
                                    <Hint compact>
                                        Setiap baris mewakili satu pasangan User × Role. Pengajuan ditinjau berjenjang
                                        oleh BPO 1 hingga BPO { request.totalBpoSteps } dan berakhir pada status
                                        Approved sebagai dasar eksekusi manual tim IT Telin.
                                    </Hint>
                                </Box>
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
                                <Typography variant="h5" gutterBottom>Informasi Campaign UAR</Typography>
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
                                        onChange={ (event: ChangeEvent<HTMLInputElement>): void => {
                                            const nextYear: string = event.target.value;
                                            const nextSla: string = computeSlaDueDate(nextYear, request.period);

                                            updateCampaign({
                                                ...request,
                                                due: nextSla,
                                                slaDueDate: nextSla,
                                                year: nextYear
                                            });
                                        } }
                                    />
                                    <TextField
                                        fullWidth
                                        required
                                        label="Periode"
                                        value={ request.period }
                                        disabled={ !editableMetadata }
                                        onChange={ (event: ChangeEvent<HTMLInputElement>): void => {
                                            const nextPeriod: string = event.target.value;
                                            const nextSla: string = computeSlaDueDate(request.year, nextPeriod);

                                            updateCampaign({
                                                ...request,
                                                due: nextSla,
                                                period: nextPeriod,
                                                slaDueDate: nextSla
                                            });
                                        } }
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
                                                const items: AccessItemInterface[] = populateItemsFromUAM(
                                                    selectedApp.id,
                                                    liveRoles
                                                );

                                                updateCampaign({
                                                    ...request,
                                                    history: [
                                                        ...request.history,
                                                        {
                                                            action: "Populate baseline dari UAM",
                                                            actor: activeActor.label,
                                                            actorRole: "DRAFTER_UAR",
                                                            itemIds: items.map((i: AccessItemInterface) => i.id),
                                                            remarks: `Memuat ${items.length} baris User × Role dari UAM.`,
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
                                    <Box flexGrow={ 1 }>
                                        <Typography variant="h5">
                                            Item Review Akses Pengguna (1 Baris per User × Role)
                                        </Typography>
                                        <Box sx={ { mt: 0.5 } }>
                                            <Hint compact>
                                                Jika satu pengguna memiliki beberapa role, setiap role tampil sebagai
                                                baris terpisah agar tindak lanjut dapat dipilih secara spesifik per role.
                                            </Hint>
                                        </Box>
                                    </Box>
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
                                <CompactTableContainer>
                                    <Table sx={ { minWidth: 1440 } } aria-label="Item review UAR">
                                        <TableHead>
                                            <TableRow>
                                                <TableCell padding="checkbox">
                                                    <Checkbox
                                                        checked={
                                                            eligible.length > 0 && selected.length === eligible.length
                                                        }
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
                                                <TableCell>Role & Position</TableCell>
                                                <TableCell>Kategori & Status</TableCell>
                                                <TableCell>Tindak Lanjut UAR</TableCell>
                                                <TableCell>Dokumen Pendukung / Role Tujuan</TableCell>
                                                <TableCell>Justifikasi</TableCell>
                                                <TableCell>Step & Status</TableCell>
                                            </TableRow>
                                        </TableHead>
                                        <TableBody>
                                            { visibleItems.map((item: AccessItemInterface): ReactElement => {
                                                const isEligible: boolean = eligible.some(
                                                    (entry: AccessItemInterface): boolean => entry.id === item.id
                                                );
                                                const canEditItem: boolean = canEditUARItem(item, activeActor);
                                                const code: string = resolveFollowUpActionCode(
                                                    item.followUpActionCode,
                                                    item.recommendation
                                                );
                                                const spec: GeneralVariableLoVInterface | undefined =
                                                    getFollowUpActionSpec(code);
                                                const needsBa: boolean = Boolean(
                                                    spec?.extraConfig.requiresBa
                                                    || (
                                                        spec?.extraConfig.requiresBaForUserReview
                                                        && item.userCategory === "USER_REVIEW"
                                                    )
                                                );
                                                const userRoleCount: number = roleCountByUser[item.targetUserId] ?? 1;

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
                                                            <Box
                                                                sx={ {
                                                                    alignItems: "center",
                                                                    display: "flex",
                                                                    flexWrap: "wrap",
                                                                    gap: 0.75
                                                                } }
                                                            >
                                                                <Typography fontWeight={ 600 }>
                                                                    { item.user }
                                                                </Typography>
                                                                { userRoleCount > 1 && (
                                                                    <Chip
                                                                        size="small"
                                                                        variant="outlined"
                                                                        label={ `${userRoleCount} role` }
                                                                    />
                                                                ) }
                                                            </Box>
                                                            <Typography variant="caption" color="text.secondary">
                                                                NIK { item.nik } · { item.email } · { item.unit }
                                                            </Typography>
                                                        </TableCell>
                                                        <TableCell>
                                                            <Typography fontWeight={ 600 }>{ item.role }</Typography>
                                                            <Typography variant="caption" color="text.secondary">
                                                                { item.position }
                                                            </Typography>
                                                        </TableCell>
                                                        <TableCell>
                                                            <Box sx={ { display: "flex", flexDirection: "column", gap: 0.5 } }>
                                                                <Chip
                                                                    size="small"
                                                                    color={
                                                                        item.userCategory === "USER_REVIEW"
                                                                            ? "warning"
                                                                            : "success"
                                                                    }
                                                                    label={
                                                                        item.userCategory === "USER_REVIEW"
                                                                            ? "User Review"
                                                                            : "User Active"
                                                                    }
                                                                />
                                                                <Chip
                                                                    size="small"
                                                                    variant="outlined"
                                                                    color={
                                                                        item.appAccessStatus === "ACTIVE"
                                                                            ? "success"
                                                                            : "default"
                                                                    }
                                                                    label={ `App: ${item.appAccessStatus}` }
                                                                />
                                                            </Box>
                                                        </TableCell>
                                                        <TableCell>
                                                            <TextField
                                                                select
                                                                size="small"
                                                                sx={ { minWidth: 310 } }
                                                                value={ code }
                                                                disabled={ !canEditItem }
                                                                onChange={ (event: ChangeEvent<HTMLInputElement>): void => {
                                                                    const val: string = event.target.value;
                                                                    const nextSpec: GeneralVariableLoVInterface | undefined =
                                                                        getFollowUpActionSpec(val);

                                                                    if (!nextSpec) {
                                                                        return;
                                                                    }
                                                                    patchItem(item.id, {
                                                                        actionType: nextSpec.extraConfig.directAppUserRemoval
                                                                            ? "DEACTIVATE_APP_USER"
                                                                            : "CERTIFY",
                                                                        followUpActionCode: nextSpec.variableCode,
                                                                        recommendation: nextSpec.variableLabel
                                                                    });
                                                                } }
                                                            >
                                                                { followUpOptions.map(
                                                                    (opt: GeneralVariableLoVInterface): ReactElement => (
                                                                        <MenuItem
                                                                            key={ opt.variableCode }
                                                                            value={ opt.variableCode }
                                                                        >
                                                                            { opt.variableLabel }
                                                                        </MenuItem>
                                                                    )
                                                                ) }
                                                            </TextField>
                                                        </TableCell>
                                                        <TableCell>
                                                            <Box
                                                                sx={ {
                                                                    display: "flex",
                                                                    flexDirection: "column",
                                                                    gap: 1,
                                                                    minWidth: 220
                                                                } }
                                                            >
                                                                { spec?.extraConfig.requiresTargetRole && (
                                                                    <TextField
                                                                        size="small"
                                                                        label="Role Tujuan"
                                                                        value={ item.targetRoleName || "" }
                                                                        disabled={ !canEditItem }
                                                                        onChange={ (
                                                                            event: ChangeEvent<HTMLInputElement>
                                                                        ): void =>
                                                                            patchItem(item.id, {
                                                                                targetRoleName: event.target.value
                                                                            })
                                                                        }
                                                                    />
                                                                ) }
                                                                { needsBa && (
                                                                    <TextField
                                                                        size="small"
                                                                        label={
                                                                            spec?.extraConfig.requiresNde
                                                                                ? "Ref NDE & BA Exception"
                                                                                : "Ref Berita Acara (BA)"
                                                                        }
                                                                        value={ item.supportingDocRef || "" }
                                                                        disabled={ !canEditItem }
                                                                        onChange={ (
                                                                            event: ChangeEvent<HTMLInputElement>
                                                                        ): void =>
                                                                            patchItem(item.id, {
                                                                                supportingDocRef: event.target.value
                                                                            })
                                                                        }
                                                                    />
                                                                ) }
                                                                { needsBa && spec?.extraConfig.maxBaOneYear && (
                                                                    <TextField
                                                                        size="small"
                                                                        type="date"
                                                                        label="Berlaku s.d. (Maks. 1 Thn)"
                                                                        InputLabelProps={ { shrink: true } }
                                                                        value={ item.supportingDocValidUntil || "" }
                                                                        disabled={ !canEditItem }
                                                                        onChange={ (
                                                                            event: ChangeEvent<HTMLInputElement>
                                                                        ): void =>
                                                                            patchItem(item.id, {
                                                                                supportingDocValidUntil:
                                                                                    event.target.value
                                                                            })
                                                                        }
                                                                    />
                                                                ) }
                                                                { spec?.extraConfig.directAppUserRemoval && (
                                                                    <Chip
                                                                        size="small"
                                                                        variant="outlined"
                                                                        color="warning"
                                                                        label="Position & Role tetap utuh"
                                                                    />
                                                                ) }
                                                                { !spec?.extraConfig.requiresTargetRole
                                                                    && !needsBa
                                                                    && !spec?.extraConfig.directAppUserRemoval && (
                                                                    <Typography variant="caption" color="text.secondary">
                                                                        —
                                                                    </Typography>
                                                                ) }
                                                            </Box>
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
                                </CompactTableContainer>
                                { !request.items.length && (
                                    <Typography sx={ { py: 2 } } color="text.secondary">
                                        Klik &quot;Populate Baseline dari UAM&quot; untuk memuat daftar akses aplikasi.
                                    </Typography>
                                ) }
                                <TablePaginationBar
                                    count={ filteredItems.length }
                                    page={ safeItemPage }
                                    rowsPerPage={ itemRowsPerPage }
                                    data-componentid="uar-items-pagination"
                                    onPageChange={ setPage }
                                    onRowsPerPageChange={ (nextRows: number): void => {
                                        setItemRowsPerPage(nextRows);
                                        setPage(0);
                                    } }
                                />
                            </Panel>

                            <Panel>
                                <Row>
                                    <Typography variant="body2">{ selected.length } item dipilih</Typography>
                                    <TextField
                                        select
                                        size="small"
                                        label="Tindak Lanjut (Bulk)"
                                        sx={ { minWidth: 280 } }
                                        value={ bulkFollowUpCode }
                                        disabled={ !canEditCampaign || !selected.length }
                                        onChange={ (event: ChangeEvent<HTMLInputElement>): void =>
                                            setBulkFollowUpCode(event.target.value)
                                        }
                                    >
                                        { followUpOptions.map(
                                            (opt: GeneralVariableLoVInterface): ReactElement => (
                                                <MenuItem key={ opt.variableCode } value={ opt.variableCode }>
                                                    { opt.variableLabel }
                                                </MenuItem>
                                            )
                                        ) }
                                    </TextField>
                                    <Button
                                        variant="outlined"
                                        disabled={ !canEditCampaign || !selected.length || !bulkFollowUpCode }
                                        onClick={ applyBulkFollowUp }
                                    >
                                        Terapkan
                                    </Button>
                                    <Button
                                        variant="outlined"
                                        disabled={ !canEditCampaign || !pendingRevisionDiff }
                                        onClick={ saveRevisions }
                                    >
                                        Simpan Revisi
                                    </Button>
                                    <Box flexGrow={ 1 } />
                                    { activeActor.role === "DRAFTER_UAR" ? (
                                        <Button
                                            variant="contained"
                                            disabled={ !canEditCampaign || !selected.length }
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
                                                disabled={ !canEditCampaign || !selected.length }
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
                                                disabled={ !canEditCampaign || !selected.length }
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
                                        <Box
                                            key={ `${entry.time}-${idx}` }
                                            sx={ { borderBottom: "1px solid", borderColor: "divider", py: 1.5 } }
                                        >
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
                                    ? "Final Approve menyelesaikan sertifikasi item sebagai dasar eksekusi manual tim IT Telin."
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
