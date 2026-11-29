/** Executive Summary frontend mockup. No production APIs or permission claims are used. */
import Alert from "@oxygen-ui/react/Alert";
import Box from "@oxygen-ui/react/Box";
import Button from "@oxygen-ui/react/Button";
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
import React, { ChangeEvent, FunctionComponent, ReactElement, useMemo, useState } from "react";
import {
    DEFAULT_FILTERS,
    Filters,
    REQUESTS,
    RequestSummary,
    SNAPSHOT_DATE,
    STATUSES,
    Status,
    activePIC,
    csvForRequests,
    filterRequests,
    isOverdue,
    summarize
} from "./model";
import { Cards, Columns, Content, Panel, Row } from "./styles";

const STATUS_COLORS: Record<Status, string> = {
    Draft: "#64748b",
    Pending: "#b45309",
    Returned: "#c24149",
    Approved: "#15803d"
};
const statusColor = (status: Status): "default" | "warning" | "error" | "success" =>
    status === "Pending" ? "warning" : status === "Returned" ? "error" : status === "Approved" ? "success" : "default";
const StatusBar: FunctionComponent<{ counts: Record<Status, number>; label: string }> = ({ counts, label }) => {
    const total = STATUSES.reduce((sum, status) => sum + counts[status], 0);
    return (
        <Box
            role="img"
            aria-label={`${label}: ${STATUSES.map(status => `${status} ${counts[status]}`).join(", ")}`}
            sx={{
                display: "flex",
                width: "100%",
                minWidth: 140,
                height: 14,
                borderRadius: 1,
                overflow: "hidden",
                bgcolor: "action.hover"
            }}
        >
            {STATUSES.filter(status => counts[status] > 0).map(status => (
                <Box
                    key={status}
                    title={`${status}: ${counts[status]} request`}
                    sx={{ width: `${(100 * counts[status]) / total}%`, bgcolor: STATUS_COLORS[status] }}
                />
            ))}
        </Box>
    );
};
const ExecutiveSummaryPage: FunctionComponent = (): ReactElement => {
    const [filters, setFilters] = useState<Filters>({ ...DEFAULT_FILTERS });
    const [page, setPage] = useState<number>(0);
    const [detail, setDetail] = useState<RequestSummary | null>(null);
    const rows = useMemo(() => filterRequests(REQUESTS, filters), [filters]);
    const summary = useMemo(() => summarize(rows), [rows]);
    const applications = Array.from(new Set(REQUESTS.map(request => request.application))).sort();
    const activeApplications = Array.from(new Set(rows.map(request => request.application))).sort();
    const years = Array.from(new Set(REQUESTS.map(request => request.year))).sort();
    const pageCount = Math.max(1, Math.ceil(rows.length / 5));
    const visible = rows.slice(page * 5, page * 5 + 5);
    const patchFilters = (change: Partial<Filters>): void => {
        setFilters(current => ({ ...current, ...change }));
        setPage(0);
    };
    const reset = (): void => {
        setFilters({ ...DEFAULT_FILTERS });
        setPage(0);
    };
    const download = (): void => {
        const url = URL.createObjectURL(new Blob([csvForRequests(rows)], { type: "text/csv;charset=utf-8" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = `Executive_Summary_UAM_UAR_${SNAPSHOT_DATE}.csv`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    return (
        <Content data-componentid="executive-summary-mockup">
            <Row className="mb-4">
                <Box flexGrow={1}>
                    <Typography variant="h3">Executive Summary</Typography>
                    <Typography color="text.secondary">
                        Monitoring User Access Management &amp; User Access Review
                    </Typography>
                </Box>
                <Button variant="outlined" onClick={download} disabled={!rows.length}>
                    Download CSV (Excel)
                </Button>
            </Row>
            {/* <Alert severity="info">Data contoh per { SNAPSHOT_DATE } (WIB). Dashboard belum terhubung ke request UAM/UAR atau mapping AO/BPO Anda.</Alert> */}
            <Panel>
                <Typography variant="h5" gutterBottom>
                    Filter ringkasan
                </Typography>
                <Row>
                    <TextField
                        size="small"
                        select
                        label="Proses"
                        value={filters.process}
                        sx={{ minWidth: 130 }}
                        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                            patchFilters({ process: event.target.value })
                        }
                    >
                        {["All", "UAM", "UAR"].map(value => (
                            <MenuItem key={value} value={value}>
                                {value === "All" ? "Semua proses" : value}
                            </MenuItem>
                        ))}
                    </TextField>
                    <TextField
                        size="small"
                        select
                        label="Aplikasi"
                        value={filters.application}
                        sx={{ minWidth: 180 }}
                        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                            patchFilters({ application: event.target.value })
                        }
                    >
                        {["All", ...applications].map(value => (
                            <MenuItem key={value} value={value}>
                                {value === "All" ? "Semua aplikasi" : value}
                            </MenuItem>
                        ))}
                    </TextField>
                    <TextField
                        size="small"
                        select
                        label="Tahun"
                        value={filters.year}
                        sx={{ minWidth: 110 }}
                        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                            patchFilters({ year: event.target.value })
                        }
                    >
                        {["All", ...years].map(value => (
                            <MenuItem key={value} value={value}>
                                {value === "All" ? "Semua" : value}
                            </MenuItem>
                        ))}
                    </TextField>
                    <TextField
                        size="small"
                        select
                        label="Periode"
                        value={filters.period}
                        sx={{ minWidth: 120 }}
                        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                            patchFilters({ period: event.target.value })
                        }
                    >
                        {["All", "Q1", "Q2", "Q3", "Q4"].map(value => (
                            <MenuItem key={value} value={value}>
                                {value === "All" ? "Semua" : value}
                            </MenuItem>
                        ))}
                    </TextField>
                    <TextField
                        size="small"
                        select
                        label="Status request"
                        value={filters.status}
                        sx={{ minWidth: 160 }}
                        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                            patchFilters({ status: event.target.value })
                        }
                    >
                        {["All", ...STATUSES].map(value => (
                            <MenuItem key={value} value={value}>
                                {value === "All" ? "Semua status" : value}
                            </MenuItem>
                        ))}
                    </TextField>
                    <Button
                        variant={filters.overdueOnly ? "contained" : "outlined"}
                        aria-pressed={filters.overdueOnly}
                        onClick={(): void => patchFilters({ overdueOnly: !filters.overdueOnly })}
                    >
                        Hanya overdue
                    </Button>
                    <Button onClick={reset}>Reset filter</Button>
                </Row>
                {/* <Box mt={ 2 }><TextField size="small" fullWidth label="Cari request, aplikasi, atau PIC" value={ filters.search }
                onChange={ (event: ChangeEvent<HTMLInputElement>): void => patchFilters({ search: event.target.value }) } /></Box> */}
                <Typography variant="caption" color="text.secondary">
                    Semua kartu, grafik, tabel, dan unduhan mengikuti filter yang sama.
                </Typography>
            </Panel>
            <Cards>
                <Panel>
                    <Typography color="text.secondary">Total request</Typography>
                    <Typography variant="h3">{summary.total}</Typography>
                    <Typography variant="body2">
                        {summary.items} item akses · {activeApplications.length} aplikasi
                    </Typography>
                </Panel>
                {STATUSES.map(status => (
                    <Panel key={status}>
                        <Typography color="text.secondary">{status} · request</Typography>
                        <Typography variant="h3" sx={{ color: STATUS_COLORS[status] }}>
                            {summary.counts[status]}
                        </Typography>
                        <Typography variant="body2">
                            {status === "Pending"
                                ? "Menunggu AO / BPO"
                                : status === "Returned"
                                ? "Tindak lanjut Drafter"
                                : status === "Approved"
                                ? "Approval selesai"
                                : "Belum diajukan"}
                        </Typography>
                    </Panel>
                ))}
                <Panel>
                    <Typography color="text.secondary">Overdue · request</Typography>
                    <Typography variant="h3" color="error.main">
                        {summary.overdue}
                    </Typography>
                    <Typography variant="body2">Belum Approved dan melewati jatuh tempo</Typography>
                </Panel>
            </Cards>
            <Columns>
                <Panel>
                    <Typography variant="h5" gutterBottom>
                        Status request per aplikasi
                    </Typography>
                    <Row sx={{ mb: 2 }}>
                        {STATUSES.map(status => (
                            <Box key={status} display="flex" alignItems="center" gap={1}>
                                <Box
                                    sx={{ width: 10, height: 10, bgcolor: STATUS_COLORS[status], borderRadius: "50%" }}
                                />
                                <Typography variant="caption">{status}</Typography>
                            </Box>
                        ))}
                    </Row>
                    {!rows.length && <Typography>Tidak ada data sesuai filter.</Typography>}
                    {activeApplications.map(name => {
                        const stats = summarize(rows.filter(request => request.application === name));
                        return (
                            <Box key={name} mb={3}>
                                <Row sx={{ mb: 1 }}>
                                    <Typography flexGrow={1}>{name}</Typography>
                                    <Typography variant="body2">{stats.total} request</Typography>
                                </Row>
                                <StatusBar counts={stats.counts} label={name} />
                                <Typography variant="caption">
                                    {STATUSES.map(status => `${status}: ${stats.counts[status]}`).join(" · ")}
                                </Typography>
                            </Box>
                        );
                    })}
                    <Typography variant="caption" color="text.secondary">
                        Panjang segmen menunjukkan proporsi status dalam setiap aplikasi.
                    </Typography>
                </Panel>
                <Panel>
                    <Typography variant="h5" gutterBottom>
                        Penyelesaian approval
                    </Typography>
                    <Typography variant="h2">{summary.completion}%</Typography>
                    <Typography color="text.secondary">
                        {summary.approvedItems} dari {summary.items} item akses Approved
                    </Typography>
                    <Box
                        role="progressbar"
                        aria-label="Persentase item Approved"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={summary.completion}
                        sx={{ height: 12, borderRadius: 1, bgcolor: "action.hover", overflow: "hidden", my: 2 }}
                    >
                        <Box sx={{ height: "100%", width: `${summary.completion}%`, bgcolor: "success.main" }} />
                    </Box>
                    <Typography variant="body2">
                        Approval selesai belum berarti perubahan akses telah dieksekusi.
                    </Typography>
                    <Box mt={3}>
                        <Typography variant="h6">Riwayat Return</Typography>
                        <Typography>{summary.returnEvents} kejadian return pada request dalam filter</Typography>
                        <Typography variant="body2" color="text.secondary">
                            {summary.counts.Returned} request saat ini berstatus Returned. Satu request dapat mengalami
                            return lebih dari sekali.
                        </Typography>
                    </Box>
                </Panel>
            </Columns>
            <Panel>
                <Typography variant="h5" gutterBottom>
                    Perbandingan proses
                </Typography>
                <TableContainer>
                    <Table size="small" aria-label="Perbandingan proses UAM dan UAR">
                        <TableHead>
                            <TableRow>
                                {[
                                    "Proses",
                                    "Alur approval",
                                    "Request",
                                    "Item akses",
                                    "Pending",
                                    "Returned",
                                    "Approved",
                                    "Overdue"
                                ].map(label => (
                                    <TableCell key={label}>{label}</TableCell>
                                ))}
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {["UAM", "UAR"].map(process => {
                                const stats = summarize(rows.filter(request => request.process === process));
                                return (
                                    <TableRow key={process}>
                                        <TableCell>{process}</TableCell>
                                        <TableCell>Drafter → {process === "UAM" ? "AO" : "BPO"}</TableCell>
                                        <TableCell>{stats.total}</TableCell>
                                        <TableCell>{stats.items}</TableCell>
                                        <TableCell>{stats.counts.Pending}</TableCell>
                                        <TableCell>{stats.counts.Returned}</TableCell>
                                        <TableCell>{stats.counts.Approved}</TableCell>
                                        <TableCell>{stats.overdue}</TableCell>
                                    </TableRow>
                                );
                            })}
                        </TableBody>
                    </Table>
                </TableContainer>
            </Panel>
            <Panel>
                <Typography variant="h5" gutterBottom>
                    Monitoring request
                </Typography>
                <TableContainer>
                    <Table size="small" sx={{ minWidth: 1000 }} aria-label="Monitoring request UAM UAR">
                        <TableHead>
                            <TableRow>
                                {[
                                    "Request",
                                    "Aplikasi / Proses",
                                    "Periode",
                                    "Item akses",
                                    "Status",
                                    "PIC aktif",
                                    "Jatuh tempo",
                                    "Aksi"
                                ].map(label => (
                                    <TableCell key={label}>{label}</TableCell>
                                ))}
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {!rows.length && (
                                <TableRow>
                                    <TableCell colSpan={8}>
                                        Tidak ada request sesuai filter. Ubah atau reset filter.
                                    </TableCell>
                                </TableRow>
                            )}
                            {visible.map(request => (
                                <TableRow key={request.id}>
                                    <TableCell>
                                        <Typography variant="body2">{request.name}</Typography>
                                        <Typography variant="caption" color="text.secondary">
                                            {request.id}
                                        </Typography>
                                    </TableCell>
                                    <TableCell>
                                        {request.application}
                                        <Typography variant="caption" display="block">
                                            {request.process}
                                        </Typography>
                                    </TableCell>
                                    <TableCell>
                                        {request.period} {request.year}
                                    </TableCell>
                                    <TableCell>{request.items}</TableCell>
                                    <TableCell>
                                        <Chip size="small" label={request.status} color={statusColor(request.status)} />
                                    </TableCell>
                                    <TableCell>{activePIC(request)}</TableCell>
                                    <TableCell>
                                        {request.due}
                                        {isOverdue(request) && <Chip size="small" label="Overdue" color="error" />}
                                    </TableCell>
                                    <TableCell>
                                        <Button size="small" onClick={(): void => setDetail(request)}>
                                            Ringkasan
                                        </Button>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
                <Row sx={{ mt: 2 }}>
                    <Typography variant="body2">
                        {rows.length} request · Halaman {page + 1} / {pageCount}
                    </Typography>
                    <Box flexGrow={1} />
                    <Button disabled={page === 0} onClick={(): void => setPage(page - 1)}>
                        Sebelumnya
                    </Button>
                    <Button disabled={page + 1 >= pageCount} onClick={(): void => setPage(page + 1)}>
                        Berikutnya
                    </Button>
                </Row>
            </Panel>
            <Dialog open={Boolean(detail)} onClose={(): void => setDetail(null)} maxWidth="sm" fullWidth>
                <DialogTitle>Ringkasan request</DialogTitle>
                <DialogContent>
                    {detail && (
                        <>
                            <Typography variant="h5" gutterBottom>
                                {detail.name}
                            </Typography>
                            <Typography paragraph>
                                {detail.id} · {detail.application} · {detail.process}
                            </Typography>
                            <Chip size="small" color={statusColor(detail.status)} label={detail.status} />
                            <Box my={2}>
                                <Typography>
                                    Periode: {detail.period} {detail.year}
                                </Typography>
                                <Typography>Item akses: {detail.items}</Typography>
                                <Typography>Drafter: {detail.drafter}</Typography>
                                <Typography>Approver: {detail.approver}</Typography>
                                <Typography>PIC aktif: {activePIC(detail)}</Typography>
                                <Typography>Jatuh tempo: {detail.due}</Typography>
                                <Typography>Kejadian return: {detail.returnEvents}</Typography>
                            </Box>
                            <Typography paragraph>{detail.remarks}</Typography>
                            <Alert severity="info">
                                Alur: Drafter → {detail.process === "UAM" ? "AO" : "BPO"} → Selesai. Return kembali ke
                                Drafter. Halaman ini hanya menampilkan ringkasan.
                            </Alert>
                        </>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={(): void => setDetail(null)}>Tutup</Button>
                </DialogActions>
            </Dialog>
        </Content>
    );
};
export default ExecutiveSummaryPage;
