/** UAR mock data only. Replace with authenticated backend APIs before production. */
export type ItemStatus = "Draft" | "Pending" | "Returned" | "Approved";
export type Recommendation = "Retain" | "Revoke" | "Modify" | "User active" | "OK according to assignment" | "Delete due to retirement" | "Delete for not logging in > 90 days" | "Delete because it does not match UAM" | "Role modification" | "Delete role" | "Delete due to mutation and/or promotion" | "Request exception";
export interface AccessItemInterface {
    id: string;
    user: string;
    email: string;
    unit: string;
    role: string;
    position?: string;
    createdDate?: string;
    criteria?: string;
    exception?: string;
    previousPosition?: string;
    comment?: string;
    lastLogin: string;
    recommendation: Recommendation;
    justification: string;
    status: ItemStatus;
}
export interface HistoryInterface {
    action: string;
    actor: string;
    remarks: string;
    time: string;
    itemIds: string[];
}
export interface ReviewRequestInterface {
    id: string;
    application: string;
    name: string;
    period: string;
    year?: string;
    due: string;
    nde: string;
    items: AccessItemInterface[];
    history: HistoryInterface[];
}
export interface ApplicationInterface {
    id: string;
    name: string;
    description: string;
    ao: string;
    bpo: string;
}
export const applications: ApplicationInterface[] = [
    { id: "juliet", name: "JULIET", description: "Pengelolaan layanan dan operasional", ao: "AO JULIET", bpo: "BPO JULIET" },
    { id: "cls", name: "Portal CLS", description: "Customer & connectivity services", ao: "AO CLS", bpo: "BPO CLS" }
];
export const populateItems = (): AccessItemInterface[] => [
    { id: "a1", user: "Andi Pratama", email: "andi@example.com", unit: "Finance", role: "Finance Officer",
        lastLogin: "2026-10-25", recommendation: "Retain", justification: "Masih menjalankan fungsi Finance", status: "Draft" },
    { id: "a2", user: "Dina Putri", email: "dina@example.com", unit: "Operations", role: "Administrator",
        lastLogin: "2026-06-01", recommendation: "Revoke", justification: "Perlu verifikasi perpindahan unit", status: "Draft" },
    { id: "a3", user: "Rizky Saputra", email: "rizky@example.com", unit: "Sales", role: "Report Viewer",
        lastLogin: "2026-10-20", recommendation: "Retain", justification: "Akses laporan masih diperlukan", status: "Draft" }
];
export const requestStatus = (request: ReviewRequestInterface): ItemStatus => {
    if (!request.items.length) { return "Draft"; }
    if (request.items.every((item: AccessItemInterface): boolean => item.status === "Approved")) { return "Approved"; }
    if (request.items.some((item: AccessItemInterface): boolean => item.status === "Returned")) { return "Returned"; }
    if (request.items.some((item: AccessItemInterface): boolean => item.status === "Pending")) { return "Pending"; }
    return "Draft";
};
export const initialRequests: ReviewRequestInterface[] = [
    { id: "UAR-2026-001", application: "juliet", name: "Review akses JULIET — Q4 2026", period: "Q4", year: "2026",
        due: "2026-11-15", nde: "", items: populateItems().map((item: AccessItemInterface): AccessItemInterface =>
            ({ ...item, status: "Pending" })),
        history: [{ action: "Submit ke BPO", actor: "Drafter", remarks: "Mohon review akses periode Q4", time: "2026-10-27T03:00:00Z", itemIds: ["a1", "a2", "a3"] }] }
];
