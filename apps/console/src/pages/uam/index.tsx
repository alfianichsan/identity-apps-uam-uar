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
import React, { ChangeEvent, FunctionComponent, ReactElement, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import {
    AppUserMappingInterface,
    ApprovalEvent,
    DirectUserActionType,
    MatrixChangeItemInterface,
    MatrixDiffStatus,
    MatrixMapping,
    Position,
    Role,
    UAMAppBaselineInterface,
    UAMRequest,
    UAMStoreInterface,
    applyUAMAction,
    computeMatrixChanges,
    ensureAppBaseline,
    getCellDiff,
    readUAMStore,
    uamRequestCsv,
    writeUAMStore
} from "./model";
import { Cards, Content, Panel, Row } from "./styles";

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
    status === "Approved"
        ? "success"
        : status === "Pending"
            ? "warning"
            : status === "Returned"
                ? "error"
                : "default";

const UAMPage: FunctionComponent = (): ReactElement => {
    const tenantDomain: string = useSelector((state: AppState) => state.auth.tenantDomain);
    const consoleBasePath: string = window.location.pathname.replace(/\/(uam|uar|executive-summary)(\/.*)?$/, "");

    const [ store, setStore ] = useState<UAMStoreInterface>(readUAMStore);
    const [ appId, setAppId ] = useState<string>("");
    const [ actorKey, setActorKey ] = useState<string>("DRAFTER:0");
    const [ requestId, setRequestId ] = useState<string>("");
    const [ creatingMatrix, setCreatingMatrix ] = useState<boolean>(false);
    const [ requestName, setRequestName ] = useState<string>("");
    const [ draftMatrix, setDraftMatrix ] = useState<MatrixMapping>({});
    const [ remarks, setRemarks ] = useState<string>("");
    const [ notice, setNotice ] = useState<string>("");
    const [ userActionTarget, setUserActionTarget ] = useState<AppUserMappingInterface | null>(null);
    const [ userActionEffectiveDate, setUserActionEffectiveDate ] = useState<string>(
        new Date().toISOString().slice(0, 10)
    );
    const [ userActionReason, setUserActionReason ] = useState<string>("");

    const { data: applicationList, isLoading: isApplicationListLoading } = useApplicationList(
        "advancedConfigurations,templateId,clientId,issuer",
        100,
        0,
        undefined,
        true,
        true
    );

    const {
        data: appDetail,
        isLoading: isAppDetailLoading,
        error: appDetailError
    } = useGetApplication(appId, Boolean(appId));

    const allowedAudience: RoleAudienceTypes =
        appDetail?.associatedRoles?.allowedAudience ?? RoleAudienceTypes.APPLICATION;

    const shouldFetchAppAudienceRoles: boolean =
        Boolean(appId) && !isAppDetailLoading && allowedAudience === RoleAudienceTypes.APPLICATION;

    const {
        data: appRolesData,
        isLoading: isAppRolesLoading,
        error: appRolesError
    } = useGetRolesList(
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
    }, [ allowedAudience, appDetail, appId, appRolesData, isRolesLoading ]);

    // FR-03 / FRS-M3-01: Filter strictly to applications configured for UAM in Tab UAM UAR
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
                // Skip malformed localStorage entry
            }
        }

        return result;
    }, [ applicationList, consoleBasePath, tenantDomain ]);

    const selectedApp: ConfiguredUAMAppInterface | undefined = configuredApps.find(
        (entry: ConfiguredUAMAppInterface): boolean => entry.id === appId
    );

    const persistStore = (updater: (current: UAMStoreInterface) => UAMStoreInterface): void => {
        setStore((current: UAMStoreInterface): UAMStoreInterface => {
            const next: UAMStoreInterface = updater(current);

            writeUAMStore(next);

            return next;
        });
    };

    useEffect((): void => {
        if (!selectedApp || isRolesLoading || Boolean(rolesError)) {
            return;
        }
        persistStore((current: UAMStoreInterface): UAMStoreInterface => {
            const synced: UAMAppBaselineInterface = ensureAppBaseline(current, selectedApp.id, liveRoles);

            if (current.baselines[selectedApp.id] === synced) {
                return current;
            }

            return {
                ...current,
                baselines: { ...current.baselines, [selectedApp.id]: synced }
            };
        });
    }, [ isRolesLoading, liveRoles, rolesError, selectedApp?.id ]);

    const actorOptions: ActorOptionInterface[] = useMemo((): ActorOptionInterface[] => {
        if (!selectedApp) {
            return [ { key: "DRAFTER:0", label: "Drafter UAM", role: "DRAFTER_UAM", step: 0 } ];
        }
        const { pic } = selectedApp;

        return [
            {
                key: "DRAFTER:0",
                label: `Drafter UAM · ${picUserLabel(pic.drafterUAM, pic.users)}`,
                role: "DRAFTER_UAM",
                step: 0
            },
            ...pic.aoSteps.map((step: ApprovalStep, idx: number): ActorOptionInterface => ({
                key: `AO:${idx + 1}`,
                label: `AO ${idx + 1} · ${picUserLabel(step.userId, pic.users)}`,
                role: "AO",
                step: idx + 1
            }))
        ];
    }, [ selectedApp ]);

    const activeActor: ActorOptionInterface = actorOptions.find(
        (option: ActorOptionInterface): boolean => option.key === actorKey
    ) ?? actorOptions[0];

    const baseline: UAMAppBaselineInterface | undefined = selectedApp
        ? ensureAppBaseline(store, selectedApp.id, isRolesLoading || Boolean(rolesError) ? undefined : liveRoles)
        : undefined;

    const appRequests: UAMRequest[] = useMemo(
        (): UAMRequest[] =>
            store.requests.filter((entry: UAMRequest): boolean => entry.applicationId === appId),
        [ appId, store.requests ]
    );

    const activeRequest: UAMRequest | undefined = appRequests.find(
        (entry: UAMRequest): boolean => entry.id === requestId
    );

    const activePeriod: ActivePeriodInfoInterface | null = selectedApp
        ? getActivePeriodInfo(selectedApp.pic.uamPeriodType)
        : null;

    const hasActivePeriodRequest: boolean = Boolean(
        activePeriod &&
        appRequests.some(
            (entry: UAMRequest): boolean =>
                matchesActivePeriod(entry.reviewYear, entry.reviewPeriod, activePeriod)
        )
    );

    const openCreateMatrix = (): void => {
        if (!selectedApp || !baseline || isRolesLoading || liveRoles.length === 0) {
            return;
        }
        const periodTag: string = activePeriod ? ` — ${activePeriod.label}` : "";

        setRequestName(`Review Matriks ${selectedApp.name}${periodTag}`);
        setDraftMatrix(JSON.parse(JSON.stringify(baseline.matrix)) as MatrixMapping);
        setCreatingMatrix(true);
        setRequestId("");
        setNotice("");
    };

    const toggleMatrixCell = (positionId: string, roleId: string): void => {
        setDraftMatrix((current: MatrixMapping): MatrixMapping => ({
            ...current,
            [positionId]: {
                ...(current[positionId] ?? {}),
                [roleId]: !current[positionId]?.[roleId]
            }
        }));
    };

    const draftChanges: MatrixChangeItemInterface[] = useMemo((): MatrixChangeItemInterface[] => {
        if (!creatingMatrix || !baseline) {
            return [];
        }

        return computeMatrixChanges(baseline.positions, liveRoles, baseline.matrix, draftMatrix);
    }, [ baseline, creatingMatrix, draftMatrix, liveRoles ]);

    const saveMatrixRequest = (submitNow: boolean): void => {
        if (!selectedApp || !baseline || activeActor.role !== "DRAFTER_UAM" || !requestName.trim()) {
            return;
        }
        const now: string = new Date().toISOString();
        const year: string = activePeriod?.year ?? String(new Date().getFullYear());
        const period: string = activePeriod?.period ?? `Q${Math.ceil((new Date().getMonth() + 1) / 3)}`;
        const id: string = `UAM-${year}-${period}-${String(store.requests.length + 1).padStart(3, "0")}`;
        const baselineSnapshot: MatrixMapping = JSON.parse(JSON.stringify(baseline.matrix)) as MatrixMapping;
        const proposedSnapshot: MatrixMapping = JSON.parse(JSON.stringify(draftMatrix)) as MatrixMapping;
        const changes: MatrixChangeItemInterface[] = computeMatrixChanges(
            baseline.positions,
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
            dueDate: activePeriod?.dueDate,
            history: [ initialEvent ],
            id,
            matrix: proposedSnapshot,
            name: requestName.trim(),
            positions: baseline.positions,
            requestType: "MATRIX_REVIEW",
            returnCount: 0,
            reviewPeriod: period,
            reviewYear: year,
            roles: liveRoles,
            status: submitNow ? "Pending" : "Draft",
            totalSteps: selectedApp.pic.aoSteps.length,
            updatedAt: now
        };

        // Keep baseline matrix unchanged until AO final Approved
        persistStore((current: UAMStoreInterface): UAMStoreInterface => ({
            ...current,
            requests: [ created, ...current.requests ]
        }));
        setCreatingMatrix(false);
        setRequestId(id);
        setNotice(`Request ${id} berhasil ${submitNow ? "diajukan ke AO 1" : "disimpan sebagai Draft"}.`);
    };

    const submitDirectUserStatusRequest = (): void => {
        if (!selectedApp || !baseline || !userActionTarget || !userActionReason.trim()) {
            return;
        }
        const now: string = new Date().toISOString();
        const year: string = activePeriod?.year ?? String(new Date().getFullYear());
        const period: string = activePeriod?.period ?? `Q${Math.ceil((new Date().getMonth() + 1) / 3)}`;
        const actionType: DirectUserActionType = userActionTarget.status === "ACTIVE"
            ? "DEACTIVATE_APP_USER"
            : "ACTIVATE_APP_USER";
        const id: string = `UAM-${year}-${period}-${String(store.requests.length + 1).padStart(3, "0")}`;
        const created: UAMRequest = {
            applicationId: selectedApp.id,
            applicationName: selectedApp.name,
            baselineMatrix: {},
            createdAt: now,
            currentStepOrder: 1,
            dueDate: activePeriod?.dueDate,
            history: [
                {
                    action: "Submit ke AO 1",
                    actor: activeActor.label,
                    actorRole: "DRAFTER_UAM",
                    at: now,
                    remarks: userActionReason.trim(),
                    stepOrder: 0,
                    to: "Pending"
                }
            ],
            id,
            matrix: {},
            name: `${actionType === "DEACTIVATE_APP_USER" ? "Nonaktifkan" : "Aktifkan"} user `
                + `${userActionTarget.displayName} di ${selectedApp.name}`,
            positions: [],
            requestType: "USER_APP_STATUS_CHANGE",
            returnCount: 0,
            reviewPeriod: period,
            reviewYear: year,
            roles: [],
            status: "Pending",
            totalSteps: selectedApp.pic.aoSteps.length,
            updatedAt: now,
            userStatusChange: {
                action: actionType,
                displayName: userActionTarget.displayName,
                effectiveDate: userActionEffectiveDate,
                handoverApplied: false,
                reason: userActionReason.trim(),
                targetUserId: userActionTarget.userId
            }
        };

        persistStore((current: UAMStoreInterface): UAMStoreInterface => ({
            ...current,
            requests: [ created, ...current.requests ]
        }));
        setUserActionTarget(null);
        setUserActionReason("");
        setRequestId(id);
        setNotice(
            `Pengajuan ${id} (${actionType}) dikirim ke AO 1. Position dan Role user tidak diubah.`
        );
    };

    const handleWorkflowAction = (action: "SUBMIT" | "RESUBMIT" | "APPROVE" | "RETURN"): void => {
        if (!activeRequest) {
            return;
        }
        const updated: UAMRequest = applyUAMAction(activeRequest, {
            action,
            actorName: activeActor.label,
            actorRole: activeActor.role,
            actorStep: activeActor.step,
            remarks
        });

        if (updated === activeRequest) {
            return;
        }

        persistStore((current: UAMStoreInterface): UAMStoreInterface => {
            const nextBaselines: Record<string, UAMAppBaselineInterface> =
                updated.status === "Approved" && updated.requestType === "MATRIX_REVIEW" && selectedApp && baseline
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
                requests: current.requests.map((entry: UAMRequest): UAMRequest =>
                    entry.id === updated.id ? updated : entry
                )
            };
        });
        setRemarks("");
        setNotice(
            action === "RETURN"
                ? `Request ${updated.id} dikembalikan dari AO ${updated.returnedFromStep} ke `
                    + `${updated.returnedToStep === 0 ? "Drafter UAM" : `AO ${updated.returnedToStep}`}.`
                : `Status request ${updated.id} diperbarui menjadi ${updated.status}.`
        );
    };

    /** Simulates manual IT Telin execution after Final Approved without touching Position or Role. */
    const applyManualHandoverStatus = (): void => {
        if (!selectedApp || !baseline || !activeRequest?.userStatusChange || activeRequest.status !== "Approved") {
            return;
        }
        const change = activeRequest.userStatusChange;
        const nextUserStatus: "ACTIVE" | "INACTIVE" = change.action === "DEACTIVATE_APP_USER" ? "INACTIVE" : "ACTIVE";
        const now: string = new Date().toISOString();

        persistStore((current: UAMStoreInterface): UAMStoreInterface => {
            const currentBase: UAMAppBaselineInterface = ensureAppBaseline(
                current,
                selectedApp.id,
                isRolesLoading || Boolean(rolesError) ? undefined : liveRoles
            );
            const nextUsers: AppUserMappingInterface[] = currentBase.appUsers.map(
                (user: AppUserMappingInterface): AppUserMappingInterface =>
                    user.userId === change.targetUserId
                        ? {
                            ...user,
                            remarks: `${nextUserStatus} sesuai ${activeRequest.id} (${change.reason})`,
                            status: nextUserStatus,
                            updatedAt: now
                        }
                        : user
            );

            return {
                baselines: {
                    ...current.baselines,
                    [selectedApp.id]: { ...currentBase, appUsers: nextUsers }
                },
                requests: current.requests.map((entry: UAMRequest): UAMRequest =>
                    entry.id === activeRequest.id && entry.userStatusChange
                        ? { ...entry, userStatusChange: { ...entry.userStatusChange, handoverApplied: true } }
                        : entry
                )
            };
        });
        setNotice(
            `Handover manual IT Telin tercatat: status ${change.displayName} di ${selectedApp.name} menjadi `
            + `${nextUserStatus} (Position & Role tetap utuh).`
        );
    };

    const downloadCsv = (target: UAMRequest): void => {
        const url: string = URL.createObjectURL(
            new Blob([ uamRequestCsv(target) ], { type: "text/csv;charset=utf-8" })
        );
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
        baselineMatrix?: MatrixMapping
    ): ReactElement => (
        <TableContainer>
            <Table aria-label="Matriks Position x Role">
                <TableHead>
                    <TableRow>
                        <TableCell scope="col">Position (Sumbu Y)</TableCell>
                        { roles.map((role: Role): ReactElement => (
                            <TableCell key={ role.id } align="center" scope="col">
                                { role.name }
                            </TableCell>
                        )) }
                    </TableRow>
                </TableHead>
                <TableBody>
                    { positions.map((position: Position): ReactElement => (
                        <TableRow key={ position.id }>
                            <TableCell component="th" scope="row">
                                <Box sx={ { alignItems: "center", display: "flex", flexWrap: "wrap", gap: 1 } }>
                                    <Typography fontWeight={ 600 }>{ position.name }</Typography>
                                    { position.userCount !== undefined && (
                                        <Chip
                                            size="small"
                                            variant="outlined"
                                            label={ `${position.userCount} user` }
                                        />
                                    ) }
                                </Box>
                                <Typography variant="caption" color="text.secondary">
                                    { position.id }{ position.unit ? ` · ${position.unit}` : "" }
                                </Typography>
                            </TableCell>
                            { roles.map((role: Role): ReactElement => {
                                const granted: boolean = Boolean(matrix[position.id]?.[role.id]);
                                const diff: MatrixDiffStatus = baselineMatrix
                                    ? getCellDiff(baselineMatrix, matrix, position.id, role.id)
                                    : "UNCHANGED";

                                return (
                                    <TableCell
                                        key={ role.id }
                                        align="center"
                                        sx={
                                            diff === "GRANTED"
                                                ? { bgcolor: "rgba(46, 125, 50, 0.08)" }
                                                : diff === "REVOKED"
                                                    ? { bgcolor: "rgba(211, 47, 47, 0.08)" }
                                                    : undefined
                                        }
                                    >
                                        <Box sx={ { alignItems: "center", display: "inline-flex", flexDirection: "column" } }>
                                            <Checkbox
                                                checked={ granted }
                                                disabled={ !editable }
                                                color={
                                                    diff === "GRANTED"
                                                        ? "success"
                                                        : diff === "REVOKED"
                                                            ? "error"
                                                            : "primary"
                                                }
                                                inputProps={ {
                                                    "aria-label": `${position.name} — ${role.name}`
                                                } }
                                                onChange={
                                                    editable
                                                        ? (): void => toggleMatrixCell(position.id, role.id)
                                                        : undefined
                                                }
                                            />
                                            { diff !== "UNCHANGED" && (
                                                <Chip
                                                    size="small"
                                                    color={ diff === "GRANTED" ? "success" : "error" }
                                                    label={ diff === "GRANTED" ? "Ditambahkan" : "Dicabut" }
                                                />
                                            ) }
                                        </Box>
                                    </TableCell>
                                );
                            }) }
                        </TableRow>
                    )) }
                </TableBody>
            </Table>
        </TableContainer>
    );

    return (
        <Content data-componentid="uam-page">
            <Row>
                <Box flexGrow={ 1 }>
                    <Typography variant="h3">User Access Management (UAM)</Typography>
                    <Typography color="text.secondary" variant="body2">
                        Matriks Position × Role, status user per aplikasi, dan persetujuan berjenjang Application Owner (AO 1..N)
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
                            setCreatingMatrix(false);
                            setRemarks("");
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

            { notice && (
                <Alert severity="success" onClose={ (): void => setNotice("") }>
                    { notice }
                </Alert>
            ) }

            { !selectedApp ? (
                <>
                    <Typography variant="h5" gutterBottom>
                        Aplikasi Terkonfigurasi UAM ({ configuredApps.length })
                    </Typography>
                    { isApplicationListLoading ? (
                        <Typography>Memuat daftar aplikasi WSO2IS...</Typography>
                    ) : configuredApps.length === 0 ? (
                        <Alert severity="info">
                            Belum ada aplikasi yang memiliki konfigurasi UAM aktif. Buka menu{" "}
                            <strong>Applications → Application Detail → Tab UAM UAR</strong> untuk menetapkan Drafter
                            UAM, minimal satu Application Owner (AO), dan Set Waktu UAM terlebih dahulu.
                        </Alert>
                    ) : (
                        <Cards>
                            { configuredApps.map((entry: ConfiguredUAMAppInterface): ReactElement => (
                                <Panel key={ entry.id }>
                                    <Typography variant="h5">{ entry.name }</Typography>
                                    <Typography variant="body2" color="text.secondary" sx={ { mb: 1 } }>
                                        Drafter: { picUserLabel(entry.pic.drafterUAM, entry.pic.users) } ·{ " " }
                                        { entry.pic.aoSteps.length } tahap AO
                                    </Typography>
                                    <Typography variant="caption" color="text.secondary" display="block" sx={ { mb: 2 } }>
                                        Tipe Periode: { formatPeriodType(entry.pic.uamPeriodType) }
                                    </Typography>
                                    <Button
                                        variant="contained"
                                        onClick={ (): void => {
                                            setAppId(entry.id);
                                            setActorKey("DRAFTER:0");
                                            setRequestId("");
                                            setCreatingMatrix(false);
                                            setNotice("");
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
                                if (creatingMatrix || activeRequest) {
                                    setCreatingMatrix(false);
                                    setRequestId("");
                                    setRemarks("");
                                } else {
                                    setAppId("");
                                }
                            } }
                        >
                            ← { creatingMatrix || activeRequest ? "Kembali ke detail aplikasi" : "Daftar aplikasi UAM" }
                        </Button>
                        <Box flexGrow={ 1 }>
                            <Typography variant="h5">{ selectedApp.name }</Typography>
                            <Typography variant="caption" color="text.secondary">
                                Tipe Periode UAM: { formatPeriodType(selectedApp.pic.uamPeriodType) }
                            </Typography>
                        </Box>
                        <Chip label={ `${selectedApp.pic.aoSteps.length} Tahap AO` } />
                    </Row>

                    { /* FR-05 / FRS-M3-02: Alert severity="info" berbasis kalender berjalan (Quarterly / Monthly) */ }
                    { activePeriod && !hasActivePeriodRequest && (
                        <Alert
                            severity="info"
                            data-componentid="uam-active-period-alert"
                            action={
                                activeActor.role === "DRAFTER_UAM"
                                && !creatingMatrix
                                && !activeRequest
                                && !isRolesLoading
                                && liveRoles.length > 0 ? (
                                        <Button color="inherit" size="small" onClick={ openCreateMatrix }>
                                            Buat Request { activePeriod.periodKey }
                                        </Button>
                                    ) : undefined
                            }
                        >
                            Belum ada pengajuan UAM untuk aplikasi <strong>{ selectedApp.name }</strong> pada{ " " }
                            { activePeriod.periodType === "QUARTERLY" ? "kuartal berjalan" : "bulan berjalan" }{ " " }
                            <strong>{ activePeriod.label }</strong>.
                        </Alert>
                    ) }

                    { !creatingMatrix && !activeRequest && baseline && (
                        <>
                            { /* FR-04 / FRS-M3-03: Tabel Matriks X-Y Position x Role */ }
                            <Panel data-componentid="uam-position-role-matrix">
                                <Row className="mb-4">
                                    <Box flexGrow={ 1 }>
                                        <Typography variant="h5">Matriks X-Y: Position × Role</Typography>
                                        <Typography variant="body2" color="text.secondary">
                                            Sumbu Y = Position (HRIS), Sumbu X = Application Roles (WSO2IS).
                                        </Typography>
                                    </Box>
                                    { activeActor.role === "DRAFTER_UAM" && (
                                        <Button
                                            variant="contained"
                                            disabled={ isRolesLoading || liveRoles.length === 0 }
                                            onClick={ openCreateMatrix }
                                        >
                                            Buat Request Matriks UAM
                                        </Button>
                                    ) }
                                </Row>
                                { isRolesLoading ? (
                                    <Typography color="text.secondary" data-componentid="uam-roles-loading">
                                        Memuat daftar Application Roles dari WSO2IS...
                                    </Typography>
                                ) : rolesError ? (
                                    <Alert severity="error" data-componentid="uam-roles-error">
                                        Gagal memuat daftar Role aplikasi dari WSO2IS. Periksa sesi login atau hak akses
                                        API Roles.
                                    </Alert>
                                ) : liveRoles.length === 0 ? (
                                    <Alert severity="warning" data-componentid="uam-empty-roles-alert">
                                        Aplikasi <strong>{ selectedApp.name }</strong> belum memiliki Role di WSO2IS.
                                        Buat atau asosiasikan Role pada menu{ " " }
                                        <strong>Applications → Detail Aplikasi → Tab Roles</strong> terlebih dahulu.
                                    </Alert>
                                ) : (
                                    renderMatrixTable(liveRoles, baseline.positions, baseline.matrix, false)
                                ) }
                            </Panel>

                            { /* FR-06 / FRS-M3-04: Direct User <-> Application Mapping & Direct Deactivation */ }
                            <Panel data-componentid="uam-direct-app-users">
                                <Typography variant="h5" gutterBottom>
                                    Daftar User Aplikasi (Direct User ↔ Application)
                                </Typography>
                                <Typography variant="body2" color="text.secondary" sx={ { mb: 2 } }>
                                    Penonaktifan/pengaktifan user di sini hanya memengaruhi status akses pada aplikasi{ " " }
                                    <strong>{ selectedApp.name }</strong> tanpa mengubah Position maupun Role user.
                                </Typography>
                                <TableContainer>
                                    <Table aria-label="Daftar user aplikasi UAM">
                                        <TableHead>
                                            <TableRow>
                                                <TableCell>Pengguna</TableCell>
                                                <TableCell>Position (Utuh)</TableCell>
                                                <TableCell>Role Aplikasi (Utuh)</TableCell>
                                                <TableCell>Status di Aplikasi</TableCell>
                                                <TableCell>Aksi</TableCell>
                                            </TableRow>
                                        </TableHead>
                                        <TableBody>
                                            { baseline.appUsers.map((user: AppUserMappingInterface): ReactElement => (
                                                <TableRow key={ user.userId }>
                                                    <TableCell>
                                                        <Typography fontWeight={ 600 }>{ user.displayName }</Typography>
                                                        <Typography variant="caption" color="text.secondary">
                                                            NIK { user.nik } · { user.email }
                                                        </Typography>
                                                    </TableCell>
                                                    <TableCell>
                                                        { user.positionName }
                                                        <Typography variant="caption" display="block" color="text.secondary">
                                                            { user.positionCode }
                                                        </Typography>
                                                    </TableCell>
                                                    <TableCell>
                                                        { user.roleIds.length === 0
                                                            ? "—"
                                                            : user.roleIds
                                                                .map((rid: string): string =>
                                                                    liveRoles.find((r: Role) => r.id === rid)?.name
                                                                    || baseline.roles.find((r: Role) => r.id === rid)?.name
                                                                    || rid
                                                                )
                                                                .join(", ") }
                                                    </TableCell>
                                                    <TableCell>
                                                        <Chip
                                                            size="small"
                                                            color={ user.status === "ACTIVE" ? "success" : "default" }
                                                            label={ user.status }
                                                        />
                                                    </TableCell>
                                                    <TableCell>
                                                        <Button
                                                            size="small"
                                                            variant="outlined"
                                                            disabled={ activeActor.role !== "DRAFTER_UAM" }
                                                            onClick={ (): void => {
                                                                setUserActionTarget(user);
                                                                setUserActionReason("");
                                                            } }
                                                        >
                                                            { user.status === "ACTIVE"
                                                                ? "Ajukan Nonaktifkan"
                                                                : "Ajukan Aktifkan" }
                                                        </Button>
                                                    </TableCell>
                                                </TableRow>
                                            )) }
                                        </TableBody>
                                    </Table>
                                </TableContainer>
                            </Panel>

                            { /* Daftar Request UAM */ }
                            <Panel>
                                <Typography variant="h5" gutterBottom>
                                    Daftar Request UAM ({ appRequests.length })
                                </Typography>
                                { appRequests.length === 0 ? (
                                    <Typography color="text.secondary">
                                        Belum ada request UAM untuk aplikasi ini.
                                    </Typography>
                                ) : (
                                    <TableContainer>
                                        <Table aria-label="Daftar request UAM">
                                            <TableHead>
                                                <TableRow>
                                                    <TableCell>Request</TableCell>
                                                    <TableCell>Tipe</TableCell>
                                                    <TableCell>Periode</TableCell>
                                                    <TableCell>Posisi Step</TableCell>
                                                    <TableCell>Status</TableCell>
                                                    <TableCell>Aksi</TableCell>
                                                </TableRow>
                                            </TableHead>
                                            <TableBody>
                                                { appRequests.map((entry: UAMRequest): ReactElement => (
                                                    <TableRow key={ entry.id }>
                                                        <TableCell>
                                                            <Typography fontWeight={ 600 }>{ entry.id }</Typography>
                                                            <Typography variant="caption" color="text.secondary">
                                                                { entry.name }
                                                            </Typography>
                                                        </TableCell>
                                                        <TableCell>
                                                            <Chip size="small" variant="outlined" label={ entry.requestType } />
                                                        </TableCell>
                                                        <TableCell>{ entry.reviewPeriod } { entry.reviewYear }</TableCell>
                                                        <TableCell>
                                                            { entry.status === "Approved"
                                                                ? "Final Approved"
                                                                : entry.currentStepOrder === 0
                                                                    ? "Drafter UAM"
                                                                    : `AO ${entry.currentStepOrder} / ${entry.totalSteps}` }
                                                            { entry.returnedFromStep !== undefined && (
                                                                <Typography variant="caption" color="error" display="block">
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
                                                            <Button size="small" onClick={ (): void => setRequestId(entry.id) }>
                                                                Lihat detail
                                                            </Button>
                                                        </TableCell>
                                                    </TableRow>
                                                )) }
                                            </TableBody>
                                        </Table>
                                    </TableContainer>
                                ) }
                            </Panel>
                        </>
                    ) }

                    { creatingMatrix && baseline && (
                        <Panel>
                            <Typography variant="h5" gutterBottom>Buat Request Matriks UAM</Typography>
                            <TextField
                                fullWidth
                                required
                                margin="normal"
                                label="Nama request"
                                value={ requestName }
                                onChange={ (event: ChangeEvent<HTMLInputElement>): void =>
                                    setRequestName(event.target.value)
                                }
                            />
                            <Box sx={ { my: 2 } }>
                                <Typography variant="body2" color="text.secondary" sx={ { mb: 1 } }>
                                    Centang atau hapus centang pada sel matriks untuk mengatur hak akses Role bagi setiap
                                    Position:
                                </Typography>
                                <Row className="mb-2">
                                    <Chip
                                        size="small"
                                        color="success"
                                        variant="outlined"
                                        label={ `Ditambahkan: ${
                                            draftChanges.filter((c: MatrixChangeItemInterface) => c.action === "GRANT").length
                                        }` }
                                    />
                                    <Chip
                                        size="small"
                                        color="error"
                                        variant="outlined"
                                        label={ `Dicabut: ${
                                            draftChanges.filter((c: MatrixChangeItemInterface) => c.action === "REVOKE").length
                                        }` }
                                    />
                                </Row>
                                { renderMatrixTable(liveRoles, baseline.positions, draftMatrix, true, baseline.matrix) }
                            </Box>
                            <Row>
                                <Button
                                    variant="outlined"
                                    disabled={ !requestName.trim() }
                                    onClick={ (): void => saveMatrixRequest(false) }
                                >
                                    Simpan Draft
                                </Button>
                                <Button
                                    variant="contained"
                                    disabled={ !requestName.trim() }
                                    onClick={ (): void => saveMatrixRequest(true) }
                                >
                                    Submit ke AO 1
                                </Button>
                            </Row>
                        </Panel>
                    ) }

                    { activeRequest && (
                        <>
                            <Panel>
                                <Row>
                                    <Box flexGrow={ 1 }>
                                        <Typography variant="h5">{ activeRequest.id }</Typography>
                                        <Typography variant="body2" color="text.secondary">
                                            { activeRequest.name } · Periode { activeRequest.reviewPeriod }{ " " }
                                            { activeRequest.reviewYear }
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
                                    <Button variant="outlined" onClick={ (): void => downloadCsv(activeRequest) }>
                                        Download CSV (Handover IT Telin)
                                    </Button>
                                </Row>
                                { activeRequest.returnedFromStep !== undefined && (
                                    <Alert severity="warning" sx={ { mt: 2 } }>
                                        Return berjenjang dari <strong>AO { activeRequest.returnedFromStep }</strong> ke{ " " }
                                        <strong>
                                            { activeRequest.returnedToStep === 0
                                                ? "Drafter UAM"
                                                : `AO ${activeRequest.returnedToStep}` }
                                        </strong>
                                        . Tinjau catatan pada Riwayat Approval sebelum meneruskan kembali.
                                    </Alert>
                                ) }
                            </Panel>

                            { activeRequest.requestType === "USER_APP_STATUS_CHANGE" && activeRequest.userStatusChange ? (
                                <Panel>
                                    <Typography variant="h5" gutterBottom>
                                        Detail Direct User ↔ Application Status Change
                                    </Typography>
                                    <Typography>
                                        Target User: <strong>{ activeRequest.userStatusChange.displayName }</strong> ({ activeRequest.userStatusChange.targetUserId })
                                    </Typography>
                                    <Typography>
                                        Aksi: <strong>{ activeRequest.userStatusChange.action }</strong> · Effective Date:{ " " }
                                        <strong>{ activeRequest.userStatusChange.effectiveDate }</strong>
                                    </Typography>
                                    <Typography>Alasan: { activeRequest.userStatusChange.reason }</Typography>
                                    <Typography variant="caption" color="text.secondary" display="block" sx={ { mt: 1 } }>
                                        Jaminan isolasi: position_code = NULL & wso2_role_id = NULL (Position dan Role user tetap utuh).
                                    </Typography>
                                    { activeRequest.status === "Approved" && !activeRequest.userStatusChange.handoverApplied && (
                                        <Box sx={ { mt: 2 } }>
                                            <Button variant="contained" onClick={ applyManualHandoverStatus }>
                                                Catat Eksekusi Manual IT Telin (Terapkan Status di Aplikasi)
                                            </Button>
                                        </Box>
                                    ) }
                                    { activeRequest.userStatusChange.handoverApplied && (
                                        <Alert severity="info" sx={ { mt: 2 } }>
                                            Status user di aplikasi sudah diperbarui (simulasi eksekusi manual IT Telin) dan
                                            akan terbaca pada siklus UAR berikutnya.
                                        </Alert>
                                    ) }
                                </Panel>
                            ) : (
                                <Panel>
                                    <Typography variant="h5" gutterBottom>Snapshot Matriks Position × Role</Typography>
                                    { (() => {
                                        const changes: MatrixChangeItemInterface[] = activeRequest.changeItems
                                            ?? computeMatrixChanges(
                                                activeRequest.positions,
                                                activeRequest.roles,
                                                activeRequest.baselineMatrix,
                                                activeRequest.matrix
                                            );

                                        return changes.length > 0 ? (
                                            <Box sx={ { mb: 2 } }>
                                                <Typography variant="body2" color="text.secondary" sx={ { mb: 1 } }>
                                                    Ringkasan perubahan hak akses terhadap baseline ({ changes.length }):
                                                </Typography>
                                                <Box sx={ { display: "flex", flexWrap: "wrap", gap: 1 } }>
                                                    { changes.map((item: MatrixChangeItemInterface): ReactElement => (
                                                        <Chip
                                                            key={ `${item.positionId}-${item.roleId}` }
                                                            size="small"
                                                            color={ item.action === "GRANT" ? "success" : "error" }
                                                            label={ `${
                                                                item.action === "GRANT" ? "+ Ditambahkan" : "− Dicabut"
                                                            }: ${item.positionName} → ${item.roleName}` }
                                                        />
                                                    )) }
                                                </Box>
                                            </Box>
                                        ) : (
                                            <Typography variant="body2" color="text.secondary" sx={ { mb: 2 } }>
                                                Konfirmasi baseline matriks (tidak ada penambahan/pencabutan role).
                                            </Typography>
                                        );
                                    })() }
                                    { renderMatrixTable(
                                        activeRequest.roles,
                                        activeRequest.positions,
                                        activeRequest.matrix,
                                        false,
                                        activeRequest.baselineMatrix
                                    ) }
                                </Panel>
                            ) }

                            { canDrafterResubmit && (
                                <Panel>
                                    <Row>
                                        <TextField
                                            fullWidth
                                            size="small"
                                            label="Catatan Drafter (opsional)"
                                            value={ remarks }
                                            onChange={ (event: ChangeEvent<HTMLInputElement>): void =>
                                                setRemarks(event.target.value)
                                            }
                                        />
                                        <Button
                                            variant="contained"
                                            onClick={ (): void =>
                                                handleWorkflowAction(
                                                    activeRequest.status === "Returned" ? "RESUBMIT" : "SUBMIT"
                                                )
                                            }
                                        >
                                            { activeRequest.status === "Returned" ? "Resubmit ke AO 1" : "Submit ke AO 1" }
                                        </Button>
                                    </Row>
                                </Panel>
                            ) }

                            { canAOAct && (
                                <Panel>
                                    <Typography variant="subtitle1" fontWeight={ 600 } sx={ { mb: 1 } }>
                                        Tindakan { activeActor.label }
                                    </Typography>
                                    <Row>
                                        <TextField
                                            fullWidth
                                            size="small"
                                            label="Catatan AO (wajib diisi untuk Return)"
                                            value={ remarks }
                                            onChange={ (event: ChangeEvent<HTMLInputElement>): void =>
                                                setRemarks(event.target.value)
                                            }
                                        />
                                        <Button
                                            variant="outlined"
                                            disabled={ !remarks.trim() }
                                            onClick={ (): void => handleWorkflowAction("RETURN") }
                                        >
                                            Return ke { activeActor.step === 1 ? "Drafter UAM" : `AO ${activeActor.step - 1}` }
                                        </Button>
                                        <Button
                                            variant="contained"
                                            onClick={ (): void => handleWorkflowAction("APPROVE") }
                                        >
                                            { activeActor.step >= activeRequest.totalSteps
                                                ? "Final Approve"
                                                : `Approve → AO ${activeActor.step + 1}` }
                                        </Button>
                                    </Row>
                                </Panel>
                            ) }

                            <Panel>
                                <Typography variant="h5" gutterBottom>Riwayat Approval</Typography>
                                <TableContainer>
                                    <Table aria-label="Riwayat approval UAM">
                                        <TableHead>
                                            <TableRow>
                                                <TableCell>Waktu (WIB)</TableCell>
                                                <TableCell>Pelaksana</TableCell>
                                                <TableCell>Aksi</TableCell>
                                                <TableCell>Perubahan Status</TableCell>
                                                <TableCell>Catatan</TableCell>
                                            </TableRow>
                                        </TableHead>
                                        <TableBody>
                                            { activeRequest.history.map((event: ApprovalEvent, idx: number): ReactElement => (
                                                <TableRow key={ `${event.at}-${idx}` }>
                                                    <TableCell>{ approvalTime.format(new Date(event.at)) }</TableCell>
                                                    <TableCell>{ event.actor }</TableCell>
                                                    <TableCell>{ event.action }</TableCell>
                                                    <TableCell>
                                                        { event.from ? `${event.from} → ${event.to}` : event.to }
                                                    </TableCell>
                                                    <TableCell>{ event.remarks || "—" }</TableCell>
                                                </TableRow>
                                            )) }
                                        </TableBody>
                                    </Table>
                                </TableContainer>
                            </Panel>
                        </>
                    ) }
                </>
            ) }

            { /* Modal Direct User Deactivation / Activation (FR-06) */ }
            <Dialog
                open={ Boolean(userActionTarget) }
                onClose={ (): void => setUserActionTarget(null) }
                fullWidth
                maxWidth="sm"
            >
                <DialogTitle>
                    { userActionTarget?.status === "ACTIVE"
                        ? "Ajukan Penonaktifan User di Aplikasi"
                        : "Ajukan Pengaktifan User di Aplikasi" }
                </DialogTitle>
                <DialogContent>
                    <Alert severity="info" sx={ { mb: 2 } }>
                        Aksi ini hanya mengubah status akses langsung <strong>User ↔ Aplikasi</strong> pada{ " " }
                        <strong>{ selectedApp?.name }</strong>. Data <strong>Position</strong> dan <strong>Role</strong>{ " " }
                        milik <strong>{ userActionTarget?.displayName }</strong> tidak akan dihapus atau diubah.
                    </Alert>
                    <TextField
                        fullWidth
                        type="date"
                        margin="normal"
                        label="Tanggal Efektif"
                        InputLabelProps={ { shrink: true } }
                        value={ userActionEffectiveDate }
                        onChange={ (event: ChangeEvent<HTMLInputElement>): void =>
                            setUserActionEffectiveDate(event.target.value)
                        }
                    />
                    <TextField
                        fullWidth
                        required
                        multiline
                        minRows={ 2 }
                        margin="normal"
                        label="Alasan Penonaktifan / Pengaktifan"
                        value={ userActionReason }
                        onChange={ (event: ChangeEvent<HTMLInputElement>): void =>
                            setUserActionReason(event.target.value)
                        }
                    />
                </DialogContent>
                <DialogActions>
                    <Button onClick={ (): void => setUserActionTarget(null) }>Batal</Button>
                    <Button
                        variant="contained"
                        disabled={ !userActionReason.trim() }
                        onClick={ submitDirectUserStatusRequest }
                    >
                        Submit ke AO 1
                    </Button>
                </DialogActions>
            </Dialog>
        </Content>
    );
};

export default UAMPage;
