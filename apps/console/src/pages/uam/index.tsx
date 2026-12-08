import Alert from "@oxygen-ui/react/Alert";
import Box from "@oxygen-ui/react/Box";
import Button from "@oxygen-ui/react/Button";
import Checkbox from "@oxygen-ui/react/Checkbox";
import Chip from "@oxygen-ui/react/Chip";
import MenuItem from "@oxygen-ui/react/MenuItem";
import Table from "@oxygen-ui/react/Table";
import TableBody from "@oxygen-ui/react/TableBody";
import TableCell from "@oxygen-ui/react/TableCell";
import TableHead from "@oxygen-ui/react/TableHead";
import TableRow from "@oxygen-ui/react/TableRow";
import TextField from "@oxygen-ui/react/TextField";
import Tooltip from "@oxygen-ui/react/Tooltip";
import Typography from "@oxygen-ui/react/Typography";
import { useApplicationList } from "@wso2is/admin.applications.v1/api/application";
import { useGetApplication } from "@wso2is/admin.applications.v1/api/use-get-application";
import {
    ActivePeriodInfoInterface,
    ApprovalStep,
    PICAssignment,
    formatPeriodType,
    getActivePeriodInfo,
    isUAMConfigured,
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
import { RolesInterface } from "@wso2is/core/models";
import { Hint } from "@wso2is/react-components";
import React, {
    ChangeEvent,
    FunctionComponent,
    ReactElement,
    useDeferredValue,
    useEffect,
    useMemo,
    useState
} from "react";
import { useSelector } from "react-redux";
import {
    ApprovalEvent,
    DEFAULT_ROWS_PER_PAGE,
    MatrixChangeItemInterface,
    MatrixDiffStatus,
    MatrixMapping,
    Position,
    Role,
    UAMAppBaselineInterface,
    UAMRequest,
    UAMStoreInterface,
    applyMatrixRevision,
    applyUAMAction,
    canEditRequestMatrix,
    clampPage,
    computeMatrixChanges,
    computeSlaDueDate,
    ensureAppBaseline,
    filterPositionsBySearch,
    getCellDiff,
    getPositionDisplayName,
    mapApiPositions,
    mergePositions,
    readUAMStore,
    truncatePositionLabel,
    uamRequestCsv,
    useUamPositions,
    writeUAMStore
} from "./model";
import {
    Cards,
    CompactTableContainer,
    Content,
    MatrixContainer,
    Panel,
    PositionValueText,
    RoleMatrixCell,
    RoleMatrixHeadCell,
    Row,
    StickyPositionBodyCell,
    StickyPositionHeadCell
} from "./styles";
import TablePaginationBar from "./table-pagination-bar";

interface ConfiguredUAMAppInterface {
    id: string;
    name: string;
    description: string;
    pic: PICAssignment;
}

interface ActorOptionInterface {
    key: string;
    label: string;
    role: "DRAFTER_UAM" | "AO";
    step: number;
}

const approvalTime: Intl.DateTimeFormat = new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta"
});

const statusChipColor = (status: string): "default" | "warning" | "success" | "error" =>
    status === "Approved" ? "success" : status === "Pending" ? "warning" : status === "Returned" ? "error" : "default";

const UAMPage: FunctionComponent = (): ReactElement => {
    const tenantDomain: string = useSelector((state: AppState) => state.auth.tenantDomain);
    const consoleBasePath: string = window.location.pathname.replace(/\/(uam|uar|executive-summary)(\/.*)?$/, "");

    const [store, setStore] = useState<UAMStoreInterface>(readUAMStore);
    const [appId, setAppId] = useState<string>("");
    const [actorKey, setActorKey] = useState<string>("DRAFTER:0");
    const [requestId, setRequestId] = useState<string>("");
    const [creatingMatrix, setCreatingMatrix] = useState<boolean>(false);
    const [requestName, setRequestName] = useState<string>("");
    const [draftMatrix, setDraftMatrix] = useState<MatrixMapping>({});
    const [editingMatrix, setEditingMatrix] = useState<MatrixMapping | null>(null);
    const [positionSearch, setPositionSearch] = useState<string>("");
    const deferredPositionSearch: string = useDeferredValue(positionSearch);
    const [historyPage, setHistoryPage] = useState<number>(0);
    const [historyRowsPerPage, setHistoryRowsPerPage] = useState<number>(DEFAULT_ROWS_PER_PAGE);
    const [matrixPage, setMatrixPage] = useState<number>(0);
    const [matrixRowsPerPage, setMatrixRowsPerPage] = useState<number>(DEFAULT_ROWS_PER_PAGE);
    const [remarks, setRemarks] = useState<string>("");
    const [notice, setNotice] = useState<string>("");

    const { data: applicationList, isLoading: isApplicationListLoading } = useApplicationList(
        "advancedConfigurations,templateId,clientId,issuer",
        100,
        0,
        undefined,
        true,
        true
    );

    const { data: appDetail, isLoading: isAppDetailLoading, error: appDetailError } = useGetApplication(
        appId,
        Boolean(appId)
    );

    const allowedAudience: RoleAudienceTypes =
        appDetail?.associatedRoles?.allowedAudience ?? RoleAudienceTypes.APPLICATION;

    const shouldFetchAppAudienceRoles: boolean =
        Boolean(appId) && !isAppDetailLoading && allowedAudience === RoleAudienceTypes.APPLICATION;

    const { data: appRolesData, isLoading: isAppRolesLoading, error: appRolesError } = useGetRolesList(
        100,
        1,
        appId ? `audience.value eq ${appId}` : undefined,
        "users,groups,permissions,associatedApplications",
        shouldFetchAppAudienceRoles
    );

    const isRolesLoading: boolean =
        Boolean(appId) && (isAppDetailLoading || (shouldFetchAppAudienceRoles && isAppRolesLoading));
    const rolesError: unknown = appDetailError || (shouldFetchAppAudienceRoles ? appRolesError : null);

    // Single Source of Truth for X-axis columns: strictly live WSO2IS roles (APPLICATION or ORGANIZATION audience)
    const liveRoles: Role[] = useMemo((): Role[] => {
        if (!appId || isRolesLoading) {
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
    }, [allowedAudience, appDetail, appId, appRolesData, isRolesLoading]);

    // Filter strictly to applications configured for UAM in Tab UAM UAR
    const configuredApps: ConfiguredUAMAppInterface[] = useMemo((): ConfiguredUAMAppInterface[] => {
        const apps: ApplicationListItemInterface[] = applicationList?.applications ?? [];
        const result: ConfiguredUAMAppInterface[] = [];

        for (const item of apps) {
            if (!item.id) {
                continue;
            }
            try {
                const key: string = picStorageKey(tenantDomain, item.id, `${consoleBasePath}/applications`);
                const pic: PICAssignment = readPICAssignment(window.localStorage.getItem(key));

                if (isUAMConfigured(pic)) {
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
    }, [applicationList, consoleBasePath, tenantDomain]);

    const selectedApp: ConfiguredUAMAppInterface | undefined = configuredApps.find(
        (entry: ConfiguredUAMAppInterface): boolean => entry.id === appId
    );

    const {
        data: positionsResponse,
        error: positionsError,
        isLoading: isPositionsLoading,
        mutate: mutatePositions
    } = useUamPositions(Boolean(selectedApp));

    const livePositions: Position[] = useMemo(
        (): Position[] => (positionsError ? [] : mapApiPositions(positionsResponse?.items)),
        [ positionsError, positionsResponse ]
    );

    const rolesReady: boolean = !isRolesLoading && !rolesError;
    const positionsReady: boolean = !isPositionsLoading && !positionsError;

    const persistStore = (updater: (current: UAMStoreInterface) => UAMStoreInterface): void => {
        setStore(
            (current: UAMStoreInterface): UAMStoreInterface => {
                const next: UAMStoreInterface = updater(current);

                writeUAMStore(next);

                return next;
            }
        );
    };

    useEffect((): void => {
        if (!selectedApp || (!rolesReady && !positionsReady)) {
            return;
        }
        persistStore(
            (current: UAMStoreInterface): UAMStoreInterface => {
                const synced: UAMAppBaselineInterface = ensureAppBaseline(
                    current,
                    selectedApp.id,
                    rolesReady ? liveRoles : undefined,
                    positionsReady ? livePositions : undefined
                );

                if (current.baselines[selectedApp.id] === synced) {
                    return current;
                }

                return {
                    ...current,
                    baselines: { ...current.baselines, [selectedApp.id]: synced }
                };
            }
        );
    }, [ livePositions, liveRoles, positionsReady, rolesReady, selectedApp?.id ]);

    const actorOptions: ActorOptionInterface[] = useMemo((): ActorOptionInterface[] => {
        if (!selectedApp) {
            return [{ key: "DRAFTER:0", label: "Drafter UAM", role: "DRAFTER_UAM", step: 0 }];
        }
        const { pic } = selectedApp;

        return [
            {
                key: "DRAFTER:0",
                label: `Drafter UAM · ${picUserLabel(pic.drafterUAM, pic.users)}`,
                role: "DRAFTER_UAM",
                step: 0
            },
            ...pic.aoSteps.map(
                (step: ApprovalStep, idx: number): ActorOptionInterface => ({
                    key: `AO:${idx + 1}`,
                    label: `AO ${idx + 1} · ${picUserLabel(step.userId, pic.users)}`,
                    role: "AO",
                    step: idx + 1
                })
            )
        ];
    }, [selectedApp]);

    const activeActor: ActorOptionInterface =
        actorOptions.find((option: ActorOptionInterface): boolean => option.key === actorKey) ?? actorOptions[0];

    const baseline: UAMAppBaselineInterface | undefined = selectedApp
        ? ensureAppBaseline(
              store,
              selectedApp.id,
              rolesReady ? liveRoles : undefined,
              positionsReady ? livePositions : undefined
          )
        : undefined;

    const appRequests: UAMRequest[] = useMemo(
        (): UAMRequest[] => store.requests.filter((entry: UAMRequest): boolean => entry.applicationId === appId),
        [appId, store.requests]
    );

    const safeHistoryPage: number = clampPage(historyPage, appRequests.length, historyRowsPerPage);
    const paginatedHistoryRequests: UAMRequest[] = useMemo(
        (): UAMRequest[] =>
            appRequests.slice(
                safeHistoryPage * historyRowsPerPage,
                (safeHistoryPage + 1) * historyRowsPerPage
            ),
        [ appRequests, historyRowsPerPage, safeHistoryPage ]
    );

    const activeRequest: UAMRequest | undefined = appRequests.find(
        (entry: UAMRequest): boolean => entry.id === requestId
    );

    const activeRequestPositions: Position[] = useMemo(
        (): Position[] => (activeRequest ? mergePositions(livePositions, activeRequest.positions) : []),
        [ activeRequest, livePositions ]
    );

    const canEditActiveRequest: boolean = canEditRequestMatrix(activeRequest, activeActor);

    useEffect((): void => {
        if (activeRequest && canEditRequestMatrix(activeRequest, activeActor)) {
            setEditingMatrix(JSON.parse(JSON.stringify(activeRequest.matrix)) as MatrixMapping);
        } else {
            setEditingMatrix(null);
        }
    }, [activeActor.role, activeActor.step, activeRequest?.id, activeRequest?.updatedAt]);

    const displayedRequestMatrix: MatrixMapping = useMemo(
        (): MatrixMapping => (canEditActiveRequest && editingMatrix ? editingMatrix : activeRequest?.matrix ?? {}),
        [activeRequest?.matrix, canEditActiveRequest, editingMatrix]
    );

    const unsavedRevisionChanges: MatrixChangeItemInterface[] = useMemo((): MatrixChangeItemInterface[] => {
        if (!activeRequest || !canEditActiveRequest || !editingMatrix) {
            return [];
        }

        return computeMatrixChanges(
            activeRequestPositions,
            activeRequest.roles,
            activeRequest.matrix,
            editingMatrix
        );
    }, [activeRequest, activeRequestPositions, canEditActiveRequest, editingMatrix]);

    const activePeriod: ActivePeriodInfoInterface | null = selectedApp
        ? getActivePeriodInfo(selectedApp.pic.uamPeriodType)
        : null;

    const activePeriodSla: string = activePeriod
        ? computeSlaDueDate(activePeriod.year, activePeriod.period)
        : computeSlaDueDate(String(new Date().getFullYear()), `Q${Math.ceil((new Date().getMonth() + 1) / 3)}`);

    const hasActivePeriodRequest: boolean = Boolean(
        activePeriod &&
            appRequests.some((entry: UAMRequest): boolean =>
                matchesActivePeriod(entry.reviewYear, entry.reviewPeriod, activePeriod)
            )
    );

    const canCreateUamRequest: boolean = Boolean(
        selectedApp
        && baseline
        && rolesReady
        && liveRoles.length > 0
        && positionsReady
        && livePositions.length > 0
    );

    const openCreateMatrix = (): void => {
        if (!canCreateUamRequest || !selectedApp || !baseline) {
            return;
        }
        const periodTag: string = activePeriod ? ` — ${activePeriod.label}` : "";

        setRequestName(`Review Matriks ${selectedApp.name}${periodTag}`);
        setDraftMatrix(JSON.parse(JSON.stringify(baseline.matrix)) as MatrixMapping);
        setPositionSearch("");
        setMatrixPage(0);
        setCreatingMatrix(true);
        setRequestId("");
        setNotice("");
    };

    const toggleDraftMatrixCell = (positionId: string, roleId: string): void => {
        setDraftMatrix(
            (current: MatrixMapping): MatrixMapping => ({
                ...current,
                [positionId]: {
                    ...(current[positionId] ?? {}),
                    [roleId]: !current[positionId]?.[roleId]
                }
            })
        );
    };

    const toggleActiveRequestCell = (positionId: string, roleId: string): void => {
        if (!canEditActiveRequest) {
            return;
        }
        setEditingMatrix((current: MatrixMapping | null): MatrixMapping | null => {
            const source: MatrixMapping = current ?? activeRequest?.matrix ?? {};

            return {
                ...source,
                [positionId]: {
                    ...(source[positionId] ?? {}),
                    [roleId]: !source[positionId]?.[roleId]
                }
            };
        });
    };

    const saveActiveMatrixEdits = (): void => {
        if (!activeRequest || !canEditActiveRequest || !editingMatrix || unsavedRevisionChanges.length === 0) {
            return;
        }
        const revised: UAMRequest = applyMatrixRevision(activeRequest, {
            actorName: activeActor.label,
            actorRole: activeActor.role,
            actorStep: activeActor.step,
            nextMatrix: editingMatrix,
            positions: activeRequestPositions
        });

        if (revised === activeRequest) {
            return;
        }
        persistStore(
            (current: UAMStoreInterface): UAMStoreInterface => ({
                ...current,
                requests: current.requests.map(
                    (entry: UAMRequest): UAMRequest => (entry.id === revised.id ? revised : entry)
                )
            })
        );
        setNotice(
            `Revisi matriks pada ${revised.id} oleh ${activeActor.label} berhasil disimpan dan dicatat ke riwayat.`
        );
    };

    const saveMatrixRequest = (submitNow: boolean): void => {
        if (
            !selectedApp
            || !baseline
            || activeActor.role !== "DRAFTER_UAM"
            || !requestName.trim()
            || livePositions.length === 0
        ) {
            return;
        }
        const now: string = new Date().toISOString();
        const year: string = activePeriod?.year ?? String(new Date().getFullYear());
        const period: string = activePeriod?.period ?? `Q${Math.ceil((new Date().getMonth() + 1) / 3)}`;
        const slaDueDate: string = computeSlaDueDate(year, period);
        const id: string = `UAM-${year}-${period}-${String(store.requests.length + 1).padStart(3, "0")}`;
        const baselineSnapshot: MatrixMapping = JSON.parse(JSON.stringify(baseline.matrix)) as MatrixMapping;
        const proposedSnapshot: MatrixMapping = JSON.parse(JSON.stringify(draftMatrix)) as MatrixMapping;
        const changes: MatrixChangeItemInterface[] = computeMatrixChanges(
            livePositions,
            liveRoles,
            baselineSnapshot,
            proposedSnapshot
        );
        const initialEvent: ApprovalEvent = {
            action: submitNow ? "Submit ke AO 1" : "Simpan draft",
            actor: activeActor.label,
            actorRole: "DRAFTER_UAM",
            at: now,
            stepOrder: 0,
            to: submitNow ? "Pending" : "Draft"
        };
        const created: UAMRequest = {
            applicationId: selectedApp.id,
            applicationName: selectedApp.name,
            baselineMatrix: baselineSnapshot,
            changeItems: changes,
            createdAt: now,
            currentStepOrder: submitNow ? 1 : 0,
            dueDate: slaDueDate,
            history: [initialEvent],
            id,
            matrix: proposedSnapshot,
            name: requestName.trim(),
            positions: livePositions,
            requestType: changes.length > 0 ? "ACCESS_CHANGE" : "MATRIX_REVIEW",
            returnCount: 0,
            reviewPeriod: period,
            reviewYear: year,
            roles: liveRoles,
            slaDueDate,
            status: submitNow ? "Pending" : "Draft",
            totalSteps: selectedApp.pic.aoSteps.length,
            updatedAt: now
        };

        // Keep baseline matrix unchanged until AO final Approved
        persistStore(
            (current: UAMStoreInterface): UAMStoreInterface => ({
                ...current,
                requests: [created, ...current.requests]
            })
        );
        setCreatingMatrix(false);
        setRequestId(id);
        setNotice(`Request ${id} berhasil ${submitNow ? "diajukan ke AO 1" : "disimpan sebagai Draft"}.`);
    };

    const handleWorkflowAction = (action: "SUBMIT" | "RESUBMIT" | "APPROVE" | "RETURN"): void => {
        if (!activeRequest) {
            return;
        }
        const workingRequest: UAMRequest =
            canEditActiveRequest && editingMatrix && unsavedRevisionChanges.length > 0
                ? applyMatrixRevision(activeRequest, {
                      actorName: activeActor.label,
                      actorRole: activeActor.role,
                      actorStep: activeActor.step,
                      nextMatrix: editingMatrix,
                      positions: activeRequestPositions
                  })
                : activeRequest;
        const updated: UAMRequest = applyUAMAction(workingRequest, {
            action,
            actorName: activeActor.label,
            actorRole: activeActor.role,
            actorStep: activeActor.step,
            remarks
        });

        if (updated === activeRequest) {
            return;
        }

        persistStore(
            (current: UAMStoreInterface): UAMStoreInterface => {
                const nextBaselines: Record<string, UAMAppBaselineInterface> =
                    updated.status === "Approved" && selectedApp && baseline
                        ? {
                              ...current.baselines,
                              [selectedApp.id]: {
                                  ...baseline,
                                  matrix: updated.matrix,
                                  roles: liveRoles.length > 0 ? liveRoles : baseline.roles
                              }
                          }
                        : current.baselines;

                return {
                    ...current,
                    baselines: nextBaselines,
                    requests: current.requests.map(
                        (entry: UAMRequest): UAMRequest => (entry.id === updated.id ? updated : entry)
                    )
                };
            }
        );
        setRemarks("");
        setNotice(
            action === "RETURN"
                ? `Request ${updated.id} dikembalikan dari AO ${updated.returnedFromStep} ke ` +
                      `${updated.returnedToStep === 0 ? "Drafter UAM" : `AO ${updated.returnedToStep}`}.`
                : `Status request ${updated.id} diperbarui menjadi ${updated.status}.`
        );
    };

    const downloadCsv = (target: UAMRequest): void => {
        const url: string = URL.createObjectURL(new Blob([uamRequestCsv(target)], { type: "text/csv;charset=utf-8" }));
        const link: HTMLAnchorElement = document.createElement("a");

        link.href = url;
        link.download = `${target.id}-uam-handover.csv`;
        link.click();
        window.setTimeout((): void => URL.revokeObjectURL(url), 1000);
    };

    const canDrafterResubmit: boolean = Boolean(
        activeRequest &&
            activeActor.role === "DRAFTER_UAM" &&
            activeRequest.currentStepOrder === 0 &&
            (activeRequest.status === "Draft" || activeRequest.status === "Returned")
    );

    const canAOAct: boolean = Boolean(
        activeRequest &&
            activeActor.role === "AO" &&
            activeActor.step === activeRequest.currentStepOrder &&
            (activeRequest.status === "Pending" || activeRequest.status === "Returned")
    );

    const renderMatrixTable = (
        roles: Role[],
        positions: Position[],
        matrix: MatrixMapping,
        editable: boolean,
        baselineMatrix?: MatrixMapping,
        onToggle?: (positionId: string, roleId: string) => void
    ): ReactElement => {
        const filteredPositions: Position[] = filterPositionsBySearch(positions, deferredPositionSearch);
        const safeMatrixPage: number = clampPage(matrixPage, filteredPositions.length, matrixRowsPerPage);
        const paginatedPositions: Position[] = filteredPositions.slice(
            safeMatrixPage * matrixRowsPerPage,
            (safeMatrixPage + 1) * matrixRowsPerPage
        );

        return (
            <Box sx={{ maxWidth: "100%", minWidth: 0, width: "100%" }}>
                <Box sx={{ maxWidth: 360, mb: 2, width: "100%" }}>
                    <TextField
                        fullWidth
                        size="small"
                        placeholder="Cari position..."
                        inputProps={{ "aria-label": "Cari position" }}
                        data-componentid="uam-matrix-position-search"
                        value={positionSearch}
                        onChange={(event: ChangeEvent<HTMLInputElement>): void => {
                            setPositionSearch(event.target.value);
                            setMatrixPage(0);
                        }}
                    />
                </Box>
                <MatrixContainer data-componentid="uam-matrix-scroll-container">
                    <Table
                        aria-label="Matriks Position x Role"
                        sx={{ borderCollapse: "separate", borderSpacing: 0, minWidth: "100%", width: "max-content" }}
                    >
                        <TableHead>
                            <TableRow>
                                <StickyPositionHeadCell scope="col">Position</StickyPositionHeadCell>
                                {roles.map(
                                    (role: Role): ReactElement => (
                                        <RoleMatrixHeadCell key={role.id} align="center" scope="col">
                                            {role.name}
                                        </RoleMatrixHeadCell>
                                    )
                                )}
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {paginatedPositions.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={roles.length + 1} align="center" sx={{ py: 4 }}>
                                        <Typography variant="body2" color="text.secondary">
                                            {positions.length === 0
                                                ? "Belum ada data position pada tabel hr_user."
                                                : `Tidak ada position yang cocok dengan pencarian "${positionSearch.trim()}".`}
                                        </Typography>
                                    </TableCell>
                                </TableRow>
                            ) : (
                                paginatedPositions.map(
                                    (position: Position): ReactElement => {
                                        const positionLabel: string = getPositionDisplayName(position);
                                        const displayLabel: string = truncatePositionLabel(positionLabel);

                                        return (
                                            <TableRow key={position.id}>
                                                <StickyPositionBodyCell component="th" scope="row">
                                                    <Tooltip title={positionLabel} arrow placement="top-start">
                                                        <PositionValueText component="span">
                                                            {displayLabel}
                                                        </PositionValueText>
                                                    </Tooltip>
                                                </StickyPositionBodyCell>
                                                {roles.map(
                                                    (role: Role): ReactElement => {
                                                        const granted: boolean = Boolean(
                                                            matrix[position.id]?.[role.id]
                                                        );
                                                        const diff: MatrixDiffStatus = baselineMatrix
                                                            ? getCellDiff(baselineMatrix, matrix, position.id, role.id)
                                                            : "UNCHANGED";

                                                        return (
                                                            <RoleMatrixCell
                                                                key={role.id}
                                                                align="center"
                                                                sx={
                                                                    diff === "GRANTED"
                                                                        ? { bgcolor: "rgba(46, 125, 50, 0.1)" }
                                                                        : diff === "REVOKED"
                                                                        ? { bgcolor: "rgba(211, 47, 47, 0.1)" }
                                                                        : undefined
                                                                }
                                                            >
                                                                <Box
                                                                    sx={{
                                                                        alignItems: "center",
                                                                        display: "inline-flex",
                                                                        flexDirection: "column",
                                                                        gap: 0.5
                                                                    }}
                                                                >
                                                                    <Checkbox
                                                                        checked={granted}
                                                                        disabled={!editable}
                                                                        color={
                                                                            diff === "GRANTED"
                                                                                ? "success"
                                                                                : diff === "REVOKED"
                                                                                ? "error"
                                                                                : "primary"
                                                                        }
                                                                        inputProps={{
                                                                            "aria-label": `${positionLabel} — ${role.name}`
                                                                        }}
                                                                        onChange={
                                                                            editable && onToggle
                                                                                ? (): void =>
                                                                                      onToggle(position.id, role.id)
                                                                                : undefined
                                                                        }
                                                                    />
                                                                    {diff !== "UNCHANGED" && (
                                                                        <Chip
                                                                            size="small"
                                                                            color={
                                                                                diff === "GRANTED" ? "success" : "error"
                                                                            }
                                                                            label={
                                                                                diff === "GRANTED"
                                                                                    ? "+ Ditambahkan"
                                                                                    : "− Dicabut"
                                                                            }
                                                                        />
                                                                    )}
                                                                </Box>
                                                            </RoleMatrixCell>
                                                        );
                                                    }
                                                )}
                                            </TableRow>
                                        );
                                    }
                                )
                            )}
                        </TableBody>
                    </Table>
                </MatrixContainer>
                <TablePaginationBar
                    count={filteredPositions.length}
                    page={safeMatrixPage}
                    rowsPerPage={matrixRowsPerPage}
                    data-componentid="uam-matrix-pagination"
                    onPageChange={setMatrixPage}
                    onRowsPerPageChange={(nextRows: number): void => {
                        setMatrixRowsPerPage(nextRows);
                        setMatrixPage(0);
                    }}
                />
            </Box>
        );
    };

    return (
        <Content data-componentid="uam-page">
            <Row>
                <Box flexGrow={1}>
                    <Typography variant="h3">User Access Management (UAM)</Typography>
                    <Box sx={{ mt: 0.75 }}>
                        <Hint compact>Kelola pemetaan role per posisi jabatan dan persetujuan hak akses aplikasi.</Hint>
                    </Box>
                </Box>
                {selectedApp && (
                    <TextField
                        select
                        size="small"
                        label="Peran aktif"
                        value={activeActor.key}
                        onChange={(event: ChangeEvent<HTMLInputElement>): void => {
                            setActorKey(event.target.value);
                            setCreatingMatrix(false);
                            setRemarks("");
                        }}
                    >
                        {actorOptions.map(
                            (option: ActorOptionInterface): ReactElement => (
                                <MenuItem key={option.key} value={option.key}>
                                    {option.label}
                                </MenuItem>
                            )
                        )}
                    </TextField>
                )}
            </Row>

            {notice && (
                <Alert severity="success" onClose={(): void => setNotice("")}>
                    {notice}
                </Alert>
            )}

            {!selectedApp ? (
                <>
                    <Typography variant="h5" gutterBottom>
                        Daftar Aplikasi ({configuredApps.length})
                    </Typography>
                    {isApplicationListLoading ? (
                        <Typography>Memuat daftar aplikasi...</Typography>
                    ) : configuredApps.length === 0 ? (
                        <Alert severity="info">
                            Belum ada aplikasi yang dikonfigurasi untuk UAM. Lengkapi penanggung jawab dan periode pada
                            menu <strong>Applications → Detail Aplikasi → Tab UAM UAR</strong>.
                        </Alert>
                    ) : (
                        <Cards>
                            {configuredApps.map(
                                (entry: ConfiguredUAMAppInterface): ReactElement => (
                                    <Panel key={entry.id}>
                                        <Typography variant="h5">{entry.name}</Typography>
                                        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                                            Drafter: {picUserLabel(entry.pic.drafterUAM, entry.pic.users)} ·{" "}
                                            {entry.pic.aoSteps.length} tahap AO
                                        </Typography>
                                        <Typography
                                            variant="caption"
                                            color="text.secondary"
                                            display="block"
                                            sx={{ mb: 2 }}
                                        >
                                            Tipe Periode: {formatPeriodType(entry.pic.uamPeriodType)}
                                        </Typography>
                                        <Button
                                            variant="contained"
                                            onClick={(): void => {
                                                setAppId(entry.id);
                                                setActorKey("DRAFTER:0");
                                                setRequestId("");
                                                setCreatingMatrix(false);
                                                setPositionSearch("");
                                                setHistoryPage(0);
                                                setMatrixPage(0);
                                                setNotice("");
                                            }}
                                        >
                                            Buka aplikasi
                                        </Button>
                                    </Panel>
                                )
                            )}
                        </Cards>
                    )}
                </>
            ) : (
                <>
                    <Row>
                        <Button
                            onClick={(): void => {
                                if (creatingMatrix || activeRequest) {
                                    setCreatingMatrix(false);
                                    setRequestId("");
                                    setRemarks("");
                                } else {
                                    setAppId("");
                                }
                            }}
                        >
                            ← {creatingMatrix || activeRequest ? "Kembali ke riwayat UAM" : "Daftar aplikasi UAM"}
                        </Button>
                        <Box flexGrow={1}>
                            <Typography variant="h5">{selectedApp.name}</Typography>
                            <Typography variant="caption" color="text.secondary">
                                Periode Baku: {formatPeriodType(selectedApp.pic.uamPeriodType)} · Batas Pelaporan SLA:{" "}
                                {activePeriodSla}
                            </Typography>
                        </Box>
                        <Chip label={`${selectedApp.pic.aoSteps.length} Tahap AO`} />
                    </Row>

                    {activePeriod && !hasActivePeriodRequest && (
                        <Alert
                            severity="info"
                            data-componentid="uam-active-period-alert"
                            action={
                                activeActor.role === "DRAFTER_UAM" &&
                                !creatingMatrix &&
                                !activeRequest &&
                                canCreateUamRequest ? (
                                    <Button color="inherit" size="small" onClick={openCreateMatrix}>
                                        Buat Request {activePeriod.periodKey}
                                    </Button>
                                ) : (
                                    undefined
                                )
                            }
                        >
                            Belum ada pengajuan UAM untuk aplikasi <strong>{selectedApp.name}</strong> pada{" "}
                            {activePeriod.periodType === "QUARTERLY" ? "kuartal berjalan" : "bulan berjalan"}{" "}
                            <strong>{activePeriod.label}</strong> (SLA pelaporan: <strong>{activePeriodSla}</strong>
                            ).
                        </Alert>
                    )}

                    {/* Tampilan awal detail aplikasi UAM: HANYA Tabel History UAM */}
                    {!creatingMatrix && !activeRequest && (
                        <Panel data-componentid="uam-history-panel">
                            <Row className="mb-3">
                                <Box flexGrow={1}>
                                    <Typography variant="h5">Riwayat Pengajuan UAM ({appRequests.length})</Typography>
                                    <Box sx={{ mt: 0.5 }}>
                                        <Hint compact>
                                            Pilih pengajuan untuk melihat detail matriks Position × Role, atau buat
                                            pengajuan baru.
                                        </Hint>
                                    </Box>
                                </Box>
                                {activeActor.role === "DRAFTER_UAM" && (
                                    <Button
                                        variant="contained"
                                        disabled={!canCreateUamRequest}
                                        onClick={openCreateMatrix}
                                    >
                                        Buat Request UAM
                                    </Button>
                                )}
                            </Row>

                            {isRolesLoading && (
                                <Typography color="text.secondary" sx={{ mb: 2 }} data-componentid="uam-roles-loading">
                                    Memuat daftar role aplikasi...
                                </Typography>
                            )}

                            {Boolean(rolesError) && (
                                <Alert severity="error" sx={{ mb: 2 }} data-componentid="uam-roles-error">
                                    Gagal memuat daftar role aplikasi. Silakan coba muat ulang halaman.
                                </Alert>
                            )}

                            {!isRolesLoading && !rolesError && liveRoles.length === 0 && (
                                <Alert severity="warning" sx={{ mb: 2 }} data-componentid="uam-empty-roles-alert">
                                    Aplikasi <strong>{selectedApp.name}</strong> belum memiliki role. Tambahkan atau
                                    asosiasikan role pada menu{" "}
                                    <strong>Applications → Detail Aplikasi → Tab Roles</strong> sebelum membuat request
                                    UAM.
                                </Alert>
                            )}

                            {isPositionsLoading && (
                                <Typography
                                    color="text.secondary"
                                    sx={{ mb: 2 }}
                                    data-componentid="uam-positions-loading"
                                >
                                    Memuat daftar position dari hr_user...
                                </Typography>
                            )}

                            {Boolean(positionsError) && (
                                <Alert
                                    severity="error"
                                    sx={{ mb: 2 }}
                                    data-componentid="uam-positions-error"
                                    action={
                                        <Button
                                            color="inherit"
                                            size="small"
                                            onClick={(): void => {
                                                void mutatePositions();
                                            }}
                                        >
                                            Coba Lagi
                                        </Button>
                                    }
                                >
                                    Gagal memuat daftar position dari backend API (<code>/api/uam-uar/v1/uam/positions</code>
                                    ). Pastikan server WSO2IS &amp; database PostgreSQL aktif.
                                </Alert>
                            )}

                            {positionsReady && livePositions.length === 0 && (
                                <Alert severity="info" sx={{ mb: 2 }} data-componentid="uam-empty-positions-alert">
                                    Belum ada data <code>position_short_name</code> pada tabel <code>hr_user</code>.
                                    Pastikan data master HR sudah terisi sebelum membuat request UAM.
                                </Alert>
                            )}

                            {appRequests.length === 0 ? (
                                <Typography color="text.secondary">
                                    Belum ada riwayat pengajuan UAM untuk aplikasi ini.
                                </Typography>
                            ) : (
                                <>
                                    <CompactTableContainer>
                                        <Table aria-label="Riwayat pengajuan UAM">
                                            <TableHead>
                                                <TableRow>
                                                    <TableCell>Request</TableCell>
                                                    <TableCell>Periode</TableCell>
                                                    <TableCell>SLA Pelaporan</TableCell>
                                                    <TableCell>Tahap Approval</TableCell>
                                                    <TableCell>Status</TableCell>
                                                    <TableCell>Aksi</TableCell>
                                                </TableRow>
                                            </TableHead>
                                            <TableBody>
                                                {paginatedHistoryRequests.map(
                                                    (entry: UAMRequest): ReactElement => (
                                                        <TableRow key={entry.id}>
                                                            <TableCell>
                                                                <Typography fontWeight={600}>{entry.id}</Typography>
                                                                <Typography variant="caption" color="text.secondary">
                                                                    {entry.name}
                                                                </Typography>
                                                            </TableCell>
                                                            <TableCell>
                                                                {entry.reviewPeriod} {entry.reviewYear}
                                                            </TableCell>
                                                            <TableCell>{entry.slaDueDate}</TableCell>
                                                            <TableCell>
                                                                {entry.status === "Approved"
                                                                    ? "Final Approved"
                                                                    : entry.currentStepOrder === 0
                                                                    ? "Drafter UAM"
                                                                    : `AO ${entry.currentStepOrder} / ${entry.totalSteps}`}
                                                                {entry.returnedFromStep !== undefined && (
                                                                    <Typography
                                                                        variant="caption"
                                                                        color="error"
                                                                        display="block"
                                                                    >
                                                                        Return: AO {entry.returnedFromStep} →{" "}
                                                                        {entry.returnedToStep === 0
                                                                            ? "Drafter UAM"
                                                                            : `AO ${entry.returnedToStep}`}
                                                                    </Typography>
                                                                )}
                                                            </TableCell>
                                                            <TableCell>
                                                                <Chip
                                                                    size="small"
                                                                    color={statusChipColor(entry.status)}
                                                                    label={entry.status}
                                                                />
                                                            </TableCell>
                                                            <TableCell>
                                                                <Button
                                                                    size="small"
                                                                    onClick={(): void => {
                                                                        setRequestId(entry.id);
                                                                        setPositionSearch("");
                                                                        setMatrixPage(0);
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
                                    </CompactTableContainer>
                                    <TablePaginationBar
                                        count={appRequests.length}
                                        page={safeHistoryPage}
                                        rowsPerPage={historyRowsPerPage}
                                        data-componentid="uam-history-pagination"
                                        onPageChange={setHistoryPage}
                                        onRowsPerPageChange={(nextRows: number): void => {
                                            setHistoryRowsPerPage(nextRows);
                                            setHistoryPage(0);
                                        }}
                                    />
                                </>
                            )}
                        </Panel>
                    )}

                    {/* Form Buat Request UAM: Matriks Position x Role dirender di sini */}
                    {creatingMatrix && baseline && (
                        <Panel data-componentid="uam-create-request-panel">
                            <Typography variant="h5" gutterBottom>
                                Buat Request UAM
                            </Typography>
                            <Box sx={{ maxWidth: 560, mt: 1 }}>
                                <TextField
                                    fullWidth
                                    required
                                    label="Nama request"
                                    value={requestName}
                                    onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                                        setRequestName(event.target.value)
                                    }
                                />
                            </Box>
                            <Box sx={{ my: 2.5 }}>
                                {isPositionsLoading ? (
                                    <Typography color="text.secondary" data-componentid="uam-create-positions-loading">
                                        Memuat daftar position dari hr_user...
                                    </Typography>
                                ) : positionsError ? (
                                    <Alert
                                        severity="error"
                                        data-componentid="uam-create-positions-error"
                                        action={
                                            <Button
                                                color="inherit"
                                                size="small"
                                                onClick={(): void => {
                                                    void mutatePositions();
                                                }}
                                            >
                                                Coba Lagi
                                            </Button>
                                        }
                                    >
                                        Gagal memuat daftar position dari <code>hr_user</code>.
                                    </Alert>
                                ) : livePositions.length === 0 ? (
                                    <Alert severity="info" data-componentid="uam-create-positions-empty">
                                        Belum ada data <code>position_short_name</code> pada tabel{" "}
                                        <code>hr_user</code>.
                                    </Alert>
                                ) : (
                                    renderMatrixTable(
                                        liveRoles,
                                        livePositions,
                                        draftMatrix,
                                        true,
                                        baseline.matrix,
                                        toggleDraftMatrixCell
                                    )
                                )}
                            </Box>
                            <Row>
                                <Button
                                    variant="outlined"
                                    disabled={!requestName.trim() || isPositionsLoading || livePositions.length === 0}
                                    onClick={(): void => saveMatrixRequest(false)}
                                >
                                    Simpan Draft
                                </Button>
                                <Button
                                    variant="contained"
                                    disabled={!requestName.trim() || isPositionsLoading || livePositions.length === 0}
                                    onClick={(): void => saveMatrixRequest(true)}
                                >
                                    Submit ke AO 1
                                </Button>
                            </Row>
                        </Panel>
                    )}

                    {/* Detail Request UAM: Snapshot Matriks & Persetujuan AO 1..N */}
                    {activeRequest && (
                        <>
                            <Panel>
                                <Row>
                                    <Box flexGrow={1}>
                                        <Typography variant="h5">{activeRequest.id}</Typography>
                                        <Typography variant="body2" color="text.secondary">
                                            {activeRequest.name} · Periode {activeRequest.reviewPeriod}{" "}
                                            {activeRequest.reviewYear} · SLA: {activeRequest.slaDueDate}
                                        </Typography>
                                    </Box>
                                    <Chip
                                        color={statusChipColor(activeRequest.status)}
                                        label={`${activeRequest.status} (${
                                            activeRequest.status === "Approved"
                                                ? "Final — Handover IT Telin"
                                                : activeRequest.currentStepOrder === 0
                                                ? "Di Drafter UAM"
                                                : `Di AO ${activeRequest.currentStepOrder}/${activeRequest.totalSteps}`
                                        })`}
                                    />
                                    <Button
                                        variant="outlined"
                                        onClick={(): void =>
                                            downloadCsv({ ...activeRequest, positions: activeRequestPositions })
                                        }
                                    >
                                        Download CSV
                                    </Button>
                                </Row>
                                {activeRequest.returnedFromStep !== undefined && (
                                    <Alert severity="warning" sx={{ mt: 2 }}>
                                        Return berjenjang dari <strong>AO {activeRequest.returnedFromStep}</strong> ke{" "}
                                        <strong>
                                            {activeRequest.returnedToStep === 0
                                                ? "Drafter UAM"
                                                : `AO ${activeRequest.returnedToStep}`}
                                        </strong>
                                        . Tinjau catatan pada Riwayat Approval sebelum meneruskan kembali.
                                    </Alert>
                                )}
                            </Panel>

                            <Panel data-componentid="uam-request-matrix-snapshot">
                                <Typography variant="h5" sx={{ mb: 2 }}>
                                    Matriks Position × Role
                                </Typography>
                                {isPositionsLoading && (
                                    <Typography
                                        color="text.secondary"
                                        sx={{ mb: 2 }}
                                        data-componentid="uam-detail-positions-loading"
                                    >
                                        Memuat daftar position terbaru dari hr_user...
                                    </Typography>
                                )}
                                {Boolean(positionsError) && (
                                    <Alert
                                        severity="warning"
                                        sx={{ mb: 2 }}
                                        data-componentid="uam-detail-positions-error"
                                        action={
                                            <Button
                                                color="inherit"
                                                size="small"
                                                onClick={(): void => {
                                                    void mutatePositions();
                                                }}
                                            >
                                                Coba Lagi
                                            </Button>
                                        }
                                    >
                                        Gagal memuat master position terbaru dari <code>hr_user</code>; menampilkan
                                        snapshot yang tersimpan pada request ini.
                                    </Alert>
                                )}
                                {renderMatrixTable(
                                    activeRequest.roles,
                                    activeRequestPositions,
                                    displayedRequestMatrix,
                                    canEditActiveRequest,
                                    activeRequest.baselineMatrix,
                                    toggleActiveRequestCell
                                )}
                                {canEditActiveRequest && unsavedRevisionChanges.length > 0 && (
                                    <Row sx={{ mt: 2 }}>
                                        <Box flexGrow={1} />
                                        <Button
                                            variant="outlined"
                                            size="small"
                                            onClick={(): void =>
                                                setEditingMatrix(
                                                    JSON.parse(
                                                        JSON.stringify(activeRequest.matrix)
                                                    ) as MatrixMapping
                                                )
                                            }
                                        >
                                            Batalkan Revisi
                                        </Button>
                                        <Button
                                            variant="contained"
                                            size="small"
                                            onClick={saveActiveMatrixEdits}
                                        >
                                            Simpan Perubahan Matriks ({unsavedRevisionChanges.length})
                                        </Button>
                                    </Row>
                                )}
                            </Panel>

                            {canDrafterResubmit && (
                                <Panel>
                                    <Row>
                                        <TextField
                                            fullWidth
                                            size="small"
                                            label="Catatan Drafter (opsional)"
                                            value={remarks}
                                            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                                                setRemarks(event.target.value)
                                            }
                                        />
                                        <Button
                                            variant="contained"
                                            onClick={(): void =>
                                                handleWorkflowAction(
                                                    activeRequest.status === "Returned" ? "RESUBMIT" : "SUBMIT"
                                                )
                                            }
                                        >
                                            {activeRequest.status === "Returned"
                                                ? "Resubmit ke AO 1"
                                                : "Submit ke AO 1"}
                                        </Button>
                                    </Row>
                                </Panel>
                            )}

                            {canAOAct && (
                                <Panel>
                                    <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 1 }}>
                                        Tindakan {activeActor.label}
                                    </Typography>
                                    <Row>
                                        <TextField
                                            fullWidth
                                            size="small"
                                            label="Catatan AO (wajib diisi untuk Return)"
                                            value={remarks}
                                            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                                                setRemarks(event.target.value)
                                            }
                                        />
                                        <Button
                                            variant="outlined"
                                            disabled={!remarks.trim()}
                                            onClick={(): void => handleWorkflowAction("RETURN")}
                                        >
                                            Return ke{" "}
                                            {activeActor.step === 1 ? "Drafter UAM" : `AO ${activeActor.step - 1}`}
                                        </Button>
                                        <Button
                                            variant="contained"
                                            onClick={(): void => handleWorkflowAction("APPROVE")}
                                        >
                                            {activeActor.step >= activeRequest.totalSteps
                                                ? "Final Approve"
                                                : `Approve → AO ${activeActor.step + 1}`}
                                        </Button>
                                    </Row>
                                </Panel>
                            )}

                            <Panel>
                                <Typography variant="h5" gutterBottom>
                                    Riwayat Approval
                                </Typography>
                                <CompactTableContainer>
                                    <Table aria-label="Riwayat approval UAM">
                                        <TableHead>
                                            <TableRow>
                                                <TableCell>Waktu</TableCell>
                                                <TableCell>Pelaksana</TableCell>
                                                <TableCell>Aksi</TableCell>
                                                <TableCell>Perubahan Status</TableCell>
                                                <TableCell>Catatan</TableCell>
                                            </TableRow>
                                        </TableHead>
                                        <TableBody>
                                            {activeRequest.history.map(
                                                (event: ApprovalEvent, idx: number): ReactElement => (
                                                    <TableRow key={`${event.at}-${idx}`}>
                                                        <TableCell>{approvalTime.format(new Date(event.at))}</TableCell>
                                                        <TableCell>{event.actor}</TableCell>
                                                        <TableCell>{event.action}</TableCell>
                                                        <TableCell>
                                                            {event.from ? `${event.from} → ${event.to}` : event.to}
                                                        </TableCell>
                                                        <TableCell>{event.remarks || "—"}</TableCell>
                                                    </TableRow>
                                                )
                                            )}
                                        </TableBody>
                                    </Table>
                                </CompactTableContainer>
                            </Panel>
                        </>
                    )}
                </>
            )}
        </Content>
    );
};

export default UAMPage;
