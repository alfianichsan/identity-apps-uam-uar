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
    PICAssignment,
    formatPeriodType,
    isUAMConfigured,
    isUARConfigured,
    picStorageKey,
    readPICAssignment
} from "@wso2is/admin.applications.v1/components/settings/application-pic-model";
import { ApplicationListItemInterface } from "@wso2is/admin.applications.v1/models/application";
import { AppState } from "@wso2is/admin.core.v1/store";
import { Hint } from "@wso2is/react-components";
import React, { ChangeEvent, FunctionComponent, ReactElement, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import {
    AppComplianceSummaryInterface,
    RequestSummary,
    csvForRequests,
    isOverdue,
    loadLiveGovernanceSummaries,
    readWidgetPreferences,
    writeWidgetPreferences
} from "./model";

const WIDGETS: { label: string; match: (r: RequestSummary) => boolean }[] = [
    { label: "Pengajuan UAM Saya", match: (r: RequestSummary): boolean => r.process === "UAM" },
    { label: "Persetujuan UAM", match: (r: RequestSummary): boolean => r.process === "UAM" && r.status === "Pending" },
    { label: "Pengajuan UAR Saya", match: (r: RequestSummary): boolean => r.process === "UAR" },
    { label: "Persetujuan UAR", match: (r: RequestSummary): boolean => r.process === "UAR" && r.status === "Pending" },
    { label: "Draft Request", match: (r: RequestSummary): boolean => r.status === "Draft" },
    { label: "Request Dikembalikan", match: (r: RequestSummary): boolean => r.status === "Returned" },
    { label: "Disetujui", match: (r: RequestSummary): boolean => r.status === "Approved" },
    { label: "Request Lewat Jatuh Tempo", match: isOverdue }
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
    const tenantDomain: string = useSelector((state: AppState) => state.auth.tenantDomain);
    const consoleBasePath: string = window.location.pathname.replace(/\/(uam|uar|executive-summary)(\/.*)?$/, "");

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

    const configuredApps = useMemo(() => {
        const apps: ApplicationListItemInterface[] = applicationList?.applications ?? [];
        const result: { id: string; name: string; pic: PICAssignment }[] = [];

        for (const app of apps) {
            if (!app.id) {
                continue;
            }
            try {
                const key: string = picStorageKey(tenantDomain, app.id, `${consoleBasePath}/applications`);
                const pic: PICAssignment = readPICAssignment(window.localStorage.getItem(key));

                if (isUAMConfigured(pic) || isUARConfigured(pic)) {
                    result.push({ id: app.id, name: app.name, pic });
                }
            } catch {
                // Skip invalid entry
            }
        }

        return result;
    }, [ applicationList, consoleBasePath, tenantDomain ]);

    const { requests, appBreakdown } = useMemo(
        () => loadLiveGovernanceSummaries(configuredApps),
        [ configuredApps ]
    );

    const filteredRequests: RequestSummary[] = processFilter === "All"
        ? requests
        : requests.filter((r: RequestSummary): boolean => r.process === processFilter);

    const detailRows: RequestSummary[] = selectedWidget !== null
        ? filteredRequests.filter(WIDGETS[selectedWidget].match)
        : filteredRequests.filter((r: RequestSummary): boolean => r.applicationId === selectedAppId);

    const updateEnabled = (next: boolean[]): void => {
        setEnabled(next);
        writeWidgetPreferences(next);
    };

    const exportHandoverCsv = (onlyApproved: boolean): void => {
        const rows: RequestSummary[] = onlyApproved
            ? filteredRequests.filter((r: RequestSummary): boolean => r.status === "Approved")
            : filteredRequests;
        const url: string = URL.createObjectURL(
            new Blob([ csvForRequests(rows) ], { type: "text/csv;charset=utf-8" })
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
                            Ringkasan status pengajuan, antrean persetujuan, dan kepatuhan jadwal UAM serta UAR di
                            seluruh aplikasi.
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
                        <MenuItem value="All">Semua (UAM & UAR)</MenuItem>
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
                        disabled={ !filteredRequests.some((r: RequestSummary) => r.status === "Approved") }
                        onClick={ (): void => exportHandoverCsv(true) }
                    >
                        Export Laporan Disetujui
                    </Button>
                </Box>
            </Box>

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
                    <Typography variant="h4">Ringkasan Aktivitas</Typography>
                    <Button variant="outlined" size="small" onClick={ (): void => setCustomize(true) }>
                        Atur Widget
                    </Button>
                </Box>
                <Box sx={ grid }>
                    { WIDGETS.map((widget, index: number) =>
                        enabled[index] ? (
                            <Box
                                key={ widget.label }
                                sx={ { ...panel, borderRadius: 2, display: "flex", flexDirection: "column", minHeight: 116, p: 2 } }
                            >
                                <Typography variant="body2" color="text.secondary">{ widget.label }</Typography>
                                <Box sx={ { alignItems: "flex-end", display: "flex", flexGrow: 1, justifyContent: "space-between", mt: 2 } }>
                                    <Typography variant="h3">{ filteredRequests.filter(widget.match).length }</Typography>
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
                { appBreakdown.length === 0 ? (
                    <Typography color="text.secondary">
                        Belum ada aplikasi yang dikonfigurasi pada Tab UAM UAR.
                    </Typography>
                ) : (
                    <Box sx={ { ...grid, gridTemplateColumns: { lg: "repeat(3,1fr)", sm: "repeat(2,1fr)", xs: "1fr" } } }>
                        { appBreakdown.map((item: AppComplianceSummaryInterface): ReactElement => {
                            const periodSummary: string = item.uamPeriodType && item.uarPeriodType
                                ? `UAM: ${formatPeriodType(item.uamPeriodType)} · UAR: ${formatPeriodType(item.uarPeriodType)}`
                                : item.uamPeriodType
                                    ? formatPeriodType(item.uamPeriodType)
                                    : item.uarPeriodType
                                        ? formatPeriodType(item.uarPeriodType)
                                        : "—";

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
                                        { item.totalRequests } request/campaign tercatat
                                    </Typography>
                                    <Box sx={ { display: "flex", flexWrap: "wrap", gap: 0.75, mb: 1.5 } }>
                                        { item.uamConfigured && (
                                            <Chip
                                                size="small"
                                                color={ item.uamActivePeriodMissing ? "warning" : "success" }
                                                label={
                                                    item.uamActivePeriodMissing
                                                        ? `UAM ${item.uamActiveLabel} Belum Diajukan`
                                                        : "UAM Aktif"
                                                }
                                            />
                                        ) }
                                        { item.uarConfigured && (
                                            <Chip
                                                size="small"
                                                color={ item.uarActivePeriodMissing ? "warning" : "success" }
                                                label={
                                                    item.uarActivePeriodMissing
                                                        ? `UAR ${item.uarActiveLabel} Belum Diajukan`
                                                        : "UAR Aktif"
                                                }
                                            />
                                        ) }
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
                    { WIDGETS.map((widget, index: number): ReactElement => (
                        <Box
                            key={ widget.label }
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
                        : appBreakdown.find((a) => a.applicationId === selectedAppId)?.applicationName }
                </DialogTitle>
                <DialogContent>
                    <Typography variant="caption" color="text.secondary">
                        { detailRows.length } request ditemukan
                    </Typography>
                    { detailRows.map((r: RequestSummary): ReactElement => (
                        <Box key={ r.id } sx={ { borderBottom: "1px solid", borderColor: "divider", py: 1.5 } }>
                            <Typography fontWeight={ 600 }>{ r.name }</Typography>
                            <Typography variant="body2" color="text.secondary">
                                { r.id } · { r.application } · { r.process } · { r.status } · { r.period } { r.year }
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
