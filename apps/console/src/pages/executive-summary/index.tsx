import Alert from "@oxygen-ui/react/Alert";
import Box from "@oxygen-ui/react/Box";
import Button from "@oxygen-ui/react/Button";
import Chip from "@oxygen-ui/react/Chip";
import Dialog from "@oxygen-ui/react/Dialog";
import DialogActions from "@oxygen-ui/react/DialogActions";
import DialogContent from "@oxygen-ui/react/DialogContent";
import DialogTitle from "@oxygen-ui/react/DialogTitle";
import MenuItem from "@oxygen-ui/react/MenuItem";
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
import { Hint } from "@wso2is/react-components";
import React, { ChangeEvent, FunctionComponent, ReactElement, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import {
    AppComplianceSummaryInterface,
    DashboardApplicationApiInterface,
    DashboardRequestItemApiInterface,
    DashboardWidgetsApiInterface,
    csvForRequests,
    readWidgetPreferences,
    useDashboardApplications,
    useDashboardSummary,
    writeWidgetPreferences
} from "./model";

interface WidgetSpecInterface {
    key: keyof DashboardWidgetsApiInterface;
    label: string;
    match: (r: DashboardRequestItemApiInterface, userId: string) => boolean;
}

const WIDGETS: WidgetSpecInterface[] = [
    {
        key: "myUamRequests",
        label: "Pengajuan UAM Saya",
        match: (r: DashboardRequestItemApiInterface, userId: string): boolean =>
            r.process === "UAM" && r.drafterUserId === userId
    },
    {
        key: "uamApprovalsPending",
        label: "Persetujuan UAM",
        match: (r: DashboardRequestItemApiInterface): boolean => r.process === "UAM" && r.pendingMyApproval
    },
    {
        key: "myUarRequests",
        label: "Pengajuan UAR Saya",
        match: (r: DashboardRequestItemApiInterface, userId: string): boolean =>
            r.process === "UAR" && r.drafterUserId === userId
    },
    {
        key: "uarApprovalsPending",
        label: "Persetujuan UAR",
        match: (r: DashboardRequestItemApiInterface): boolean => r.process === "UAR" && r.pendingMyApproval
    },
    {
        key: "draft",
        label: "Draft Request",
        match: (r: DashboardRequestItemApiInterface): boolean => r.status === "Draft"
    },
    {
        key: "returned",
        label: "Request Dikembalikan",
        match: (r: DashboardRequestItemApiInterface): boolean => r.status === "Returned"
    },
    {
        key: "approved",
        label: "Disetujui",
        match: (r: DashboardRequestItemApiInterface): boolean => r.status === "Approved"
    },
    {
        key: "overdue",
        label: "Request Lewat Jatuh Tempo",
        match: (r: DashboardRequestItemApiInterface): boolean => r.overdue
    }
];

const panel = {
    bgcolor: "background.paper",
    border: "1px solid",
    borderColor: "divider",
    borderRadius: 3,
    boxShadow: "0 2px 6px rgba(24,32,56,.08)",
    p: { md: 3, xs: 2 }
};

const grid = {
    display: "grid",
    gap: 2,
    gridTemplateColumns: { lg: "repeat(4,1fr)", sm: "repeat(2,1fr)", xs: "1fr" }
};

const ExecutiveSummaryPage: FunctionComponent = (): ReactElement => {
    const currentUserId: string = useSelector((state: AppState) => state.profile.profileInfo.id) || "";

    const [ selectedWidget, setSelectedWidget ] = useState<number | null>(null);
    const [ selectedAppId, setSelectedAppId ] = useState<string | null>(null);
    const [ processFilter, setProcessFilter ] = useState<string>("All");
    const [ customize, setCustomize ] = useState<boolean>(false);
    const [ enabled, setEnabled ] = useState<boolean[]>((): boolean[] => readWidgetPreferences(WIDGETS.length));

    const { data: applicationList } = useApplicationList(
        "advancedConfigurations,templateId,clientId,issuer",
        100,
        0,
        undefined,
        true,
        true
    );

    const {
        data: summaryData,
        isLoading: isSummaryLoading,
        error: summaryError,
        mutate: mutateSummary
    } = useDashboardSummary(processFilter);

    const {
        data: dashboardAppsData,
        isLoading: isAppsLoading,
        error: appsError,
        mutate: mutateApps
    } = useDashboardApplications();

    const appNames: Map<string, string> = useMemo((): Map<string, string> => {
        const map: Map<string, string> = new Map();

        for (const app of applicationList?.applications ?? []) {
            if (app.id) {
                map.set(app.id, app.name);
            }
        }

        return map;
    }, [ applicationList ]);

    const filteredRequests: DashboardRequestItemApiInterface[] = summaryData?.requests ?? [];
    const widgets: DashboardWidgetsApiInterface = summaryData?.widgets ?? {
        approved: 0,
        draft: 0,
        myUamRequests: 0,
        myUarRequests: 0,
        overdue: 0,
        returned: 0,
        uamApprovalsPending: 0,
        uarApprovalsPending: 0
    };

    const appBreakdown: AppComplianceSummaryInterface[] = useMemo((): AppComplianceSummaryInterface[] => {
        const apiApps: DashboardApplicationApiInterface[] = dashboardAppsData?.applications ?? [];

        return apiApps.map((app: DashboardApplicationApiInterface): AppComplianceSummaryInterface => {
            const uamPeriod: ActivePeriodInfoInterface = getActivePeriodInfo(app.uamPeriodType);
            const uarPeriod: ActivePeriodInfoInterface = getActivePeriodInfo(app.uarPeriodType);
            const appReqs: DashboardRequestItemApiInterface[] = filteredRequests.filter(
                (r: DashboardRequestItemApiInterface): boolean => r.applicationId === app.applicationId
            );

            return {
                applicationId: app.applicationId,
                applicationName: appNames.get(app.applicationId) || app.applicationId,
                overdueCount: app.overdueCount,
                pendingApprovals: app.pendingApprovals,
                totalRequests: app.uamTotal + app.uarTotal,
                uamActiveLabel: uamPeriod.label,
                uamActivePeriodMissing: !appReqs.some(
                    (r: DashboardRequestItemApiInterface): boolean =>
                        r.process === "UAM" && matchesActivePeriod(r.reviewYear, r.reviewPeriod, uamPeriod)
                ),
                uamPeriodType: app.uamPeriodType,
                uamTotal: app.uamTotal,
                uarActiveLabel: uarPeriod.label,
                uarActivePeriodMissing: !appReqs.some(
                    (r: DashboardRequestItemApiInterface): boolean =>
                        r.process === "UAR" && matchesActivePeriod(r.reviewYear, r.reviewPeriod, uarPeriod)
                ),
                uarPeriodType: app.uarPeriodType,
                uarTotal: app.uarTotal
            };
        });
    }, [ appNames, dashboardAppsData, filteredRequests ]);

    const detailRows: DashboardRequestItemApiInterface[] = selectedWidget !== null
        ? filteredRequests.filter((r: DashboardRequestItemApiInterface): boolean =>
            WIDGETS[selectedWidget].match(r, currentUserId)
        )
        : filteredRequests.filter((r: DashboardRequestItemApiInterface): boolean => r.applicationId === selectedAppId);

    const updateEnabled = (next: boolean[]): void => {
        setEnabled(next);
        writeWidgetPreferences(next);
    };

    const exportHandoverCsv = (onlyApproved: boolean): void => {
        const rows: DashboardRequestItemApiInterface[] = onlyApproved
            ? filteredRequests.filter((r: DashboardRequestItemApiInterface): boolean => r.status === "Approved")
            : filteredRequests;
        const url: string = URL.createObjectURL(
            new Blob([ csvForRequests(rows, appNames) ], { type: "text/csv;charset=utf-8" })
        );
        const link: HTMLAnchorElement = document.createElement("a");

        link.href = url;
        link.download = onlyApproved ? "iam-telin-approved-handover.csv" : "iam-telin-executive-summary.csv";
        link.click();
        window.setTimeout((): void => URL.revokeObjectURL(url), 1000);
    };

    return (
        <Box sx={ { display: "flex", flexDirection: "column", gap: 3, minHeight: "100%", p: { md: 3, xs: 2 } } }>
            <Box sx={ { alignItems: "center", display: "flex", flexWrap: "wrap", gap: 2, justifyContent: "space-between" } }>
                <Box>
                    <Typography variant="h3">Executive Summary</Typography>
                    <Box sx={ { mt: 0.75 } }>
                        <Hint compact>
                            Ringkasan real-time status pengajuan, antrean persetujuan, dan kepatuhan jadwal UAM serta
                            UAR dari PostgreSQL.
                        </Hint>
                    </Box>
                </Box>
                <Box sx={ { alignItems: "center", display: "flex", flexWrap: "wrap", gap: 1.5 } }>
                    <TextField
                        select
                        size="small"
                        label="Filter Proses"
                        value={ processFilter }
                        onChange={ (event: ChangeEvent<HTMLInputElement>): void => setProcessFilter(event.target.value) }
                    >
                        <MenuItem value="All">Semua (UAM &amp; UAR)</MenuItem>
                        <MenuItem value="UAM">UAM</MenuItem>
                        <MenuItem value="UAR">UAR</MenuItem>
                    </TextField>
                    <Button
                        variant="outlined"
                        size="small"
                        disabled={ filteredRequests.length === 0 }
                        onClick={ (): void => exportHandoverCsv(false) }
                    >
                        Export Ringkasan CSV
                    </Button>
                    <Button
                        variant="contained"
                        size="small"
                        disabled={ !filteredRequests.some((r: DashboardRequestItemApiInterface) => r.status === "Approved") }
                        onClick={ (): void => exportHandoverCsv(true) }
                    >
                        Export Laporan Disetujui
                    </Button>
                </Box>
            </Box>

            { Boolean(summaryError || appsError) && (
                <Alert
                    severity="error"
                    action={
                        <Button
                            color="inherit"
                            size="small"
                            onClick={ (): void => {
                                void mutateSummary();
                                void mutateApps();
                            } }
                        >
                            Coba Lagi
                        </Button>
                    }
                >
                    Gagal memuat ringkasan eksekutif dari backend API (<code>/api/uam-uar/v1/dashboard/*</code>).
                </Alert>
            ) }

            { appBreakdown.some(
                (item: AppComplianceSummaryInterface): boolean =>
                    item.uamActivePeriodMissing || item.uarActivePeriodMissing
            ) && (
                <Alert severity="info">
                    Terdapat aplikasi yang belum memiliki pengajuan UAM atau UAR pada periode jadwal aktif. Periksa kartu
                    aplikasi di bawah untuk detail kepatuhan jadwal.
                </Alert>
            ) }

            <Box sx={ panel }>
                <Box sx={ { alignItems: "center", display: "flex", flexWrap: "wrap", gap: 2, justifyContent: "space-between", mb: 3 } }>
                    <Box>
                        <Typography variant="h4">Ringkasan Aktivitas</Typography>
                        { summaryData && (
                            <Typography variant="caption" color="text.secondary">
                                Penyelesaian: { summaryData.completionPercent }% ({ widgets.approved } /{" "}
                                { summaryData.totalRequests } request)
                            </Typography>
                        ) }
                    </Box>
                    <Button variant="outlined" size="small" onClick={ (): void => setCustomize(true) }>
                        Atur Widget
                    </Button>
                </Box>
                { isSummaryLoading ? (
                    <Typography color="text.secondary">Memuat metrik KPI dari database...</Typography>
                ) : (
                    <Box sx={ grid }>
                        { WIDGETS.map((widget: WidgetSpecInterface, index: number) =>
                            enabled[index] ? (
                                <Box
                                    key={ widget.key }
                                    sx={ { ...panel, borderRadius: 2, display: "flex", flexDirection: "column", minHeight: 116, p: 2 } }
                                >
                                    <Typography variant="body2" color="text.secondary">{ widget.label }</Typography>
                                    <Box sx={ { alignItems: "flex-end", display: "flex", flexGrow: 1, justifyContent: "space-between", mt: 2 } }>
                                        <Typography variant="h3">{ widgets[widget.key] }</Typography>
                                        <Button
                                            size="small"
                                            aria-label={ `Lihat ${widget.label}` }
                                            onClick={ (): void => {
                                                setSelectedAppId(null);
                                                setSelectedWidget(index);
                                            } }
                                        >
                                            Detail ↗
                                        </Button>
                                    </Box>
                                </Box>
                            ) : null
                        ) }
                    </Box>
                ) }
                { !enabled.some(Boolean) && (
                    <Box sx={ { py: 3 } }>
                        <Typography>Semua widget disembunyikan.</Typography>
                        <Button onClick={ (): void => updateEnabled(WIDGETS.map((): boolean => true)) }>
                            Tampilkan semua widget
                        </Button>
                    </Box>
                ) }
            </Box>

            <Box sx={ panel }>
                <Typography variant="h4" sx={ { mb: 0.5 } }>
                    Status Aplikasi ({ appBreakdown.length })
                </Typography>
                <Box sx={ { mb: 2 } }>
                    <Hint compact>
                        Pantau kelengkapan pengajuan UAM dan UAR untuk setiap aplikasi pada periode berjalan.
                    </Hint>
                </Box>
                { isAppsLoading ? (
                    <Typography color="text.secondary">Memuat status aplikasi dari database...</Typography>
                ) : appBreakdown.length === 0 ? (
                    <Typography color="text.secondary">
                        Belum ada aplikasi yang dikonfigurasi pada Tab UAM UAR di database.
                    </Typography>
                ) : (
                    <Box sx={ { ...grid, gridTemplateColumns: { lg: "repeat(3,1fr)", sm: "repeat(2,1fr)", xs: "1fr" } } }>
                        { appBreakdown.map((item: AppComplianceSummaryInterface): ReactElement => {
                            const periodSummary: string = `UAM: ${formatPeriodType(item.uamPeriodType)} · UAR: ${formatPeriodType(item.uarPeriodType)}`;

                            return (
                                <Box key={ item.applicationId } sx={ { ...panel, borderRadius: 2, p: 2 } }>
                                    <Typography variant="h6">{ item.applicationName }</Typography>
                                    <Typography
                                        variant="caption"
                                        color="text.secondary"
                                        display="block"
                                        sx={ { mt: 0.5 } }
                                    >
                                        Tipe Periode: { periodSummary }
                                    </Typography>
                                    <Typography variant="body2" color="text.secondary" sx={ { my: 1 } }>
                                        { item.totalRequests } request/campaign tercatat (UAM: { item.uamTotal } · UAR:{" "}
                                        { item.uarTotal })
                                    </Typography>
                                    <Box sx={ { display: "flex", flexWrap: "wrap", gap: 0.75, mb: 1.5 } }>
                                        <Chip
                                            size="small"
                                            color={ item.uamActivePeriodMissing ? "warning" : "success" }
                                            label={
                                                item.uamActivePeriodMissing
                                                    ? `UAM ${item.uamActiveLabel} Belum Diajukan`
                                                    : "UAM Aktif"
                                            }
                                        />
                                        <Chip
                                            size="small"
                                            color={ item.uarActivePeriodMissing ? "warning" : "success" }
                                            label={
                                                item.uarActivePeriodMissing
                                                    ? `UAR ${item.uarActiveLabel} Belum Diajukan`
                                                    : "UAR Aktif"
                                            }
                                        />
                                    </Box>
                                    <Button
                                        size="small"
                                        onClick={ (): void => {
                                            setSelectedWidget(null);
                                            setSelectedAppId(item.applicationId);
                                        } }
                                    >
                                        Lihat Ringkasan ↗
                                    </Button>
                                </Box>
                            );
                        }) }
                    </Box>
                ) }
            </Box>

            <Dialog open={ customize } onClose={ (): void => setCustomize(false) } fullWidth maxWidth="xs">
                <DialogTitle>Atur Tampilan Widget</DialogTitle>
                <DialogContent>
                    { WIDGETS.map((widget: WidgetSpecInterface, index: number): ReactElement => (
                        <Box
                            key={ widget.key }
                            component="label"
                            sx={ { alignItems: "center", display: "flex", gap: 1, py: 1 } }
                        >
                            <input
                                type="checkbox"
                                checked={ enabled[index] }
                                onChange={ (): void =>
                                    updateEnabled(
                                        enabled.map((val: boolean, pos: number): boolean => (pos === index ? !val : val))
                                    )
                                }
                            />
                            { widget.label }
                        </Box>
                    )) }
                </DialogContent>
                <DialogActions>
                    <Button onClick={ (): void => updateEnabled(WIDGETS.map((): boolean => true)) }>Reset</Button>
                    <Button onClick={ (): void => setCustomize(false) }>Selesai</Button>
                </DialogActions>
            </Dialog>

            <Dialog
                open={ selectedWidget !== null || selectedAppId !== null }
                onClose={ (): void => {
                    setSelectedWidget(null);
                    setSelectedAppId(null);
                } }
                fullWidth
                maxWidth="sm"
            >
                <DialogTitle>
                    { selectedWidget !== null
                        ? WIDGETS[selectedWidget].label
                        : appBreakdown.find((a: AppComplianceSummaryInterface) => a.applicationId === selectedAppId)
                            ?.applicationName }
                </DialogTitle>
                <DialogContent>
                    <Typography variant="caption" color="text.secondary">
                        { detailRows.length } request ditemukan
                    </Typography>
                    { detailRows.map((r: DashboardRequestItemApiInterface): ReactElement => (
                        <Box key={ r.id } sx={ { borderBottom: "1px solid", borderColor: "divider", py: 1.5 } }>
                            <Typography fontWeight={ 600 }>{ r.name }</Typography>
                            <Typography variant="body2" color="text.secondary">
                                { r.code } · { appNames.get(r.applicationId) || r.applicationId } · { r.process } ·{" "}
                                { r.status } · { r.reviewPeriod } { r.reviewYear }
                            </Typography>
                        </Box>
                    )) }
                    { !detailRows.length && <Typography sx={ { mt: 1 } }>Belum ada request.</Typography> }
                </DialogContent>
                <DialogActions>
                    <Button
                        onClick={ (): void => {
                            setSelectedWidget(null);
                            setSelectedAppId(null);
                        } }
                    >
                        Tutup
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
};

export default ExecutiveSummaryPage;
