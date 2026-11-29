/** Assignment persistence is a browser prototype; user lookup uses WSO2 APIs. */
export type PICPermissionMode = "none" | "view" | "update";
export interface PICUser { id: string; userName: string; displayName: string; }
export interface ApprovalStep { id: string; userId: string; }
export interface PICChange {
    oldAOSteps?: ApprovalStep[]; newAOSteps?: ApprovalStep[];
    oldBPOSteps?: ApprovalStep[]; newBPOSteps?: ApprovalStep[];
    time: string; oldAO: string; oldBPO: string; newAO: string; newBPO: string;
    oldDrafterUAM?: string; newDrafterUAM?: string; oldDrafterUAR?: string; newDrafterUAR?: string;
}
export interface PICAssignment {
    ao: string; bpo: string; drafterUAM: string; drafterUAR: string;
    aoSteps: ApprovalStep[]; bpoSteps: ApprovalStep[];
    users: Record<string, PICUser>; history: PICChange[];
}
let stepSequence = 0;
export const createApprovalStep = (): ApprovalStep => ({ id: `pic-step-${Date.now()}-${++stepSequence}-${Math.random().toString(36).slice(2)}`, userId: "" });
export const emptyAssignment = (): PICAssignment => ({ ao: "", bpo: "", drafterUAM: "", drafterUAR: "",
    aoSteps: [{ id: "ao-initial", userId: "" }], bpoSteps: [{ id: "bpo-initial", userId: "" }], users: {}, history: [] });
export const insertApprovalStep = (steps: ApprovalStep[], index: number): ApprovalStep[] => {
    const next = [...steps]; next.splice(Math.max(0, Math.min(index + 1, next.length)), 0, createApprovalStep()); return next;
};
export const removeApprovalStep = (steps: ApprovalStep[], id: string): ApprovalStep[] =>
    steps.length <= 1 ? steps : steps.filter((step) => step.id !== id);
export const moveApprovalStep = (steps: ApprovalStep[], index: number, offset: number): ApprovalStep[] => {
    const target = index + offset;
    if (target < 0 || target >= steps.length || index < 0 || index >= steps.length) { return steps; }
    const next = [...steps]; [next[index], next[target]] = [next[target], next[index]]; return next;
};
export const assignmentFingerprint = (value: PICAssignment): string => JSON.stringify({
    drafterUAM: value.drafterUAM, drafterUAR: value.drafterUAR, aoSteps: value.aoSteps, bpoSteps: value.bpoSteps
});
const readSteps = (value: unknown, initialId: string, legacy: string): ApprovalStep[] => {
    if (value === undefined) { return [{ id: initialId, userId: legacy }]; }
    if (!Array.isArray(value) || !value.length || !value.every((step) => step &&
        typeof step.id === "string" && !!step.id && typeof step.userId === "string") ||
        new Set(value.map((step) => step.id)).size !== value.length) { throw new Error("Invalid approval steps"); }
    return value.map((step) => ({ id: step.id, userId: step.userId }));
};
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
        for (const key of ["oldAOSteps", "newAOSteps", "oldBPOSteps", "newBPOSteps"]) {
            if (entry[key] !== undefined) { readSteps(entry[key], "history", ""); }
        }
        for (const key of ["oldDrafterUAM", "newDrafterUAM", "oldDrafterUAR", "newDrafterUAR"]) {
            if (entry[key] !== undefined && typeof entry[key] !== "string") { throw new Error("Invalid history drafter"); }
        }
    }
    const aoSteps = readSteps(data.aoSteps, "ao-initial", data.ao);
    const bpoSteps = readSteps(data.bpoSteps, "bpo-initial", data.bpo);
    return { ao: aoSteps[0].userId, bpo: bpoSteps[0].userId, aoSteps, bpoSteps, drafterUAM: data.drafterUAM || "", drafterUAR: data.drafterUAR || "", users, history: data.history };
};
