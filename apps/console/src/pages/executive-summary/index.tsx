import Box from "@oxygen-ui/react/Box";
import Button from "@oxygen-ui/react/Button";
import Chip from "@oxygen-ui/react/Chip";
import Dialog from "@oxygen-ui/react/Dialog";
import DialogTitle from "@oxygen-ui/react/DialogTitle";
import DialogContent from "@oxygen-ui/react/DialogContent";
import DialogActions from "@oxygen-ui/react/DialogActions";
import Typography from "@oxygen-ui/react/Typography";
import React, { FunctionComponent, ReactElement, useState } from "react";
import { REQUESTS, RequestSummary, isOverdue } from "./model";

/** Preview data only. Replace with authenticated profile and application-scoped APIs. */
const WIDGETS = [
    { label: "Pengajuan UAM Saya", match: (r: RequestSummary): boolean => r.process === "UAM" },
    { label: "Persetujuan UAM", match: (r: RequestSummary): boolean => r.process === "UAM" && r.status === "Pending" },
    { label: "Pengajuan UAR Saya", match: (r: RequestSummary): boolean => r.process === "UAR" },
    { label: "Persetujuan UAR", match: (r: RequestSummary): boolean => r.process === "UAR" && r.status === "Pending" },
    { label: "Draft Request", match: (r: RequestSummary): boolean => r.status === "Draft" },
    { label: "Request Dikembalikan", match: (r: RequestSummary): boolean => r.status === "Returned" },
    { label: "Request Selesai", match: (r: RequestSummary): boolean => r.status === "Approved" },
    { label: "Request Lewat Jatuh Tempo", match: isOverdue }
];
const panel = { bgcolor: "background.paper", borderRadius: 3, p: { xs: 2, md: 3 },
    boxShadow: "0 2px 6px rgba(24,32,56,.08)", border: "1px solid", borderColor: "divider" };
const grid = { display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(2,1fr)", lg: "repeat(4,1fr)" }, gap: 2 };
const SectionIcon: FunctionComponent<{ account?: boolean }> = ({ account }): ReactElement => (
    <Box component="span" aria-hidden="true" sx={ { display: "inline-flex", alignItems: "center", color: "text.secondary" } }>
        { account ? <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <rect x="3" y="3" width="18" height="18" rx="3" stroke="currentColor" strokeWidth="1.7" />
            <circle cx="12" cy="9" r="2.5" stroke="currentColor" strokeWidth="1.7" />
            <path d="M7 18c0-3 2-4.5 5-4.5s5 1.5 5 4.5" stroke="currentColor" strokeWidth="1.7" />
        </svg> : <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
            <circle cx="7" cy="6" r="2.6" /><circle cx="7" cy="15" r="2.6" /><circle cx="15" cy="18" r="2.6" />
        </svg> }
    </Box>
);
const ExecutiveSummaryPage: FunctionComponent = (): ReactElement => {
    const [ selected, setSelected ] = useState<number | null>(null);
    const [ application, setApplication ] = useState<string | null>(null);
    const [ customize, setCustomize ] = useState(false);
    const [ enabled, setEnabled ] = useState<boolean[]>(WIDGETS.map(() => true));
    const applications = Array.from(new Set(REQUESTS.map((r) => r.application)));
    const detailRows = selected !== null ? REQUESTS.filter(WIDGETS[selected].match) :
        REQUESTS.filter((r) => r.application === application);
    return <Box sx={ { p: { xs: 2, md: 3 }, minHeight: "100%", display: "flex", flexDirection: "column", gap: 3 } }>
        <Box><Typography variant="h3">Dashboard</Typography>
            <Typography variant="caption" color="text.secondary">Pratinjau · seluruh profil, statistik, dan aplikasi di bawah menggunakan data contoh.</Typography></Box>
        {/* <Box sx={ { display: "grid", gridTemplateColumns: { xs: "1fr", md: "3fr 1fr" }, gap: 2 } }>
            <Box sx={ { ...panel, display: "flex", alignItems: "center", gap: 3 } }>
                <Box aria-hidden="true" sx={ { width: 64, height: 64, flexShrink: 0, bgcolor: "#eaf0ff", color: "#5478bc",
                    borderRadius: "50%", display: "grid", placeItems: "center", fontSize: 26 } }>U</Box>
                <Box><Typography variant="h4">Pengguna Contoh</Typography>
                    <Typography color="text.secondary" sx={ { mb: 1 } }>NIK: —</Typography>
                    <Box sx={ { display: "flex", flexWrap: "wrap", gap: 1 } }>{ ["Drafter", "AO", "BPO"].map((role) =>
                        <Chip key={ role } label={ role } variant="outlined" size="small" />) }</Box></Box>
            </Box>
            <Box sx={ { ...panel, display: "flex", flexDirection: "column", justifyContent: "center", textAlign: "center" } }>
                <Typography color="text.secondary" variant="body2">Masa berlaku password</Typography>
                <Typography variant="h5" sx={ { mt: 1 } }>Belum tersedia</Typography>
            </Box>
        </Box> */}
        <Box sx={ panel }>
            <Box sx={ { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2, flexWrap: "wrap", mb: 3 } }>
                <Box sx={ { display: "flex", alignItems: "center", gap: 1.5 } }><SectionIcon /><Typography variant="h4">My Widget Stats</Typography></Box>
                <Button variant="outlined" size="small" onClick={ (): void => setCustomize(true) }>Personalize My Stats</Button>
            </Box>
            <Box sx={ grid }>{ WIDGETS.map((widget, index) => enabled[index] && <Box key={ widget.label }
                sx={ { ...panel, p: 2, minHeight: 116, borderRadius: 2, display: "flex", flexDirection: "column" } }>
                <Typography variant="body2" color="text.secondary">{ widget.label }</Typography>
                <Box sx={ { display: "flex", alignItems: "flex-end", justifyContent: "space-between", mt: 2, flexGrow: 1 } }>
                    <Typography variant="h3">{ REQUESTS.filter(widget.match).length }</Typography>
                    <Button size="small" aria-label={ `Lihat ${widget.label}` } onClick={ (): void => { setApplication(null); setSelected(index); } }
                        sx={ { minWidth: 30, width: 30, height: 30, borderRadius: "50%", bgcolor: "#eaf0ff", color: "#5478bc", p: 0, "&:hover": { bgcolor: "#dce6ff" } } }>↗</Button>
                </Box>
            </Box>) }</Box>
            { !enabled.some(Boolean) && <Box sx={ { py: 3 } }><Typography>Semua widget disembunyikan.</Typography>
                <Button onClick={ (): void => setEnabled(WIDGETS.map(() => true)) }>Tampilkan semua widget</Button></Box> }
            {/* <Typography variant="caption" color="text.secondary" sx={ { display: "block", mt: 2 } }>Satuan: request bulk per aplikasi. Label “Saya” masih memakai data contoh, belum difilter berdasarkan pengguna login.</Typography> */}
        </Box>
        <Box sx={ panel }><Box sx={ { display: "flex", alignItems: "center", gap: 1.5, mb: 3 } }><SectionIcon account /><Typography variant="h4">My Application Account</Typography></Box>
            <Box sx={ { ...grid, gridTemplateColumns: { xs: "1fr", sm: "repeat(2,1fr)", lg: "repeat(3,1fr)" } } }>
                { applications.map((name) => <Box key={ name } sx={ { ...panel, p: 2, borderRadius: 2 } }>
                    <Typography variant="h6">{ name }</Typography>
                    <Typography variant="body2" color="text.secondary" sx={ { my: 1 } }>Aplikasi contoh · { REQUESTS.filter((r) => r.application === name).length } request</Typography>
                    <Button size="small" onClick={ (): void => { setSelected(null); setApplication(name); } }>Lihat ringkasan ↗</Button>
                </Box>) }
            </Box>
        </Box>
        <Dialog open={ customize } onClose={ (): void => setCustomize(false) } fullWidth maxWidth="xs">
            <DialogTitle>Personalize My Stats</DialogTitle>
            <DialogContent>{ WIDGETS.map((widget, index) => <Box key={ widget.label } component="label"
                sx={ { display: "flex", alignItems: "center", gap: 1, py: 1 } }>
                <input type="checkbox" checked={ enabled[index] } onChange={ (): void => setEnabled((current) =>
                    current.map((value, position) => position === index ? !value : value)) } />{ widget.label }
            </Box>) }<Typography variant="caption">Pengaturan berlaku selama halaman ini terbuka.</Typography></DialogContent>
            <DialogActions><Button onClick={ (): void => setEnabled(WIDGETS.map(() => true)) }>Reset</Button>
                <Button onClick={ (): void => setCustomize(false) }>Selesai</Button></DialogActions>
        </Dialog>
        <Dialog open={ selected !== null || application !== null } onClose={ (): void => { setSelected(null); setApplication(null); } } fullWidth maxWidth="sm">
            <DialogTitle>{ selected !== null ? WIDGETS[selected].label : application }</DialogTitle>
            <DialogContent><Typography variant="caption" color="text.secondary">Data contoh · { detailRows.length } request</Typography>
                { detailRows.map((r) => <Box key={ r.id } sx={ { py: 2, borderBottom: "1px solid", borderColor: "divider" } }>
                    <Typography>{ r.name }</Typography><Typography variant="body2" color="text.secondary">{ r.id } · { r.application } · { r.process } · { r.status }</Typography>
                </Box>) }{ !detailRows.length && <Typography>Belum ada request.</Typography> }</DialogContent>
            <DialogActions><Button onClick={ (): void => { setSelected(null); setApplication(null); } }>Tutup</Button></DialogActions>
        </Dialog>
    </Box>;
};
export default ExecutiveSummaryPage;
