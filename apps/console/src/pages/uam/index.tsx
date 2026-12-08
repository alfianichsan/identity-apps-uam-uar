import Alert from "@oxygen-ui/react/Alert";
import Box from "@oxygen-ui/react/Box";
import Button from "@oxygen-ui/react/Button";
import Checkbox from "@oxygen-ui/react/Checkbox";
import Chip from "@oxygen-ui/react/Chip";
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
    formatPeriodType,
    getActivePeriodInfo,
    matchesActivePeriod
} from "@wso2is/admin.applications.v1/components/settings/application-pic-model";
import { ApplicationListItemInterface } from "@wso2is/admin.applications.v1/models/application";
import { AppState } from "@wso2is/admin.core.v1/store";
import useGetRolesList from "@wso2is/admin.roles.v2/api/use-get-roles-list";
import { RoleAudienceTypes } from "@wso2is/admin.roles.v2/constants/role-constants";
import { BasicRoleInterface } from "@wso2is/admin.roles.v2/models/roles";
import { RoleManagementUtils } from "@wso2is/admin.roles.v2/utils/role-management-utils";
import { useUsersList } from "@wso2is/admin.users.v1/api";
import { UserBasicInterface } from "@wso2is/admin.users.v1/models/user";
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
    ApiApplicationPicDtoInterface,
    DEFAULT_ROWS_PER_PAGE,
    MatrixChangeItemInterface,
    MatrixDiffStatus,
    MatrixMapping,
    Position,
    Role,
    UamActionResponseApiInterface,
    UamApprovalLogApiInterface,
    UamRequestDetailApiInterface,
    UamRequestSummaryApiInterface,
    buildRequestMatrices,
    changesToMatrixUpdates,
    clampPage,
    computeMatrixChanges,
    computeSlaDueDate,
    createUamRequestApi,
    extractUamApiError,
    filterPositionsBySearch,
    getCellDiff,
    getPositionDisplayName,
    mapApiPositions,
    matrixFromApiResponse,
    mergePositions,
    patchUamRequestMatrixApi,
    performUamActionApi,
    truncatePositionLabel,
    uamRequestCsv,
    useConfiguredUamPics,
    useUamMatrix,
    useUamPositions,
    useUamRequestDetail,
    useUamRequests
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
    pic: ApiApplicationPicDtoInterface;
}

const approvalTime: Intl.DateTimeFormat = new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta"
});

const statusChipColor = (status: string): "default" | "warning" | "success" | "error" =>
    status === "Approved"
        ? "success"
        : status === "Pending"
            ? "warning"
            : status === "Returned"
                ? "error"
                : "default";

const formatApprovalAction = (entry: UamApprovalLogApiInterface): string => {
    if (entry.action === "SAVE_DRAFT") {
        return "Simpan draft";
    }
    if (entry.action === "SUBMIT") {
        return "Submit ke AO 1";
    }
    if (entry.action === "RESUBMIT") {
        return "Resubmit ke AO 1";
    }
    if (entry.action === "REVISE") {
        return entry.stepOrder === 0
            ? "Revisi Matriks (Drafter UAM)"
            : `Revisi Matriks (AO ${entry.stepOrder})`;
    }
    if (entry.action === "APPROVE") {
        return entry.toStatus === "Approved"
            ? `Final Approve (AO ${entry.stepOrder})`
            : `Approve (AO ${entry.stepOrder} → AO ${entry.stepOrder + 1})`;
    }
    if (entry.action === "RETURN") {
        const target: string =
            entry.returnedToStep === 0 ? "Drafter UAM" : `AO ${entry.returnedToStep ?? entry.stepOrder - 1}`;

        return `Return (AO ${entry.returnedFromStep ?? entry.stepOrder} → ${target})`;
    }

    return entry.action;
};

const UAMPage: FunctionComponent = (): ReactElement => {
    const currentUserId: string = useSelector((state: AppState) => state.profile.profileInfo.id) || "";

    const [ appId, setAppId ] = useState<string>("");
    const [ requestId, setRequestId ] = useState<string>("");
    const [ creatingMatrix, setCreatingMatrix ] = useState<boolean>(false);
    const [ requestName, setRequestName ] = useState<string>("");
    const [ draftMatrix, setDraftMatrix ] = useState<MatrixMapping>({});
    const [ editingMatrix, setEditingMatrix ] = useState<MatrixMapping | null>(null);
    const [ positionSearch, setPositionSearch ] = useState<string>("");
    const deferredPositionSearch: string = useDeferredValue(positionSearch);
    const [ historyPage, setHistoryPage ] = useState<number>(0);
    const [ historyRowsPerPage, setHistoryRowsPerPage ] = useState<number>(DEFAULT_ROWS_PER_PAGE);
    const [ matrixPage, setMatrixPage ] = useState<number>(0);
    const [ matrixRowsPerPage, setMatrixRowsPerPage ] = useState<number>(DEFAULT_ROWS_PER_PAGE);
    const [ remarks, setRemarks ] = useState<string>("");
    const [ notice, setNotice ] = useState<string>("");
    const [ actionError, setActionError ] = useState<string>("");
    const [ submitting, setSubmitting ] = useState<boolean>(false);

    const { data: applicationList, isLoading: isApplicationListLoading } = useApplicationList(
        "advancedConfigurations,templateId,clientId,issuer",
        100,
        0,
        undefined,
        true,
        true
    );

    const {
        data: configuredPicsResponse,
        isLoading: isConfiguredPicsLoading,
        error: configuredPicsError,
        mutate: mutateConfiguredPics
    } = useConfiguredUamPics(true);

    const { data: usersListData } = useUsersList(100, 1, null, "userName,name", null, null);

    const userLabels: Record<string, string> = useMemo((): Record<string, string> => {
        const map: Record<string, string> = {};
        const list: UserBasicInterface[] = Array.isArray(usersListData?.Resources) ? usersListData.Resources : [];

        for (const u of list) {
            if (!u?.id) {
                continue;
            }
            map[u.id] =
                RoleManagementUtils.getNameToDisplayOfUser(u)
                || RoleManagementUtils.getUserUsername(u)
                || u.userName;
        }

        return map;
    }, [ usersListData ]);

    const resolveUserLabel = (userId?: string | null): string =>
        !userId ? "Belum ditetapkan" : userLabels[userId] || userId;

    // Filter strictly to applications configured for UAM in PostgreSQL (application_pic_config)
    const configuredApps: ConfiguredUAMAppInterface[] = useMemo((): ConfiguredUAMAppInterface[] => {
        const apps: ApplicationListItemInterface[] = applicationList?.applications ?? [];
        const picItems: ApiApplicationPicDtoInterface[] = configuredPicsResponse?.items ?? [];
        const picByAppId: Map<string, ApiApplicationPicDtoInterface> = new Map(
            picItems.map((pic: ApiApplicationPicDtoInterface): [string, ApiApplicationPicDtoInterface] => [
                pic.applicationId,
                pic
            ])
        );
        const result: ConfiguredUAMAppInterface[] = [];

        for (const item of apps) {
            if (!item.id) {
                continue;
            }
            const pic: ApiApplicationPicDtoInterface | undefined = picByAppId.get(item.id);

            if (pic && pic.drafterUAM && pic.aoSteps.length > 0) {
                result.push({
                    description: item.description ?? "",
                    id: item.id,
                    name: item.name,
                    pic
                });
            }
        }

        return result;
    }, [ applicationList, configuredPicsResponse ]);

    const selectedApp: ConfiguredUAMAppInterface | undefined = configuredApps.find(
        (entry: ConfiguredUAMAppInterface): boolean => entry.id === appId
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

    // Single Source of Truth for X-axis columns: strictly live WSO2IS roles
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
    }, [ allowedAudience, appDetail, appId, appRolesData, isRolesLoading ]);

    const {
        data: positionsResponse,
        error: positionsError,
        isLoading: isPositionsLoading,
        mutate: mutatePositions
    } = useUamPositions(Boolean(selectedApp));

    const {
        data: matrixResponse,
        error: matrixError,
        isLoading: isMatrixLoading,
        mutate: mutateMatrix
    } = useUamMatrix(appId, Boolean(selectedApp));

    const {
        data: requestsResponse,
        error: requestsError,
        isLoading: isRequestsLoading,
        mutate: mutateRequests
    } = useUamRequests(appId, Boolean(selectedApp));

    const {
        data: activeRequest,
        error: activeRequestError,
        isLoading: isActiveRequestLoading,
        mutate: mutateActiveRequest
    } = useUamRequestDetail(requestId, Boolean(selectedApp && requestId));

    const livePositions: Position[] = useMemo(
        (): Position[] => (positionsError ? [] : mapApiPositions(positionsResponse?.items)),
        [ positionsError, positionsResponse ]
    );

    const activeBaselineMatrix: MatrixMapping = useMemo(
        (): MatrixMapping => matrixFromApiResponse(matrixResponse),
        [ matrixResponse ]
    );

    const appRequests: UamRequestSummaryApiInterface[] = requestsResponse?.items ?? [];

    const safeHistoryPage: number = clampPage(historyPage, appRequests.length, historyRowsPerPage);
    const paginatedHistoryRequests: UamRequestSummaryApiInterface[] = useMemo(
        (): UamRequestSummaryApiInterface[] =>
            appRequests.slice(
                safeHistoryPage * historyRowsPerPage,
                (safeHistoryPage + 1) * historyRowsPerPage
            ),
        [ appRequests, historyRowsPerPage, safeHistoryPage ]
    );

    const isCurrentUserDrafter: boolean = Boolean(
        selectedApp && currentUserId && selectedApp.pic.drafterUAM === currentUserId
    );
    const currentUserAoStep: number = useMemo((): number => {
        if (!selectedApp || !currentUserId) {
            return 0;
        }
        const matchedStep = selectedApp.pic.aoSteps.find(
            (step: { stepOrder: number; userId: string }): boolean => step.userId === currentUserId
        );

        return matchedStep ? matchedStep.stepOrder : 0;
    }, [ currentUserId, selectedApp ]);

    const currentUserRoleLabel: string = isCurrentUserDrafter
        ? "Drafter UAM"
        : currentUserAoStep > 0
            ? `AO ${currentUserAoStep}`
            : "Viewer";

    const detailRoles: Role[] = useMemo((): Role[] => {
        const merged: Role[] = [ ...liveRoles ];
        const seen: Set<string> = new Set(liveRoles.map((r: Role): string => r.id));

        for (const item of activeRequest?.items ?? []) {
            if (item.roleId && !seen.has(item.roleId)) {
                seen.add(item.roleId);
                merged.push({ id: item.roleId, name: item.roleNameSnapshot || item.roleId });
            }
        }

        return merged;
    }, [ activeRequest?.items, liveRoles ]);

    const detailPositions: Position[] = useMemo((): Position[] => {
        const snapshotPositions: Position[] = (activeRequest?.items ?? [])
            .filter((item): boolean => Boolean(item.positionShortName))
            .map(
                (item): Position => ({
                    id: item.positionShortName,
                    name: item.positionShortName,
                    positionShortName: item.positionShortName
                })
            );

        return mergePositions(livePositions, snapshotPositions);
    }, [ activeRequest?.items, livePositions ]);

    const requestMatrices: { baselineMatrix: MatrixMapping; proposedMatrix: MatrixMapping } = useMemo(
        (): { baselineMatrix: MatrixMapping; proposedMatrix: MatrixMapping } =>
            buildRequestMatrices(activeBaselineMatrix, activeRequest),
        [ activeBaselineMatrix, activeRequest ]
    );

    const canEditActiveRequest: boolean = Boolean(activeRequest?.canEditMatrix);
    const allowedActions: string[] = activeRequest?.allowedActions ?? [];
    const canDrafterResubmit: boolean =
        allowedActions.includes("SUBMIT") || allowedActions.includes("RESUBMIT");
    const canAOAct: boolean = allowedActions.includes("APPROVE") || allowedActions.includes("RETURN");

    useEffect((): void => {
        if (activeRequest && activeRequest.canEditMatrix) {
            setEditingMatrix(JSON.parse(JSON.stringify(requestMatrices.proposedMatrix)) as MatrixMapping);
        } else {
            setEditingMatrix(null);
        }
    }, [ activeRequest?.id, activeRequest?.updatedAt, activeRequest?.canEditMatrix, requestMatrices.proposedMatrix ]);

    const displayedRequestMatrix: MatrixMapping = useMemo(
        (): MatrixMapping =>
            canEditActiveRequest && editingMatrix ? editingMatrix : requestMatrices.proposedMatrix,
        [ canEditActiveRequest, editingMatrix, requestMatrices.proposedMatrix ]
    );

    const unsavedRevisionChanges: MatrixChangeItemInterface[] = useMemo((): MatrixChangeItemInterface[] => {
        if (!activeRequest || !canEditActiveRequest || !editingMatrix) {
            return [];
        }

        return computeMatrixChanges(
            detailPositions,
            detailRoles,
            requestMatrices.proposedMatrix,
            editingMatrix
        );
    }, [ activeRequest, canEditActiveRequest, detailPositions, detailRoles, editingMatrix, requestMatrices.proposedMatrix ]);

    const activePeriod: ActivePeriodInfoInterface | null = selectedApp
        ? getActivePeriodInfo(selectedApp.pic.uamPeriodType)
        : null;

    const activePeriodSla: string = activePeriod
        ? computeSlaDueDate(activePeriod.year, activePeriod.period)
        : computeSlaDueDate(String(new Date().getFullYear()), `Q${Math.ceil((new Date().getMonth() + 1) / 3)}`);

    const hasActivePeriodRequest: boolean = Boolean(
        activePeriod &&
            appRequests.some((entry: UamRequestSummaryApiInterface): boolean =>
                matchesActivePeriod(entry.reviewYear, entry.reviewPeriod, activePeriod)
            )
    );

    const rolesReady: boolean = !isRolesLoading && !rolesError;
    const positionsReady: boolean = !isPositionsLoading && !positionsError;

    const canCreateUamRequest: boolean = Boolean(
        selectedApp
        && isCurrentUserDrafter
        && rolesReady
        && liveRoles.length > 0
        && positionsReady
        && livePositions.length > 0
        && !isMatrixLoading
    );

    const openCreateMatrix = (): void => {
        if (!canCreateUamRequest || !selectedApp) {
            return;
        }
        const periodTag: string = activePeriod ? ` — ${activePeriod.label}` : "";

        setRequestName(`Review Matriks ${selectedApp.name}${periodTag}`);
        setDraftMatrix(JSON.parse(JSON.stringify(activeBaselineMatrix)) as MatrixMapping);
        setPositionSearch("");
        setMatrixPage(0);
        setCreatingMatrix(true);
        setRequestId("");
        setNotice("");
        setActionError("");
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
            const source: MatrixMapping = current ?? requestMatrices.proposedMatrix;

            return {
                ...source,
                [positionId]: {
                    ...(source[positionId] ?? {}),
                    [roleId]: !source[positionId]?.[roleId]
                }
            };
        });
    };

    const saveMatrixRequest = async (submitNow: boolean): Promise<void> => {
        if (
            !selectedApp
            || !isCurrentUserDrafter
            || !requestName.trim()
            || livePositions.length === 0
            || submitting
        ) {
            return;
        }
        const year: string = activePeriod?.year ?? String(new Date().getFullYear());
        const period: string = activePeriod?.period ?? `Q${Math.ceil((new Date().getMonth() + 1) / 3)}`;
        const slaDueDate: string = computeSlaDueDate(year, period);
        const changes: MatrixChangeItemInterface[] = computeMatrixChanges(
            livePositions,
            liveRoles,
            activeBaselineMatrix,
            draftMatrix
        );

        setSubmitting(true);
        setActionError("");
        setNotice("");
        try {
            const created: UamRequestDetailApiInterface = await createUamRequestApi({
                applicationId: selectedApp.id,
                items: changesToMatrixUpdates(changes),
                name: requestName.trim(),
                requestType: changes.length > 0 ? "ACCESS_CHANGE" : "MATRIX_REVIEW",
                reviewPeriod: period,
                reviewYear: year,
                slaDueDate,
                submitImmediately: submitNow
            });

            await mutateRequests();
            setCreatingMatrix(false);
            setRequestId(created.id);
            setPositionSearch("");
            setMatrixPage(0);
            setNotice(
                `Request ${created.requestCode} berhasil ${
                    submitNow ? "diajukan ke AO 1" : "disimpan sebagai Draft"
                } ke database PostgreSQL.`
            );
        } catch (err: unknown) {
            setActionError(extractUamApiError(err, "Gagal menyimpan request UAM ke database."));
        } finally {
            setSubmitting(false);
        }
    };

    const saveActiveMatrixEdits = async (): Promise<void> => {
        if (
            !activeRequest
            || !canEditActiveRequest
            || !editingMatrix
            || unsavedRevisionChanges.length === 0
            || submitting
        ) {
            return;
        }
        setSubmitting(true);
        setActionError("");
        setNotice("");
        try {
            const updated: UamRequestDetailApiInterface = await patchUamRequestMatrixApi(activeRequest.id, {
                matrixUpdates: changesToMatrixUpdates(unsavedRevisionChanges)
            });

            await Promise.all([ mutateActiveRequest(), mutateRequests() ]);
            setNotice(
                `Revisi matriks pada ${updated.requestCode} berhasil disimpan ke database dan dicatat ke riwayat.`
            );
        } catch (err: unknown) {
            setActionError(extractUamApiError(err, "Gagal menyimpan revisi matriks ke database."));
        } finally {
            setSubmitting(false);
        }
    };

    const handleWorkflowAction = async (
        action: "SUBMIT" | "RESUBMIT" | "APPROVE" | "RETURN"
    ): Promise<void> => {
        if (!activeRequest || submitting) {
            return;
        }
        setSubmitting(true);
        setActionError("");
        setNotice("");
        try {
            const res: UamActionResponseApiInterface = await performUamActionApi(activeRequest.id, {
                action,
                matrixUpdates:
                    unsavedRevisionChanges.length > 0
                        ? changesToMatrixUpdates(unsavedRevisionChanges)
                        : undefined,
                remarks: remarks.trim() || undefined
            });

            await Promise.all([
                mutateActiveRequest(),
                mutateRequests(),
                ...(res.baselinePromoted ? [ mutateMatrix() ] : [])
            ]);
            setRemarks("");
            setNotice(
                action === "RETURN"
                    ? `Request ${res.requestCode} dikembalikan dari AO ${res.returnedFromStep} ke ${
                        res.returnedToStep === 0 ? "Drafter UAM" : `AO ${res.returnedToStep}`
                    }.`
                    : res.baselinePromoted
                        ? `Request ${res.requestCode} Final Approved — baseline position_role_matrix diperbarui di database.`
                        : `Status request ${res.requestCode} diperbarui menjadi ${res.status}.`
            );
        } catch (err: unknown) {
            setActionError(extractUamApiError(err, `Gagal memproses aksi ${action} ke database.`));
        } finally {
            setSubmitting(false);
        }
    };

    const downloadCsv = (): void => {
        if (!activeRequest) {
            return;
        }
        const csv: string = uamRequestCsv({
            baselineMatrix: requestMatrices.baselineMatrix,
            matrix: displayedRequestMatrix,
            positions: detailPositions,
            roles: detailRoles
        });
        const url: string = URL.createObjectURL(new Blob([ csv ], { type: "text/csv;charset=utf-8" }));
        const link: HTMLAnchorElement = document.createElement("a");

        link.href = url;
        link.download = `${activeRequest.requestCode}-uam-handover.csv`;
        link.click();
        window.setTimeout((): void => URL.revokeObjectURL(url), 1000);
    };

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
            <Box sx={ { maxWidth: "100%", minWidth: 0, width: "100%" } }>
                <Box sx={ { maxWidth: 360, mb: 2, width: "100%" } }>
                    <TextField
                        fullWidth
                        size="small"
                        placeholder="Cari position..."
                        inputProps={ { "aria-label": "Cari position" } }
                        data-componentid="uam-matrix-position-search"
                        value={ positionSearch }
                        onChange={ (event: ChangeEvent<HTMLInputElement>): void => {
                            setPositionSearch(event.target.value);
                            setMatrixPage(0);
                        } }
                    />
                </Box>
                <MatrixContainer data-componentid="uam-matrix-scroll-container">
                    <Table
                        aria-label="Matriks Position x Role"
                        sx={ {
                            borderCollapse: "separate",
                            borderSpacing: 0,
                            minWidth: "100%",
                            width: "max-content"
                        } }
                    >
                        <TableHead>
                            <TableRow>
                                <StickyPositionHeadCell scope="col">Position</StickyPositionHeadCell>
                                { roles.map(
                                    (role: Role): ReactElement => (
                                        <RoleMatrixHeadCell key={ role.id } align="center" scope="col">
                                            { role.name }
                                        </RoleMatrixHeadCell>
                                    )
                                ) }
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            { paginatedPositions.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={ roles.length + 1 } align="center" sx={ { py: 4 } }>
                                        <Typography variant="body2" color="text.secondary">
                                            { positions.length === 0
                                                ? "Belum ada data position pada tabel hr_user."
                                                : `Tidak ada position yang cocok dengan pencarian "${positionSearch.trim()}".` }
                                        </Typography>
                                    </TableCell>
                                </TableRow>
                            ) : (
                                paginatedPositions.map(
                                    (position: Position): ReactElement => {
                                        const positionLabel: string = getPositionDisplayName(position);
                                        const displayLabel: string = truncatePositionLabel(positionLabel);

                                        return (
                                            <TableRow key={ position.id }>
                                                <StickyPositionBodyCell component="th" scope="row">
                                                    <Tooltip title={ positionLabel } arrow placement="top-start">
                                                        <PositionValueText component="span">
                                                            { displayLabel }
                                                        </PositionValueText>
                                                    </Tooltip>
                                                </StickyPositionBodyCell>
                                                { roles.map(
                                                    (role: Role): ReactElement => {
                                                        const granted: boolean = Boolean(
                                                            matrix[position.id]?.[role.id]
                                                        );
                                                        const diff: MatrixDiffStatus = baselineMatrix
                                                            ? getCellDiff(
                                                                baselineMatrix,
                                                                matrix,
                                                                position.id,
                                                                role.id
                                                            )
                                                            : "UNCHANGED";

                                                        return (
                                                            <RoleMatrixCell
                                                                key={ role.id }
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
                                                                    sx={ {
                                                                        alignItems: "center",
                                                                        display: "inline-flex",
                                                                        flexDirection: "column",
                                                                        gap: 0.5
                                                                    } }
                                                                >
                                                                    <Checkbox
                                                                        checked={ granted }
                                                                        disabled={ !editable || submitting }
                                                                        color={
                                                                            diff === "GRANTED"
                                                                                ? "success"
                                                                                : diff === "REVOKED"
                                                                                    ? "error"
                                                                                    : "primary"
                                                                        }
                                                                        inputProps={ {
                                                                            "aria-label": `${positionLabel} — ${role.name}`
                                                                        } }
                                                                        onChange={
                                                                            editable && onToggle
                                                                                ? (): void =>
                                                                                    onToggle(position.id, role.id)
                                                                                : undefined
                                                                        }
                                                                    />
                                                                    { diff !== "UNCHANGED" && (
                                                                        <Chip
                                                                            size="small"
                                                                            color={
                                                                                diff === "GRANTED"
                                                                                    ? "success"
                                                                                    : "error"
                                                                            }
                                                                            label={
                                                                                diff === "GRANTED"
                                                                                    ? "+ Ditambahkan"
                                                                                    : "− Dicabut"
                                                                            }
                                                                        />
                                                                    ) }
                                                                </Box>
                                                            </RoleMatrixCell>
                                                        );
                                                    }
                                                ) }
                                            </TableRow>
                                        );
                                    }
                                )
                            ) }
                        </TableBody>
                    </Table>
                </MatrixContainer>
                <TablePaginationBar
                    count={ filteredPositions.length }
                    page={ safeMatrixPage }
                    rowsPerPage={ matrixRowsPerPage }
                    data-componentid="uam-matrix-pagination"
                    onPageChange={ setMatrixPage }
                    onRowsPerPageChange={ (nextRows: number): void => {
                        setMatrixRowsPerPage(nextRows);
                        setMatrixPage(0);
                    } }
                />
            </Box>
        );
    };

    return (
        <Content data-componentid="uam-page">
            <Row>
                <Box flexGrow={ 1 }>
                    <Typography variant="h3">User Access Management (UAM)</Typography>
                    <Box sx={ { mt: 0.75 } }>
                        <Hint compact>
                            Kelola pemetaan role per posisi jabatan dan persetujuan hak akses aplikasi.
                        </Hint>
                    </Box>
                </Box>
                { selectedApp && (
                    <Chip
                        color={ isCurrentUserDrafter || currentUserAoStep > 0 ? "primary" : "default" }
                        label={ `Peran Anda: ${currentUserRoleLabel}` }
                        data-componentid="uam-current-actor-chip"
                    />
                ) }
            </Row>

            { notice && (
                <Alert severity="success" onClose={ (): void => setNotice("") }>
                    { notice }
                </Alert>
            ) }

            { actionError && (
                <Alert severity="error" onClose={ (): void => setActionError("") }>
                    { actionError }
                </Alert>
            ) }

            { !selectedApp ? (
                <>
                    <Typography variant="h5" gutterBottom>
                        Daftar Aplikasi ({ configuredApps.length })
                    </Typography>
                    { Boolean(configuredPicsError) && (
                        <Alert
                            severity="error"
                            action={
                                <Button
                                    color="inherit"
                                    size="small"
                                    onClick={ (): void => {
                                        void mutateConfiguredPics();
                                    } }
                                >
                                    Coba Lagi
                                </Button>
                            }
                        >
                            Gagal memuat daftar konfigurasi PIC UAM dari backend API (
                            <code>/api/uam-uar/v1/applications/pic?module=UAM</code>).
                        </Alert>
                    ) }
                    { isApplicationListLoading || isConfiguredPicsLoading ? (
                        <Typography>Memuat daftar aplikasi...</Typography>
                    ) : configuredApps.length === 0 ? (
                        <Alert severity="info">
                            Belum ada aplikasi yang dikonfigurasi untuk UAM di database. Lengkapi penanggung jawab dan
                            periode pada menu <strong>Applications → Detail Aplikasi → Tab UAM UAR</strong> lalu klik{" "}
                            <strong>Simpan</strong>.
                        </Alert>
                    ) : (
                        <Cards>
                            { configuredApps.map(
                                (entry: ConfiguredUAMAppInterface): ReactElement => (
                                    <Panel key={ entry.id }>
                                        <Typography variant="h5">{ entry.name }</Typography>
                                        <Typography variant="body2" color="text.secondary" sx={ { mb: 1 } }>
                                            Drafter: { resolveUserLabel(entry.pic.drafterUAM) } ·{ " " }
                                            { entry.pic.aoSteps.length } tahap AO
                                        </Typography>
                                        <Typography
                                            variant="caption"
                                            color="text.secondary"
                                            display="block"
                                            sx={ { mb: 2 } }
                                        >
                                            Tipe Periode: { formatPeriodType(entry.pic.uamPeriodType) }
                                        </Typography>
                                        <Button
                                            variant="contained"
                                            onClick={ (): void => {
                                                setAppId(entry.id);
                                                setRequestId("");
                                                setCreatingMatrix(false);
                                                setPositionSearch("");
                                                setHistoryPage(0);
                                                setMatrixPage(0);
                                                setNotice("");
                                                setActionError("");
                                            } }
                                        >
                                            Buka aplikasi
                                        </Button>
                                    </Panel>
                                )
                            ) }
                        </Cards>
                    ) }
                </>
            ) : (
                <>
                    <Row>
                        <Button
                            onClick={ (): void => {
                                if (creatingMatrix || requestId) {
                                    setCreatingMatrix(false);
                                    setRequestId("");
                                    setRemarks("");
                                    setActionError("");
                                } else {
                                    setAppId("");
                                }
                            } }
                        >
                            ← { creatingMatrix || requestId ? "Kembali ke riwayat UAM" : "Daftar aplikasi UAM" }
                        </Button>
                        <Box flexGrow={ 1 }>
                            <Typography variant="h5">{ selectedApp.name }</Typography>
                            <Typography variant="caption" color="text.secondary">
                                Periode Baku: { formatPeriodType(selectedApp.pic.uamPeriodType) } · Batas Pelaporan
                                SLA: { activePeriodSla }
                            </Typography>
                        </Box>
                        <Chip label={ `${selectedApp.pic.aoSteps.length} Tahap AO` } />
                    </Row>

                    { activePeriod && !isRequestsLoading && !hasActivePeriodRequest && (
                        <Alert
                            severity="info"
                            data-componentid="uam-active-period-alert"
                            action={
                                isCurrentUserDrafter && !creatingMatrix && !requestId && canCreateUamRequest ? (
                                    <Button color="inherit" size="small" onClick={ openCreateMatrix }>
                                        Buat Request { activePeriod.periodKey }
                                    </Button>
                                ) : (
                                    undefined
                                )
                            }
                        >
                            Belum ada pengajuan UAM untuk aplikasi <strong>{ selectedApp.name }</strong> pada{ " " }
                            { activePeriod.periodType === "QUARTERLY" ? "kuartal berjalan" : "bulan berjalan" }{ " " }
                            <strong>{ activePeriod.label }</strong> (SLA pelaporan: <strong>{ activePeriodSla }</strong>
                            ).
                        </Alert>
                    ) }

                    { !creatingMatrix && !requestId && (
                        <Panel data-componentid="uam-history-panel">
                            <Row className="mb-3">
                                <Box flexGrow={ 1 }>
                                    <Typography variant="h5">
                                        Riwayat Pengajuan UAM ({ appRequests.length })
                                    </Typography>
                                    <Box sx={ { mt: 0.5 } }>
                                        <Hint compact>
                                            Pilih pengajuan untuk melihat detail matriks Position × Role, atau buat
                                            pengajuan baru.
                                        </Hint>
                                    </Box>
                                </Box>
                                { isCurrentUserDrafter && (
                                    <Button
                                        variant="contained"
                                        disabled={ !canCreateUamRequest }
                                        onClick={ openCreateMatrix }
                                    >
                                        Buat Request UAM
                                    </Button>
                                ) }
                            </Row>

                            { !isCurrentUserDrafter && (
                                <Alert severity="info" sx={ { mb: 2 } }>
                                    Pembuatan request UAM baru hanya dapat dilakukan oleh Drafter UAM aplikasi ini (
                                    <strong>{ resolveUserLabel(selectedApp.pic.drafterUAM) }</strong>).
                                </Alert>
                            ) }

                            { isRolesLoading && (
                                <Typography color="text.secondary" sx={ { mb: 2 } } data-componentid="uam-roles-loading">
                                    Memuat daftar role aplikasi...
                                </Typography>
                            ) }

                            { Boolean(rolesError) && (
                                <Alert severity="error" sx={ { mb: 2 } } data-componentid="uam-roles-error">
                                    Gagal memuat daftar role aplikasi. Silakan coba muat ulang halaman.
                                </Alert>
                            ) }

                            { !isRolesLoading && !rolesError && liveRoles.length === 0 && (
                                <Alert severity="warning" sx={ { mb: 2 } } data-componentid="uam-empty-roles-alert">
                                    Aplikasi <strong>{ selectedApp.name }</strong> belum memiliki role. Tambahkan atau
                                    asosiasikan role pada menu{" "}
                                    <strong>Applications → Detail Aplikasi → Tab Roles</strong> sebelum membuat request
                                    UAM.
                                </Alert>
                            ) }

                            { isPositionsLoading && (
                                <Typography
                                    color="text.secondary"
                                    sx={ { mb: 2 } }
                                    data-componentid="uam-positions-loading"
                                >
                                    Memuat daftar position dari hr_user...
                                </Typography>
                            ) }

                            { Boolean(positionsError) && (
                                <Alert
                                    severity="error"
                                    sx={ { mb: 2 } }
                                    data-componentid="uam-positions-error"
                                    action={
                                        <Button
                                            color="inherit"
                                            size="small"
                                            onClick={ (): void => {
                                                void mutatePositions();
                                            } }
                                        >
                                            Coba Lagi
                                        </Button>
                                    }
                                >
                                    Gagal memuat daftar position dari backend API (
                                    <code>/api/uam-uar/v1/uam/positions</code>). Pastikan server WSO2IS &amp; database
                                    PostgreSQL aktif.
                                </Alert>
                            ) }

                            { positionsReady && livePositions.length === 0 && (
                                <Alert severity="info" sx={ { mb: 2 } } data-componentid="uam-empty-positions-alert">
                                    Belum ada data <code>position_short_name</code> pada tabel <code>hr_user</code>.
                                    Pastikan data master HR sudah terisi sebelum membuat request UAM.
                                </Alert>
                            ) }

                            { Boolean(requestsError) && (
                                <Alert
                                    severity="error"
                                    sx={ { mb: 2 } }
                                    action={
                                        <Button
                                            color="inherit"
                                            size="small"
                                            onClick={ (): void => {
                                                void mutateRequests();
                                            } }
                                        >
                                            Coba Lagi
                                        </Button>
                                    }
                                >
                                    Gagal memuat riwayat pengajuan UAM dari database.
                                </Alert>
                            ) }

                            { isRequestsLoading ? (
                                <Typography color="text.secondary">Memuat riwayat pengajuan UAM...</Typography>
                            ) : appRequests.length === 0 ? (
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
                                                { paginatedHistoryRequests.map(
                                                    (entry: UamRequestSummaryApiInterface): ReactElement => (
                                                        <TableRow key={ entry.id }>
                                                            <TableCell>
                                                                <Typography fontWeight={ 600 }>
                                                                    { entry.requestCode }
                                                                </Typography>
                                                                <Typography variant="caption" color="text.secondary">
                                                                    { entry.name }
                                                                </Typography>
                                                            </TableCell>
                                                            <TableCell>
                                                                { entry.reviewPeriod } { entry.reviewYear }
                                                            </TableCell>
                                                            <TableCell>{ entry.slaDueDate }</TableCell>
                                                            <TableCell>
                                                                { entry.status === "Approved"
                                                                    ? "Final Approved"
                                                                    : entry.currentStepOrder === 0
                                                                        ? "Drafter UAM"
                                                                        : `AO ${entry.currentStepOrder} / ${entry.totalSteps}` }
                                                                { entry.returnedFromStep !== null
                                                                    && entry.returnedFromStep !== undefined && (
                                                                    <Typography
                                                                        variant="caption"
                                                                        color="error"
                                                                        display="block"
                                                                    >
                                                                        Return: AO { entry.returnedFromStep } →{ " " }
                                                                        { entry.returnedToStep === 0
                                                                            ? "Drafter UAM"
                                                                            : `AO ${entry.returnedToStep}` }
                                                                    </Typography>
                                                                ) }
                                                            </TableCell>
                                                            <TableCell>
                                                                <Chip
                                                                    size="small"
                                                                    color={ statusChipColor(entry.status) }
                                                                    label={ entry.status }
                                                                />
                                                            </TableCell>
                                                            <TableCell>
                                                                <Button
                                                                    size="small"
                                                                    onClick={ (): void => {
                                                                        setRequestId(entry.id);
                                                                        setPositionSearch("");
                                                                        setMatrixPage(0);
                                                                        setActionError("");
                                                                    } }
                                                                >
                                                                    Lihat detail
                                                                </Button>
                                                            </TableCell>
                                                        </TableRow>
                                                    )
                                                ) }
                                            </TableBody>
                                        </Table>
                                    </CompactTableContainer>
                                    <TablePaginationBar
                                        count={ appRequests.length }
                                        page={ safeHistoryPage }
                                        rowsPerPage={ historyRowsPerPage }
                                        data-componentid="uam-history-pagination"
                                        onPageChange={ setHistoryPage }
                                        onRowsPerPageChange={ (nextRows: number): void => {
                                            setHistoryRowsPerPage(nextRows);
                                            setHistoryPage(0);
                                        } }
                                    />
                                </>
                            ) }
                        </Panel>
                    ) }

                    { creatingMatrix && (
                        <Panel data-componentid="uam-create-request-panel">
                            <Typography variant="h5" gutterBottom>
                                Buat Request UAM
                            </Typography>
                            <Box sx={ { maxWidth: 560, mt: 1 } }>
                                <TextField
                                    fullWidth
                                    required
                                    label="Nama request"
                                    value={ requestName }
                                    disabled={ submitting }
                                    onChange={ (event: ChangeEvent<HTMLInputElement>): void =>
                                        setRequestName(event.target.value)
                                    }
                                />
                            </Box>
                            <Box sx={ { my: 2.5 } }>
                                { isPositionsLoading || isMatrixLoading ? (
                                    <Typography color="text.secondary" data-componentid="uam-create-positions-loading">
                                        Memuat daftar position &amp; baseline matriks...
                                    </Typography>
                                ) : positionsError || matrixError ? (
                                    <Alert
                                        severity="error"
                                        data-componentid="uam-create-positions-error"
                                        action={
                                            <Button
                                                color="inherit"
                                                size="small"
                                                onClick={ (): void => {
                                                    void mutatePositions();
                                                    void mutateMatrix();
                                                } }
                                            >
                                                Coba Lagi
                                            </Button>
                                        }
                                    >
                                        Gagal memuat daftar position atau baseline matriks dari database.
                                    </Alert>
                                ) : livePositions.length === 0 ? (
                                    <Alert severity="info" data-componentid="uam-create-positions-empty">
                                        Belum ada data <code>position_short_name</code> pada tabel{ " " }
                                        <code>hr_user</code>.
                                    </Alert>
                                ) : (
                                    renderMatrixTable(
                                        liveRoles,
                                        livePositions,
                                        draftMatrix,
                                        true,
                                        activeBaselineMatrix,
                                        toggleDraftMatrixCell
                                    )
                                ) }
                            </Box>
                            <Row>
                                <Button
                                    variant="outlined"
                                    disabled={
                                        !requestName.trim()
                                        || isPositionsLoading
                                        || livePositions.length === 0
                                        || submitting
                                    }
                                    onClick={ (): void => {
                                        void saveMatrixRequest(false);
                                    } }
                                >
                                    { submitting ? "Menyimpan..." : "Simpan Draft" }
                                </Button>
                                <Button
                                    variant="contained"
                                    disabled={
                                        !requestName.trim()
                                        || isPositionsLoading
                                        || livePositions.length === 0
                                        || submitting
                                    }
                                    onClick={ (): void => {
                                        void saveMatrixRequest(true);
                                    } }
                                >
                                    { submitting ? "Mengirim..." : "Submit ke AO 1" }
                                </Button>
                            </Row>
                        </Panel>
                    ) }

                    { Boolean(requestId) && isActiveRequestLoading && (
                        <Panel>
                            <Typography color="text.secondary">Memuat detail request UAM dari database...</Typography>
                        </Panel>
                    ) }

                    { Boolean(requestId) && Boolean(activeRequestError) && (
                        <Alert
                            severity="error"
                            action={
                                <Button
                                    color="inherit"
                                    size="small"
                                    onClick={ (): void => {
                                        void mutateActiveRequest();
                                    } }
                                >
                                    Coba Lagi
                                </Button>
                            }
                        >
                            Gagal memuat detail request UAM dari database.
                        </Alert>
                    ) }

                    { activeRequest && (
                        <>
                            <Panel>
                                <Row>
                                    <Box flexGrow={ 1 }>
                                        <Typography variant="h5">{ activeRequest.requestCode }</Typography>
                                        <Typography variant="body2" color="text.secondary">
                                            { activeRequest.name } · Periode { activeRequest.reviewPeriod }{ " " }
                                            { activeRequest.reviewYear } · SLA: { activeRequest.slaDueDate }
                                        </Typography>
                                    </Box>
                                    <Chip
                                        color={ statusChipColor(activeRequest.status) }
                                        label={ `${activeRequest.status} (${
                                            activeRequest.status === "Approved"
                                                ? "Final — Handover IT Telin"
                                                : activeRequest.currentStepOrder === 0
                                                    ? "Di Drafter UAM"
                                                    : `Di AO ${activeRequest.currentStepOrder}/${activeRequest.totalSteps}`
                                        })` }
                                    />
                                    <Button variant="outlined" onClick={ downloadCsv }>
                                        Download CSV
                                    </Button>
                                </Row>
                                { activeRequest.returnedFromStep !== null
                                    && activeRequest.returnedFromStep !== undefined && (
                                    <Alert severity="warning" sx={ { mt: 2 } }>
                                        Return berjenjang dari <strong>AO { activeRequest.returnedFromStep }</strong> ke
                                        { " " }
                                        <strong>
                                            { activeRequest.returnedToStep === 0
                                                ? "Drafter UAM"
                                                : `AO ${activeRequest.returnedToStep}` }
                                        </strong>
                                        . Tinjau catatan pada Riwayat Approval sebelum meneruskan kembali.
                                    </Alert>
                                ) }
                            </Panel>

                            <Panel data-componentid="uam-request-matrix-snapshot">
                                <Typography variant="h5" sx={ { mb: 2 } }>
                                    Matriks Position × Role
                                </Typography>
                                { isPositionsLoading && (
                                    <Typography
                                        color="text.secondary"
                                        sx={ { mb: 2 } }
                                        data-componentid="uam-detail-positions-loading"
                                    >
                                        Memuat daftar position terbaru dari hr_user...
                                    </Typography>
                                ) }
                                { Boolean(positionsError) && (
                                    <Alert
                                        severity="warning"
                                        sx={ { mb: 2 } }
                                        data-componentid="uam-detail-positions-error"
                                        action={
                                            <Button
                                                color="inherit"
                                                size="small"
                                                onClick={ (): void => {
                                                    void mutatePositions();
                                                } }
                                            >
                                                Coba Lagi
                                            </Button>
                                        }
                                    >
                                        Gagal memuat master position terbaru dari <code>hr_user</code>; menampilkan
                                        position yang tersimpan pada request ini.
                                    </Alert>
                                ) }
                                { renderMatrixTable(
                                    detailRoles,
                                    detailPositions,
                                    displayedRequestMatrix,
                                    canEditActiveRequest,
                                    requestMatrices.baselineMatrix,
                                    toggleActiveRequestCell
                                ) }
                                { canEditActiveRequest && unsavedRevisionChanges.length > 0 && (
                                    <Row sx={ { mt: 2 } }>
                                        <Box flexGrow={ 1 } />
                                        <Button
                                            variant="outlined"
                                            size="small"
                                            disabled={ submitting }
                                            onClick={ (): void =>
                                                setEditingMatrix(
                                                    JSON.parse(
                                                        JSON.stringify(requestMatrices.proposedMatrix)
                                                    ) as MatrixMapping
                                                )
                                            }
                                        >
                                            Batalkan Revisi
                                        </Button>
                                        <Button
                                            variant="contained"
                                            size="small"
                                            disabled={ submitting }
                                            onClick={ (): void => {
                                                void saveActiveMatrixEdits();
                                            } }
                                        >
                                            Simpan Perubahan Matriks ({ unsavedRevisionChanges.length })
                                        </Button>
                                    </Row>
                                ) }
                            </Panel>

                            { canDrafterResubmit && (
                                <Panel>
                                    <Row>
                                        <TextField
                                            fullWidth
                                            size="small"
                                            label="Catatan Drafter (opsional)"
                                            value={ remarks }
                                            disabled={ submitting }
                                            onChange={ (event: ChangeEvent<HTMLInputElement>): void =>
                                                setRemarks(event.target.value)
                                            }
                                        />
                                        <Button
                                            variant="contained"
                                            disabled={ submitting }
                                            onClick={ (): void => {
                                                void handleWorkflowAction(
                                                    activeRequest.status === "Returned" ? "RESUBMIT" : "SUBMIT"
                                                );
                                            } }
                                        >
                                            { activeRequest.status === "Returned"
                                                ? "Resubmit ke AO 1"
                                                : "Submit ke AO 1" }
                                        </Button>
                                    </Row>
                                </Panel>
                            ) }

                            { canAOAct && (
                                <Panel>
                                    <Typography variant="subtitle1" fontWeight={ 600 } sx={ { mb: 1 } }>
                                        Tindakan { currentUserRoleLabel }
                                    </Typography>
                                    <Row>
                                        <TextField
                                            fullWidth
                                            size="small"
                                            label="Catatan AO (wajib diisi untuk Return)"
                                            value={ remarks }
                                            disabled={ submitting }
                                            onChange={ (event: ChangeEvent<HTMLInputElement>): void =>
                                                setRemarks(event.target.value)
                                            }
                                        />
                                        <Button
                                            variant="outlined"
                                            disabled={ !remarks.trim() || submitting }
                                            onClick={ (): void => {
                                                void handleWorkflowAction("RETURN");
                                            } }
                                        >
                                            Return ke{ " " }
                                            { activeRequest.currentStepOrder === 1
                                                ? "Drafter UAM"
                                                : `AO ${activeRequest.currentStepOrder - 1}` }
                                        </Button>
                                        <Button
                                            variant="contained"
                                            disabled={ submitting }
                                            onClick={ (): void => {
                                                void handleWorkflowAction("APPROVE");
                                            } }
                                        >
                                            { activeRequest.currentStepOrder >= activeRequest.totalSteps
                                                ? "Final Approve"
                                                : `Approve → AO ${activeRequest.currentStepOrder + 1}` }
                                        </Button>
                                    </Row>
                                </Panel>
                            ) }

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
                                            { activeRequest.history.map(
                                                (entry: UamApprovalLogApiInterface): ReactElement => (
                                                    <TableRow key={ entry.id }>
                                                        <TableCell>
                                                            { approvalTime.format(new Date(entry.actedAt)) }
                                                        </TableCell>
                                                        <TableCell>
                                                            { resolveUserLabel(entry.actorUserId) }
                                                        </TableCell>
                                                        <TableCell>{ formatApprovalAction(entry) }</TableCell>
                                                        <TableCell>
                                                            { entry.fromStatus
                                                                ? `${entry.fromStatus} → ${entry.toStatus}`
                                                                : entry.toStatus }
                                                        </TableCell>
                                                        <TableCell>{ entry.remarks || "—" }</TableCell>
                                                    </TableRow>
                                                )
                                            ) }
                                        </TableBody>
                                    </Table>
                                </CompactTableContainer>
                            </Panel>
                        </>
                    ) }
                </>
            ) }
        </Content>
    );
};

export default UAMPage;
