/** Mockup only: no WSO2 identity or authorization APIs are called. */
export type PICPermissionMode = "none" | "view" | "update";
export interface PICUser {
    id: string;
    name: string;
    username: string;
}
export interface PICChange {
    time: string;
    oldAO: string;
    oldBPO: string;
    newAO: string;
    newBPO: string;
}
export interface PICAssignment {
    ao: string;
    bpo: string;
    history: PICChange[];
}
export const PIC_USERS: PICUser[] = [
    { id: "demo-andi", name: "Andi Pratama", username: "andi@example.com" },
    { id: "demo-dina", name: "Dina Putri", username: "dina@example.com" },
    { id: "demo-rizky", name: "Rizky Saputra", username: "rizky@example.com" },
    { id: "demo-husna", name: "Husna", username: "husna@example.com" }
];
export const emptyAssignment = (): PICAssignment => ({ ao: "", bpo: "", history: [] });
export const picUserLabel = (id: string): string => {
    const user = PIC_USERS.find((entry: PICUser): boolean => entry.id === id);
    return user ? `${user.name} (${user.username})` : id || "Belum ditetapkan";
};
/** Stable within the current tenant/organization URL and application. No credentials are stored. */
export const picStorageKey = (tenant: string, applicationId: string, pathname: string): string => {
    const context = pathname.split("/applications")[0];
    return `wso2-console:application-pic-demo:v1:${encodeURIComponent(tenant || "carbon.super")}:${encodeURIComponent(context)}:${encodeURIComponent(applicationId)}`;
};
export const readPICAssignment = (raw: string | null): PICAssignment => {
    if (!raw) { return emptyAssignment(); }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") { throw new Error("Invalid mapping"); }
    const data = parsed as PICAssignment;
    if (typeof data.ao !== "string" || typeof data.bpo !== "string" || !Array.isArray(data.history) ||
        !data.history.every((entry: PICChange): boolean => !!entry &&
            [entry.time, entry.oldAO, entry.oldBPO, entry.newAO, entry.newBPO].every(
                (value: string): boolean => typeof value === "string"))) {
        throw new Error("Invalid mapping");
    }
    return data;
};
