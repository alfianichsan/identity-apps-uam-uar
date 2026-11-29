/** Demonstration snapshot only. Counts are not loaded from WSO2 or the UAR mockup. */
export type Process = "UAM" | "UAR";
export type Status = "Draft" | "Pending" | "Returned" | "Approved";
export interface RequestSummary {
    id: string;
    name: string;
    application: string;
    process: Process;
    year: string;
    period: string;
    status: Status;
    items: number;
    drafter: string;
    approver: string;
    due: string;
    returnEvents: number;
    remarks: string;
}
export interface Filters {
    process: string;
    application: string;
    year: string;
    period: string;
    status: string;
    overdueOnly: boolean;
    search: string;
}
export const SNAPSHOT_DATE = "2026-11-04";
export const STATUSES: Status[] = ["Draft", "Pending", "Returned", "Approved"];
export const DEFAULT_FILTERS: Filters = {
    process: "All", application: "All", year: "2026", period: "All", status: "All",
    overdueOnly: false, search: ""
};
export const REQUESTS: RequestSummary[] = [
    { id: "UAM-001", name: "Penambahan akses Finance", application: "JULIET", process: "UAM", year: "2026", period: "Q4",
        status: "Pending", items: 12, drafter: "Andi Pratama", approver: "AO JULIET", due: "2026-11-02", returnEvents: 0, remarks: "Menunggu keputusan AO." },
    { id: "UAM-002", name: "Perubahan role operasional", application: "JULIET", process: "UAM", year: "2026", period: "Q4",
        status: "Returned", items: 5, drafter: "Andi Pratama", approver: "AO JULIET", due: "2026-11-06", returnEvents: 2, remarks: "Lengkapi justifikasi perubahan role." },
    { id: "UAM-003", name: "Akses tim Finance", application: "JULIET", process: "UAM", year: "2026", period: "Q3",
        status: "Approved", items: 18, drafter: "Andi Pratama", approver: "AO JULIET", due: "2026-09-30", returnEvents: 1, remarks: "Approval UAM selesai." },
    { id: "UAR-001", name: "Review privileged access", application: "JULIET", process: "UAR", year: "2026", period: "Q4",
        status: "Pending", items: 30, drafter: "Dina Putri", approver: "BPO JULIET", due: "2026-11-03", returnEvents: 1, remarks: "Menunggu keputusan BPO." },
    { id: "UAR-002", name: "Sertifikasi akses Finance", application: "JULIET", process: "UAR", year: "2026", period: "Q3",
        status: "Approved", items: 50, drafter: "Dina Putri", approver: "BPO JULIET", due: "2026-09-30", returnEvents: 0, remarks: "Approval UAR selesai; eksekusi perubahan akses di luar mockup." },
    { id: "UAR-003", name: "Review akses Operations", application: "JULIET", process: "UAR", year: "2026", period: "Q4",
        status: "Draft", items: 20, drafter: "Dina Putri", approver: "BPO JULIET", due: "2026-11-15", returnEvents: 0, remarks: "Review oleh Drafter belum diajukan." },
    { id: "UAM-004", name: "Akses Customer Service", application: "Portal CLS", process: "UAM", year: "2026", period: "Q4",
        status: "Approved", items: 16, drafter: "Husna", approver: "AO Portal CLS", due: "2026-10-30", returnEvents: 0, remarks: "Approval UAM selesai." },
    { id: "UAM-005", name: "Pengajuan role reporting", application: "Portal CLS", process: "UAM", year: "2026", period: "Q4",
        status: "Draft", items: 4, drafter: "Husna", approver: "AO Portal CLS", due: "2026-11-12", returnEvents: 0, remarks: "Menunggu submit Drafter." },
    { id: "UAR-004", name: "Review akses Customer Service", application: "Portal CLS", process: "UAR", year: "2026", period: "Q4",
        status: "Returned", items: 24, drafter: "Rizky Saputra", approver: "BPO Portal CLS", due: "2026-11-01", returnEvents: 1, remarks: "Periksa kembali rekomendasi pencabutan akses." },
    { id: "UAR-005", name: "Review akses reporting", application: "Portal CLS", process: "UAR", year: "2026", period: "Q3",
        status: "Approved", items: 40, drafter: "Rizky Saputra", approver: "BPO Portal CLS", due: "2026-09-30", returnEvents: 0, remarks: "Approval UAR selesai." },
    { id: "UAM-006", name: "Akses administrasi konten", application: "Ticast", process: "UAM", year: "2026", period: "Q4",
        status: "Pending", items: 8, drafter: "Dina Putri", approver: "AO Ticast", due: "2026-11-10", returnEvents: 0, remarks: "Menunggu keputusan AO." },
    { id: "UAR-006", name: "Review akses konten", application: "Ticast", process: "UAR", year: "2026", period: "Q4",
        status: "Pending", items: 22, drafter: "Andi Pratama", approver: "BPO Ticast", due: "2026-11-11", returnEvents: 0, remarks: "Menunggu keputusan BPO." }
];
export const isOverdue = (request: RequestSummary): boolean => request.status !== "Approved" && request.due < SNAPSHOT_DATE;
export const activePIC = (request: RequestSummary): string =>
    request.status === "Approved" ? "—" : request.status === "Pending" ? request.approver : request.drafter;
export const filterRequests = (requests: RequestSummary[], filters: Filters): RequestSummary[] => {
    const query = filters.search.trim().toLowerCase();
    return requests.filter((request) =>
        (filters.process === "All" || request.process === filters.process) &&
        (filters.application === "All" || request.application === filters.application) &&
        (filters.year === "All" || request.year === filters.year) &&
        (filters.period === "All" || request.period === filters.period) &&
        (filters.status === "All" || request.status === filters.status) &&
        (!filters.overdueOnly || isOverdue(request)) &&
        (!query || [request.id, request.name, request.application, request.drafter, request.approver]
            .join(" ").toLowerCase().includes(query)));
};
export const summarize = (requests: RequestSummary[]) => {
    const counts: Record<Status, number> = { Draft: 0, Pending: 0, Returned: 0, Approved: 0 };
    requests.forEach((request) => { counts[request.status] += 1; });
    const items = requests.reduce((sum, request) => sum + request.items, 0);
    const approvedItems = requests.filter((request) => request.status === "Approved")
        .reduce((sum, request) => sum + request.items, 0);
    return { total: requests.length, counts, items, approvedItems,
        overdue: requests.filter(isOverdue).length,
        returnEvents: requests.reduce((sum, request) => sum + request.returnEvents, 0),
        completion: items ? Math.round(100 * approvedItems / items) : 0 };
};
export const csvForRequests = (requests: RequestSummary[]): string => {
    const rows: string[][] = [["Request ID", "Nama", "Aplikasi", "Proses", "Tahun", "Periode", "Status", "Item akses",
        "PIC aktif", "Approver", "Jatuh tempo", "Overdue", "Kejadian return", "Remarks"],
    ...requests.map((request) => [request.id, request.name, request.application, request.process, request.year,
        request.period, request.status, String(request.items), activePIC(request), request.approver, request.due,
        isOverdue(request) ? "Ya" : "Tidak", String(request.returnEvents), request.remarks])];
    return "\uFEFF" + rows.map((row) => row.map((cell) =>
        `"${(/^[\s]*[=+@\-]/.test(cell) ? "'" + cell : cell).replace(/"/g, '""')}"`).join(",")).join("\r\n");
};
