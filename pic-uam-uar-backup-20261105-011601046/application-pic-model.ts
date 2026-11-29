/** Assignment persistence is a browser prototype; user lookup uses WSO2 APIs. */
export type PICPermissionMode = "none" | "view" | "update";
export interface PICUser { id: string; userName: string; displayName: string; }
export interface PICChange {
    time: string; oldAO: string; oldBPO: string; newAO: string; newBPO: string;
    oldDrafterUAM?: string; newDrafterUAM?: string; oldDrafterUAR?: string; newDrafterUAR?: string;
}
export interface PICAssignment {
    ao: string; bpo: string; drafterUAM: string; drafterUAR: string;
    users: Record<string, PICUser>; history: PICChange[];
}
export const emptyAssignment = (): PICAssignment => ({ ao: "", bpo: "", drafterUAM: "", drafterUAR: "", users: {}, history: [] });
// Keep the original key so existing AO/BPO data and history remain accessible.
export const picStorageKey = (tenant: string, applicationId: string, pathname: string): string => {
    const context = pathname.split("/applications")[0];
    return `wso2-console:application-pic-demo:v1:${encodeURIComponent(tenant || "carbon.super")}:${encodeURIComponent(context)}:${encodeURIComponent(applicationId)}`;
};
const legacyNames: Record<string, string> = {
    "demo-andi": "Andi Pratama (contoh lama)", "demo-dina": "Dina Putri (contoh lama)",
    "demo-rizky": "Rizky Saputra (contoh lama)", "demo-husna": "Husna (contoh lama)"
};
export const picUserLabel = (id: string | undefined, users: Record<string, PICUser>): string =>
    !id ? "Belum ditetapkan" : users[id]?.displayName || users[id]?.userName || legacyNames[id] || id;
export const isSelectableUser = (user: PICUser | undefined): boolean =>
    !!user?.id && !!user?.userName && !user.id.startsWith("demo-");
export const readPICAssignment = (raw: string | null): PICAssignment => {
    if (!raw) { return emptyAssignment(); }
    const data = JSON.parse(raw);
    if (!data || typeof data.ao !== "string" || typeof data.bpo !== "string" || !Array.isArray(data.history)) {
        throw new Error("Invalid mapping");
    }
    for (const key of ["drafterUAM", "drafterUAR"]) {
        if (data[key] !== undefined && typeof data[key] !== "string") { throw new Error("Invalid drafter"); }
    }
    const users: Record<string, PICUser> = {};
    if (data.users !== undefined) {
        if (!data.users || typeof data.users !== "object" || Array.isArray(data.users)) { throw new Error("Invalid users"); }
        for (const [id, value] of Object.entries(data.users)) {
            const user = value as PICUser;
            if (!user || user.id !== id || typeof user.userName !== "string" || typeof user.displayName !== "string") {
                throw new Error("Invalid user snapshot");
            }
            users[id] = user;
        }
    }
    for (const entry of data.history) {
        if (!entry || ![entry.time, entry.oldAO, entry.oldBPO, entry.newAO, entry.newBPO].every((value) => typeof value === "string")) {
            throw new Error("Invalid history");
        }
        for (const key of ["oldDrafterUAM", "newDrafterUAM", "oldDrafterUAR", "newDrafterUAR"]) {
            if (entry[key] !== undefined && typeof entry[key] !== "string") { throw new Error("Invalid history drafter"); }
        }
    }
    return { ao: data.ao, bpo: data.bpo, drafterUAM: data.drafterUAM || "", drafterUAR: data.drafterUAR || "", users, history: data.history };
};
