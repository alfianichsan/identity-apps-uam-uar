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
import {
    ActivePeriodInfoInterface,
    formatPeriodType,
    getActivePeriodInfo,
    matchesActivePeriod
} from "@wso2is/admin.applications.v1/components/settings/application-pic-model";
import { ApplicationListItemInterface } from "@wso2is/admin.applications.v1/models/application";
import { AppState } from "@wso2is/admin.core.v1/store";
import { RoleManagementUtils } from "@wso2is/admin.roles.v2/utils/role-management-utils";
import { useUsersList } from "@wso2is/admin.users.v1/api";
import { UserBasicInterface } from "@wso2is/admin.users.v1/models/user";
import { IdentifiableComponentInterface } from "@wso2is/core/models";
import { Hint } from "@wso2is/react-components";
import React, { ChangeEvent, FunctionComponent, ReactElement, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import {
    ApiApplicationPicDtoInterface,
    DEFAULT_ROWS_PER_PAGE,
    clampPage,
    computeSlaDueDate
} from "../uam/model";
import { CompactTableContainer } from "../uam/styles";
import TablePaginationBar from "../uam/table-pagination-bar";
import {
    GeneralVariableLoVInterface,
    ItemStatus,
    UarApprovalLogApiInterface,
    UarCampaignSummaryApiInterface,
    UarItemUpdatePayloadInterface,
    UarReviewItemApiInterface,
    createUarCampaignApi,
    extractUarApiError,
    fetchUarCsvApi,
    patchUarItemsApi,
    performUarActionApi,
    useConfiguredUarPics,
    useUarCampaignItems,
    useUarCampaigns,
    useUarFollowUpActionLoV
} from "./model";
import { Cards, Content, Panel, Row } from "./styles";

interface ConfiguredUARAppInterface {
    id: string;
    name: string;
    clientId?: string;
    pic: ApiApplicationPicDtoInterface;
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
    const currentUserId: string = useSelector((state: AppState) => state.profile.profileInfo.id) || "";

    const [ appId, setAppId ] = useState<string>("");
    const [ campaignId, setCampaignId ] = useState<string>("");
    const [ search, setSearch ] = useState<string>("");
    const [ userSearch, setUserSearch ] = useState<string>("");
    const [ accountFilter, setAccountFilter ] = useState<string>("All");
    const [ campaignPage, setCampaignPage ] = useState<number>(0);
    const [ campaignRowsPerPage, setCampaignRowsPerPage ] = useState<number>(DEFAULT_ROWS_PER_PAGE);
    const [ page, setPage ] = useState<number>(0);
    const [ itemRowsPerPage, setItemRowsPerPage ] = useState<number>(DEFAULT_ROWS_PER_PAGE);
    const [ selected, setSelected ] = useState<string[]>([]);
    const [ bulkFollowUpCode, setBulkFollowUpCode ] = useState<string>("");
    const [ draftEdits, setDraftEdits ] = useState<Record<string, UarItemUpdatePayloadInterface>>({});
    const [ draftNde, setDraftNde ] = useState<string>("");
    const [ actionModal, setActionModal ] = useState<"" | "SUBMIT" | "RESUBMIT" | "APPROVE" | "RETURN">("");
    const [ remarks, setRemarks ] = useState<string>("");
    const [ message, setMessage ] = useState<string>("");
    const [ errorMessage, setErrorMessage ] = useState<string>("");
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
    } = useConfiguredUarPics(true);

    const { data: lovResponse } = useUarFollowUpActionLoV(true);
    const { data: usersListData } = useUsersList(100, 1, null, "userName,name", null, null);

    const followUpOptions: GeneralVariableLoVInterface[] = useMemo(
        (): GeneralVariableLoVInterface[] => lovResponse?.items ?? [],
        [ lovResponse ]
    );

    const lovByCode: Map<string, GeneralVariableLoVInterface> = useMemo(
        (): Map<string, GeneralVariableLoVInterface> =>
            new Map(
                followUpOptions.map((opt: GeneralVariableLoVInterface): [string, GeneralVariableLoVInterface] => [
                    opt.variableCode,
                    opt
                ])
            ),
        [ followUpOptions ]
    );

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

    const configuredApps: ConfiguredUARAppInterface[] = useMemo((): ConfiguredUARAppInterface[] => {
        const apps: ApplicationListItemInterface[] = applicationList?.applications ?? [];
        const picItems: ApiApplicationPicDtoInterface[] = configuredPicsResponse?.items ?? [];
        const picByAppId: Map<string, ApiApplicationPicDtoInterface> = new Map(
            picItems.map((pic: ApiApplicationPicDtoInterface): [string, ApiApplicationPicDtoInterface] => [
                pic.applicationId,
                pic
            ])
        );
        const result: ConfiguredUARAppInterface[] = [];

        for (const item of apps) {
            if (!item.id) {
                continue;
            }
            const pic: ApiApplicationPicDtoInterface | undefined = picByAppId.get(item.id);

            if (pic && pic.drafterUAR && pic.bpoSteps.length > 0) {
                result.push({
                    clientId: item.clientId,
                    id: item.id,
                    name: item.name,
                    pic
                });
            }
        }

        return result;
    }, [ applicationList, configuredPicsResponse ]);

    const selectedApp: ConfiguredUARAppInterface | undefined = configuredApps.find(
        (entry: ConfiguredUARAppInterface): boolean => entry.id === appId
    );

    const {
        data: campaignsResponse,
        isLoading: isCampaignsLoading,
        error: campaignsError,
        mutate: mutateCampaigns
    } = useUarCampaigns(appId, Boolean(selectedApp));

    const {
        data: campaignItemsResponse,
        isLoading: isItemsLoading,
        error: itemsError,
        mutate: mutateCampaignItems
    } = useUarCampaignItems(campaignId, Boolean(selectedApp && campaignId));

    const appRequests: UarCampaignSummaryApiInterface[] = campaignsResponse?.items ?? [];
    const activeCampaign: UarCampaignSummaryApiInterface | undefined = campaignItemsResponse?.campaign;
    const rawItems: UarReviewItemApiInterface[] = campaignItemsResponse?.items ?? [];
    const history: UarApprovalLogApiInterface[] = campaignItemsResponse?.history ?? [];

    useEffect((): void => {
        setDraftNde(activeCampaign?.ndeNumber || "");
        setDraftEdits({});
    }, [ activeCampaign?.id, activeCampaign?.updatedAt, activeCampaign?.ndeNumber ]);

    const isCurrentUserDrafter: boolean = Boolean(
        selectedApp && currentUserId && selectedApp.pic.drafterUAR === currentUserId
    );
    const currentUserBpoStep: number = useMemo((): number => {
        if (!selectedApp || !currentUserId) {
            return 0;
        }
        const matched = selectedApp.pic.bpoSteps.find(
            (step: { stepOrder: number; userId: string }): boolean => step.userId === currentUserId
        );

        return matched ? matched.stepOrder : 0;
    }, [ currentUserId, selectedApp ]);

    const currentUserRoleLabel: string = isCurrentUserDrafter
        ? "Drafter UAR"
        : currentUserBpoStep > 0
            ? `BPO ${currentUserBpoStep}`
            : "Viewer";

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
            (entry: UarCampaignSummaryApiInterface): boolean =>
                matchesActivePeriod(entry.reviewYear, entry.reviewPeriod, activePeriod)
        )
    );

    const mergedItems: UarReviewItemApiInterface[] = useMemo(
        (): UarReviewItemApiInterface[] =>
            rawItems.map((item: UarReviewItemApiInterface): UarReviewItemApiInterface => {
                const patch: UarItemUpdatePayloadInterface | undefined = draftEdits[item.id];

                if (!patch) {
                    return item;
                }
                const nextCode: string = patch.followUpActionCode ?? item.followUpActionCode;
                const nextSpec: GeneralVariableLoVInterface | undefined = lovByCode.get(nextCode);

                return {
                    ...item,
                    actionType: patch.actionType ?? item.actionType,
                    followUpActionCode: nextCode,
                    justification: patch.justification ?? item.justification,
                    recommendation: nextSpec?.variableLabel ?? item.recommendation,
                    supportingDocRef: patch.supportingDocRef ?? item.supportingDocRef,
                    supportingDocValidUntil: patch.supportingDocValidUntil ?? item.supportingDocValidUntil,
                    targetRoleName: patch.targetRoleName ?? item.targetRoleName
                };
            }),
        [ draftEdits, lovByCode, rawItems ]
    );

    const eligible: UarReviewItemApiInterface[] = useMemo(
        (): UarReviewItemApiInterface[] => mergedItems.filter((item: UarReviewItemApiInterface): boolean => item.canEditItem),
        [ mergedItems ]
    );

    const canEditCampaign: boolean = Boolean(campaignItemsResponse?.canEditCampaign);
    const editableMetadata: boolean = Boolean(
        isCurrentUserDrafter
        && activeCampaign
        && rawItems.every((item: UarReviewItemApiInterface): boolean => item.currentBpoStep === 0)
    );

    const pendingUpdatesList: UarItemUpdatePayloadInterface[] = useMemo(
        (): UarItemUpdatePayloadInterface[] => Object.values(draftEdits),
        [ draftEdits ]
    );
    const hasPendingMetaChange: boolean = Boolean(
        editableMetadata && activeCampaign && draftNde.trim() !== (activeCampaign.ndeNumber || "").trim()
    );
    const hasPendingChanges: boolean = pendingUpdatesList.length > 0 || hasPendingMetaChange;

    const roleCountByUser: Record<string, number> = useMemo((): Record<string, number> => {
        const counts: Record<string, number> = {};

        for (const item of mergedItems) {
            counts[item.targetUserId] = (counts[item.targetUserId] ?? 0) + 1;
        }

        return counts;
    }, [ mergedItems ]);

    const filteredCampaigns: UarCampaignSummaryApiInterface[] = useMemo(
        (): UarCampaignSummaryApiInterface[] =>
            appRequests.filter((entry: UarCampaignSummaryApiInterface): boolean =>
                `${entry.campaignCode} ${entry.name} ${entry.ndeNumber || ""}`
                    .toLowerCase()
                    .includes(search.toLowerCase())
            ),
        [ appRequests, search ]
    );

    const safeCampaignPage: number = clampPage(campaignPage, filteredCampaigns.length, campaignRowsPerPage);
    const paginatedCampaigns: UarCampaignSummaryApiInterface[] = useMemo(
        (): UarCampaignSummaryApiInterface[] =>
            filteredCampaigns.slice(
                safeCampaignPage * campaignRowsPerPage,
                (safeCampaignPage + 1) * campaignRowsPerPage
            ),
        [ campaignRowsPerPage, filteredCampaigns, safeCampaignPage ]
    );

    const filteredItems: UarReviewItemApiInterface[] = useMemo(
        (): UarReviewItemApiInterface[] =>
            mergedItems.filter((item: UarReviewItemApiInterface): boolean =>
                `${item.user} ${item.email} ${item.role} ${item.unit || ""} ${item.nik || ""}`
                    .toLowerCase()
                    .includes(userSearch.toLowerCase()) &&
                (accountFilter === "All" || item.status === accountFilter)
            ),
        [ accountFilter, mergedItems, userSearch ]
    );

    const safeItemPage: number = clampPage(page, filteredItems.length, itemRowsPerPage);
    const visibleItems: UarReviewItemApiInterface[] = filteredItems.slice(
        safeItemPage * itemRowsPerPage,
        (safeItemPage + 1) * itemRowsPerPage
    );

    const startCreate = async (): Promise<void> => {
        if (!selectedApp || !isCurrentUserDrafter || submitting) {
            return;
        }
        const year: string = activePeriod?.year ?? String(new Date().getFullYear());
        const period: string = activePeriod?.period ?? String(new Date().getMonth() + 1).padStart(2, "0");
        const slaDueDate: string = computeSlaDueDate(year, period);

        setSubmitting(true);
        setErrorMessage("");
        setMessage("");
        try {
            const created = await createUarCampaignApi({
                applicationId: selectedApp.id,
                clientId: selectedApp.clientId,
                dueDate: slaDueDate,
                name: `Review akses ${selectedApp.name} — ${period} ${year}`,
                reviewPeriod: period,
                reviewYear: year
            });

            await mutateCampaigns();
            setCampaignId(created.id);
            setSelected([]);
            setDraftEdits({});
            setPage(0);
            setMessage(
                `Campaign ${created.campaignCode} disimpan ke PostgreSQL (${created.populatedItemCount} baris User × Role).`
            );
        } catch (err: unknown) {
            setErrorMessage(extractUarApiError(err, "Gagal membuat campaign UAR ke database."));
        } finally {
            setSubmitting(false);
        }
    };

    const patchLocalItem = (itemId: string, patch: Partial<UarItemUpdatePayloadInterface>): void => {
        setDraftEdits((current: Record<string, UarItemUpdatePayloadInterface>): Record<string, UarItemUpdatePayloadInterface> => ({
            ...current,
            [itemId]: {
                ...(current[itemId] ?? { itemId }),
                ...patch,
                itemId
            }
        }));
    };

    const applyBulkFollowUp = (): void => {
        if (!canEditCampaign || !selected.length || !bulkFollowUpCode) {
            return;
        }
        const nextSpec: GeneralVariableLoVInterface | undefined = lovByCode.get(bulkFollowUpCode);

        if (!nextSpec) {
            return;
        }
        const eligibleIds: Set<string> = new Set(eligible.map((i: UarReviewItemApiInterface): string => i.id));
        let count: number = 0;

        setDraftEdits((current: Record<string, UarItemUpdatePayloadInterface>): Record<string, UarItemUpdatePayloadInterface> => {
            const next: Record<string, UarItemUpdatePayloadInterface> = { ...current };

            for (const id of selected) {
                if (!eligibleIds.has(id)) {
                    continue;
                }
                count += 1;
                next[id] = {
                    ...(next[id] ?? { itemId: id }),
                    actionType: nextSpec.extraConfig.directAppUserRemoval ? "DEACTIVATE_APP_USER" : "CERTIFY",
                    followUpActionCode: nextSpec.variableCode,
                    itemId: id
                };
            }

            return next;
        });

        setBulkFollowUpCode("");
        if (count > 0) {
            setMessage(`${count} item diperbarui ke "${nextSpec.variableLabel}". Klik "Simpan Revisi" untuk menyimpan ke database.`);
        }
    };

    const saveRevisions = async (): Promise<void> => {
        if (!activeCampaign || !hasPendingChanges || submitting) {
            return;
        }
        setSubmitting(true);
        setErrorMessage("");
        setMessage("");
        try {
            const res = await patchUarItemsApi(activeCampaign.id, {
                ndeNumber: hasPendingMetaChange ? draftNde.trim() : undefined,
                updates: pendingUpdatesList.length > 0 ? pendingUpdatesList : undefined
            });

            await Promise.all([ mutateCampaignItems(), mutateCampaigns() ]);
            setDraftEdits({});
            setMessage(`Revisi (${res.updatedCount} item) disimpan ke database PostgreSQL dan dicatat ke riwayat.`);
        } catch (err: unknown) {
            setErrorMessage(extractUarApiError(err, "Gagal menyimpan revisi item UAR ke database."));
        } finally {
            setSubmitting(false);
        }
    };

    const confirmAction = async (): Promise<void> => {
        if (!activeCampaign || !actionModal || !selected.length || submitting) {
            return;
        }
        if (actionModal === "RETURN" && !remarks.trim()) {
            setErrorMessage("Catatan alasan wajib diisi saat Return.");

            return;
        }
        setSubmitting(true);
        setErrorMessage("");
        setMessage("");
        try {
            if (hasPendingMetaChange) {
                await patchUarItemsApi(activeCampaign.id, { ndeNumber: draftNde.trim() });
            }
            const res = await performUarActionApi(activeCampaign.id, {
                action: actionModal,
                clientId: selectedApp?.clientId,
                itemIds: selected,
                itemUpdates: pendingUpdatesList.length > 0 ? pendingUpdatesList : undefined,
                remarks: remarks.trim() || undefined
            });

            await Promise.all([ mutateCampaignItems(), mutateCampaigns() ]);
            setDraftEdits({});
            setBulkFollowUpCode("");
            setSelected([]);
            setRemarks("");
            setActionModal("");
            setMessage(
                actionModal === "RETURN"
                    ? `${res.processedCount} item dikembalikan ke ${
                        res.returnedToStep === 0 ? "Drafter UAR" : `BPO ${res.returnedToStep}`
                    }.`
                    : `${res.processedCount} item diproses (${actionModal}) — status campaign: ${res.campaignStatus}.`
            );
        } catch (err: unknown) {
            setErrorMessage(extractUarApiError(err, `Gagal memproses aksi ${actionModal} ke database.`));
            setActionModal("");
        } finally {
            setSubmitting(false);
        }
    };

    const exportCSV = async (): Promise<void> => {
        if (!activeCampaign) {
            return;
        }
        try {
            const csv: string = await fetchUarCsvApi(activeCampaign.id);
            const url: string = URL.createObjectURL(new Blob([ csv ], { type: "text/csv;charset=utf-8" }));
            const link: HTMLAnchorElement = document.createElement("a");

            link.href = url;
            link.download = `${activeCampaign.campaignCode}-uar-handover.csv`;
            link.click();
            window.setTimeout((): void => URL.revokeObjectURL(url), 1000);
        } catch (err: unknown) {
            setErrorMessage(extractUarApiError(err, "Gagal mengunduh CSV handover UAR."));
        }
    };

    const selectedItemsEditableAtStep0: boolean = selected.some((id: string): boolean => {
        const item = mergedItems.find((i: UarReviewItemApiInterface): boolean => i.id === id);

        return Boolean(item && item.currentBpoStep === 0 && item.canEditItem);
    });
    const selectedItemsReturnedToDrafter: boolean = selected.some((id: string): boolean => {
        const item = mergedItems.find((i: UarReviewItemApiInterface): boolean => i.id === id);

        return Boolean(item && item.currentBpoStep === 0 && item.status === "Returned");
    });

    return (
        <Content data-componentid="uar-page">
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
                    <Chip
                        color={ isCurrentUserDrafter || currentUserBpoStep > 0 ? "primary" : "default" }
                        label={ `Peran Anda: ${currentUserRoleLabel}` }
                        data-componentid="uar-current-actor-chip"
                    />
                ) }
            </Row>

            { message && (
                <Alert severity="success" onClose={ (): void => setMessage("") }>
                    { message }
                </Alert>
            ) }

            { errorMessage && (
                <Alert severity="error" onClose={ (): void => setErrorMessage("") }>
                    { errorMessage }
                </Alert>
            ) }

            { !selectedApp ? (
                <>
                    <Typography variant="h5">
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
                            Gagal memuat daftar konfigurasi PIC UAR dari backend API.
                        </Alert>
                    ) }
                    { isApplicationListLoading || isConfiguredPicsLoading ? (
                        <Typography>Memuat daftar aplikasi...</Typography>
                    ) : configuredApps.length === 0 ? (
                        <Alert severity="info">
                            Belum ada aplikasi yang dikonfigurasi untuk UAR di database. Lengkapi penanggung jawab dan
                            periode pada menu <strong>Applications → Detail Aplikasi → Tab UAM UAR</strong> lalu klik{ " " }
                            <strong>Simpan</strong>.
                        </Alert>
                    ) : (
                        <Cards>
                            { configuredApps.map((entry: ConfiguredUARAppInterface): ReactElement => (
                                <Panel key={ entry.id }>
                                    <Typography variant="h5" gutterBottom>{ entry.name }</Typography>
                                    <Typography variant="body2" color="text.secondary" sx={ { mb: 1 } }>
                                        Drafter: { resolveUserLabel(entry.pic.drafterUAR) } ·{ " " }
                                        { entry.pic.bpoSteps.length } tahap BPO
                                    </Typography>
                                    <Typography variant="caption" color="text.secondary" display="block" sx={ { mb: 2 } }>
                                        Tipe Periode: { formatPeriodType(entry.pic.uarPeriodType) }
                                    </Typography>
                                    <Button
                                        variant="contained"
                                        onClick={ (): void => {
                                            setAppId(entry.id);
                                            setCampaignId("");
                                            setSearch("");
                                            setCampaignPage(0);
                                            setPage(0);
                                            setMessage("");
                                            setErrorMessage("");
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
                                if (campaignId) {
                                    setCampaignId("");
                                } else {
                                    setAppId("");
                                }
                                setSelected([]);
                                setDraftEdits({});
                                setMessage("");
                                setErrorMessage("");
                            } }
                        >
                            ← { campaignId ? "Daftar campaign UAR" : "Daftar aplikasi UAR" }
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

                    { activePeriod && !isCampaignsLoading && !hasActivePeriodCampaign && (
                        <Alert
                            severity="info"
                            data-componentid="uar-active-period-alert"
                            action={
                                isCurrentUserDrafter && !campaignId ? (
                                    <Button
                                        color="inherit"
                                        size="small"
                                        disabled={ submitting }
                                        onClick={ (): void => {
                                            void startCreate();
                                        } }
                                    >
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

                    { !campaignId ? (
                        <>
                            <Cards>
                                { ([ "Draft", "Pending", "Returned", "Approved" ] as ItemStatus[]).map(
                                    (status: ItemStatus): ReactElement => (
                                        <Panel key={ status }>
                                            <Typography color="text.secondary">{ status } · campaign</Typography>
                                            <Typography variant="h3">
                                                { appRequests.filter(
                                                    (entry: UarCampaignSummaryApiInterface): boolean =>
                                                        entry.status === status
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
                                    { isCurrentUserDrafter && (
                                        <Button
                                            variant="contained"
                                            disabled={ submitting }
                                            onClick={ (): void => {
                                                void startCreate();
                                            } }
                                        >
                                            { submitting ? "Membuat..." : "Buat Campaign UAR" }
                                        </Button>
                                    ) }
                                </Row>
                                { Boolean(campaignsError) && (
                                    <Alert severity="error" sx={ { mb: 2 } }>
                                        Gagal memuat daftar campaign UAR dari database.
                                    </Alert>
                                ) }
                                { isCampaignsLoading ? (
                                    <Typography color="text.secondary">Memuat daftar campaign UAR...</Typography>
                                ) : (
                                    <>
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
                                                            (entry: UarCampaignSummaryApiInterface): ReactElement => (
                                                                <TableRow key={ entry.id }>
                                                                    <TableCell>
                                                                        <Typography fontWeight={ 600 }>
                                                                            { entry.campaignCode }
                                                                        </Typography>
                                                                        <Typography variant="caption" color="text.secondary">
                                                                            { entry.name }
                                                                        </Typography>
                                                                    </TableCell>
                                                                    <TableCell>
                                                                        { entry.reviewPeriod } { entry.reviewYear }
                                                                    </TableCell>
                                                                    <TableCell>{ entry.slaDueDate || "—" }</TableCell>
                                                                    <TableCell>{ entry.ndeNumber || "—" }</TableCell>
                                                                    <TableCell>{ entry.itemCounts.total }</TableCell>
                                                                    <TableCell>
                                                                        <Chip
                                                                            size="small"
                                                                            color={ statusColor(entry.status) }
                                                                            label={ entry.status }
                                                                        />
                                                                    </TableCell>
                                                                    <TableCell>
                                                                        <Button
                                                                            size="small"
                                                                            onClick={ (): void => {
                                                                                setCampaignId(entry.id);
                                                                                setSelected([]);
                                                                                setBulkFollowUpCode("");
                                                                                setDraftEdits({});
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
                                                Belum ada campaign UAR di database.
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
                                    </>
                                ) }
                            </Panel>
                        </>
                    ) : isItemsLoading ? (
                        <Panel>
                            <Typography color="text.secondary">Memuat detail campaign UAR dari database...</Typography>
                        </Panel>
                    ) : itemsError || !activeCampaign ? (
                        <Alert severity="error">Gagal memuat detail campaign UAR dari database.</Alert>
                    ) : (
                        <>
                            <Panel>
                                <Row className="mb-2">
                                    <Box flexGrow={ 1 }>
                                        <Typography variant="h5">{ activeCampaign.name }</Typography>
                                        <Typography color="text.secondary">
                                            { activeCampaign.campaignCode } · { activeCampaign.reviewPeriod }{ " " }
                                            { activeCampaign.reviewYear } · SLA: { activeCampaign.slaDueDate || "—" } ·
                                            NDE: { activeCampaign.ndeNumber || "—" }
                                        </Typography>
                                    </Box>
                                    <Chip
                                        color={ statusColor(activeCampaign.status) }
                                        label={ activeCampaign.status }
                                    />
                                    <Button
                                        variant="outlined"
                                        onClick={ (): void => {
                                            void exportCSV();
                                        } }
                                    >
                                        Download CSV
                                    </Button>
                                </Row>
                                <Row sx={ { mt: 1.5 } }>
                                    <TextField
                                        size="small"
                                        label="Nomor NDE Campaign"
                                        placeholder="Contoh: NDE-088/IAM/2026"
                                        value={ draftNde }
                                        disabled={ !editableMetadata || submitting }
                                        onChange={ (event: ChangeEvent<HTMLInputElement>): void =>
                                            setDraftNde(event.target.value)
                                        }
                                    />
                                    <Chip label={ `Draft: ${activeCampaign.itemCounts.draft}` } />
                                    <Chip label={ `Pending: ${activeCampaign.itemCounts.pending}` } />
                                    <Chip label={ `Returned: ${activeCampaign.itemCounts.returned}` } />
                                    <Chip label={ `Approved: ${activeCampaign.itemCounts.approved}` } />
                                </Row>
                            </Panel>

                            <Panel>
                                <Row>
                                    <Box flexGrow={ 1 }>
                                        <Typography variant="h5">
                                            Item Review Akses Pengguna (1 Baris per User × Role)
                                        </Typography>
                                        <Box sx={ { mt: 0.5 } }>
                                            <Hint compact>
                                                Opsi Tindak Lanjut dimuat dinamis dari m_general_variable (9 opsi resmi
                                                Bahasa Inggris).
                                            </Hint>
                                        </Box>
                                    </Box>
                                    <Typography variant="body2">
                                        { selected.length } dipilih · { eligible.length } dapat diproses oleh{ " " }
                                        { currentUserRoleLabel }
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
                                                                    ? eligible.map((i: UarReviewItemApiInterface) => i.id)
                                                                    : []
                                                            )
                                                        }
                                                    />
                                                </TableCell>
                                                <TableCell>Pengguna</TableCell>
                                                <TableCell>Role &amp; Position</TableCell>
                                                <TableCell>Kategori &amp; Status</TableCell>
                                                <TableCell>Tindak Lanjut UAR</TableCell>
                                                <TableCell>Dokumen Pendukung / Role Tujuan</TableCell>
                                                <TableCell>Justifikasi</TableCell>
                                                <TableCell>Step &amp; Status</TableCell>
                                            </TableRow>
                                        </TableHead>
                                        <TableBody>
                                            { visibleItems.map((item: UarReviewItemApiInterface): ReactElement => {
                                                const spec: GeneralVariableLoVInterface | undefined = lovByCode.get(
                                                    item.followUpActionCode
                                                );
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
                                                                disabled={ !item.canEditItem }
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
                                                                { item.nik ? `NIK ${item.nik} · ` : "" }
                                                                { item.email }
                                                                { item.unit ? ` · ${item.unit}` : "" }
                                                            </Typography>
                                                        </TableCell>
                                                        <TableCell>
                                                            <Typography fontWeight={ 600 }>{ item.role }</Typography>
                                                            <Typography variant="caption" color="text.secondary">
                                                                { item.position || "—" }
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
                                                                value={ item.followUpActionCode }
                                                                disabled={ !item.canEditItem || submitting }
                                                                onChange={ (event: ChangeEvent<HTMLInputElement>): void => {
                                                                    const val: string = event.target.value;
                                                                    const nextSpec = lovByCode.get(val);

                                                                    patchLocalItem(item.id, {
                                                                        actionType: nextSpec?.extraConfig.directAppUserRemoval
                                                                            ? "DEACTIVATE_APP_USER"
                                                                            : "CERTIFY",
                                                                        followUpActionCode: val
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
                                                                        disabled={ !item.canEditItem || submitting }
                                                                        onChange={ (
                                                                            event: ChangeEvent<HTMLInputElement>
                                                                        ): void =>
                                                                            patchLocalItem(item.id, {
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
                                                                        disabled={ !item.canEditItem || submitting }
                                                                        onChange={ (
                                                                            event: ChangeEvent<HTMLInputElement>
                                                                        ): void =>
                                                                            patchLocalItem(item.id, {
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
                                                                        disabled={ !item.canEditItem || submitting }
                                                                        onChange={ (
                                                                            event: ChangeEvent<HTMLInputElement>
                                                                        ): void =>
                                                                            patchLocalItem(item.id, {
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
                                                                value={ item.justification || "" }
                                                                disabled={ !item.canEditItem || submitting }
                                                                onChange={ (event: ChangeEvent<HTMLInputElement>): void =>
                                                                    patchLocalItem(item.id, {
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
                                                                            : `BPO ${item.currentBpoStep}/${activeCampaign.totalBpoSteps}`
                                                                })` }
                                                            />
                                                            { item.returnedFromStep !== null
                                                                && item.returnedFromStep !== undefined && (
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
                                { !mergedItems.length && (
                                    <Typography sx={ { py: 2 } } color="text.secondary">
                                        Belum ada item User × Role terpopulasi untuk campaign ini.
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
                                        disabled={ !canEditCampaign || !selected.length || submitting }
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
                                        disabled={ !canEditCampaign || !selected.length || !bulkFollowUpCode || submitting }
                                        onClick={ applyBulkFollowUp }
                                    >
                                        Terapkan
                                    </Button>
                                    <Button
                                        variant="outlined"
                                        disabled={ !hasPendingChanges || submitting }
                                        onClick={ (): void => {
                                            void saveRevisions();
                                        } }
                                    >
                                        Simpan Revisi
                                    </Button>
                                    <Box flexGrow={ 1 } />
                                    { isCurrentUserDrafter && selectedItemsEditableAtStep0 ? (
                                        <Button
                                            variant="contained"
                                            disabled={ !selected.length || submitting }
                                            onClick={ (): void => {
                                                setRemarks("");
                                                setActionModal(selectedItemsReturnedToDrafter ? "RESUBMIT" : "SUBMIT");
                                            } }
                                        >
                                            { selectedItemsReturnedToDrafter ? "Resubmit ke BPO 1" : "Submit ke BPO 1" }
                                        </Button>
                                    ) : currentUserBpoStep > 0 ? (
                                        <>
                                            <Button
                                                variant="outlined"
                                                disabled={ !canEditCampaign || !selected.length || submitting }
                                                onClick={ (): void => {
                                                    setRemarks("");
                                                    setActionModal("RETURN");
                                                } }
                                            >
                                                Return ke{ " " }
                                                { currentUserBpoStep === 1
                                                    ? "Drafter UAR"
                                                    : `BPO ${currentUserBpoStep - 1}` }
                                            </Button>
                                            <Button
                                                variant="contained"
                                                disabled={ !canEditCampaign || !selected.length || submitting }
                                                onClick={ (): void => {
                                                    setRemarks("");
                                                    setActionModal("APPROVE");
                                                } }
                                            >
                                                { currentUserBpoStep >= activeCampaign.totalBpoSteps
                                                    ? "Final Approve"
                                                    : `Approve → BPO ${currentUserBpoStep + 1}` }
                                            </Button>
                                        </>
                                    ) : null }
                                </Row>
                            </Panel>

                            <Panel>
                                <Typography variant="h5" gutterBottom>Riwayat Tindakan UAR</Typography>
                                { !history.length ? (
                                    <Typography color="text.secondary">Belum ada tindakan.</Typography>
                                ) : (
                                    history.map((entry: UarApprovalLogApiInterface): ReactElement => (
                                        <Box
                                            key={ entry.id }
                                            sx={ { borderBottom: "1px solid", borderColor: "divider", py: 1.5 } }
                                        >
                                            <Typography fontWeight={ 600 }>
                                                { entry.action } · { resolveUserLabel(entry.actorUserId) } ·{ " " }
                                                { new Date(entry.actedAt).toLocaleString("id-ID", {
                                                    timeZone: "Asia/Jakarta"
                                                }) }{ " " }
                                                WIB
                                            </Typography>
                                            <Typography variant="body2" color="text.secondary">
                                                { entry.remarks || "Tanpa catatan" } · { entry.affectedItemIds.length }{ " " }
                                                item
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
                                currentUserBpoStep === 1 ? "Drafter UAR" : `BPO ${currentUserBpoStep - 1}`
                            }.`
                            : actionModal === "APPROVE"
                                ? currentUserBpoStep >= (activeCampaign?.totalBpoSteps ?? 1)
                                    ? "Final Approve menyelesaikan sertifikasi item sebagai dasar eksekusi manual tim IT Telin."
                                    : `Item terpilih akan diteruskan ke BPO ${currentUserBpoStep + 1}.`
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
                        disabled={ (actionModal === "RETURN" && !remarks.trim()) || submitting }
                        onClick={ (): void => {
                            void confirmAction();
                        } }
                    >
                        { submitting ? "Memproses..." : `Konfirmasi ${actionModal}` }
                    </Button>
                </DialogActions>
            </Dialog>
        </Content>
    );
};

export default UARPage;
