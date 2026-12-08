import {
    AppUserAccessStatus,
    Role,
    UAMAppBaselineInterface,
    computeSlaDueDate,
    ensureAppBaseline,
    readUAMStore
} from "../uam/model";

export type ItemStatus = "Draft" | "Pending" | "Returned" | "Approved";
export type UARUserCategory = "USER_ACTIVE" | "USER_REVIEW";
export type UARItemActionType = "CERTIFY" | "DEACTIVATE_APP_USER" | "ACTIVATE_APP_USER";

export const UAR_FOLLOW_UP_ENTITY_GROUP: string = "UAR_FOLLOW_UP_ACTION";

export interface UARActionExtraConfigInterface {
    requiresTargetRole?: boolean;
    requiresBa?: boolean;
    requiresBaForUserReview?: boolean;
    maxBaOneYear?: boolean;
    requiresNde?: boolean;
    fullDeactivate?: boolean;
    directAppUserRemoval?: boolean;
}

/**
 * Dynamic List of Value (LoV) contract mirroring M_GENERAL_VARIABLE
 * (GET /api/uam-uar/v1/variables?entityGroup=UAR_FOLLOW_UP_ACTION&activeOnly=true).
 */
export interface GeneralVariableLoVInterface {
    entityGroup: string;
    variableCode: string;
    variableLabel: string;
    description: string;
    sortOrder: number;
    isActive: boolean;
    extraConfig: UARActionExtraConfigInterface;
}

// ponytail: Fase 1 prototype uses local seed matching GET /api/uam-uar/v1/variables; swap to live API in Fase 2.
const DEFAULT_UAR_FOLLOW_UP_LOV: GeneralVariableLoVInterface[] = [
    {
        description: "User tetap aktif sesuai penugasan (wajib BA Penugasan maks. 1 tahun untuk User Review).",
        entityGroup: UAR_FOLLOW_UP_ENTITY_GROUP,
        extraConfig: { maxBaOneYear: true, requiresBaForUserReview: true },
        isActive: true,
        sortOrder: 1,
        variableCode: "OK_ACCORDING_TO_ASSIGNMENT",
        variableLabel: "OK according to assignment"
    },
    {
        description: "Perubahan/penyesuaian role user (wajib mencantumkan role tujuan dan Berita Acara).",
        entityGroup: UAR_FOLLOW_UP_ENTITY_GROUP,
        extraConfig: { requiresBa: true, requiresTargetRole: true },
        isActive: true,
        sortOrder: 2,
        variableCode: "ROLE_MODIFICATION",
        variableLabel: "Role Modification"
    },
    {
        description: "Pengecualian khusus (dilengkapi NDE pengajuan dan Berita Acara Exception maks. 1 tahun).",
        entityGroup: UAR_FOLLOW_UP_ENTITY_GROUP,
        extraConfig: { maxBaOneYear: true, requiresBa: true, requiresNde: true },
        isActive: true,
        sortOrder: 3,
        variableCode: "REQUEST_EXCEPTION",
        variableLabel: "Request Exception"
    },
    {
        description: "Menghapus role spesifik tertentu tanpa menghapus user sepenuhnya dari aplikasi.",
        entityGroup: UAR_FOLLOW_UP_ENTITY_GROUP,
        extraConfig: { fullDeactivate: false },
        isActive: true,
        sortOrder: 4,
        variableCode: "DELETE_ROLE",
        variableLabel: "Delete Role"
    },
    {
        description: "Menghapus akses user dari aplikasi karena pensiun.",
        entityGroup: UAR_FOLLOW_UP_ENTITY_GROUP,
        extraConfig: { fullDeactivate: true },
        isActive: true,
        sortOrder: 5,
        variableCode: "DELETE_RETIREMENT",
        variableLabel: "Delete due to retirement"
    },
    {
        description: "Menghapus akses user karena tidak login lebih dari 90 hari.",
        entityGroup: UAR_FOLLOW_UP_ENTITY_GROUP,
        extraConfig: { fullDeactivate: true },
        isActive: true,
        sortOrder: 6,
        variableCode: "DELETE_INACTIVE_90_DAYS",
        variableLabel: "Delete for not logging in > 90 days"
    },
    {
        description: "Menghapus akses user karena jabatan/role tidak sesuai matriks UAM.",
        entityGroup: UAR_FOLLOW_UP_ENTITY_GROUP,
        extraConfig: { fullDeactivate: true },
        isActive: true,
        sortOrder: 7,
        variableCode: "DELETE_MISMATCH_UAM",
        variableLabel: "Delete because it doesn't match UAM"
    },
    {
        description: "Menghapus akses user karena mutasi, promosi, atau resign.",
        entityGroup: UAR_FOLLOW_UP_ENTITY_GROUP,
        extraConfig: { fullDeactivate: true },
        isActive: true,
        sortOrder: 8,
        variableCode: "DELETE_MUTATION_PROMOTION",
        variableLabel: "Delete due to mutation and/or promotion"
    },
    {
        description: "Menghapus/menonaktifkan akses user dari aplikasi secara langsung tanpa mengubah Position maupun Role.",
        entityGroup: UAR_FOLLOW_UP_ENTITY_GROUP,
        extraConfig: { directAppUserRemoval: true, fullDeactivate: true },
        isActive: true,
        sortOrder: 9,
        variableCode: "DELETE_USER_FROM_APPLICATION",
        variableLabel: "Delete User from Application"
    }
];

export const getUarFollowUpActionLoV = (): GeneralVariableLoVInterface[] =>
    DEFAULT_UAR_FOLLOW_UP_LOV
        .filter((item: GeneralVariableLoVInterface): boolean =>
            item.entityGroup === UAR_FOLLOW_UP_ENTITY_GROUP && item.isActive
        )
        .sort((a: GeneralVariableLoVInterface, b: GeneralVariableLoVInterface): number => a.sortOrder - b.sortOrder);

export const getFollowUpActionSpec = (code?: string): GeneralVariableLoVInterface | undefined =>
    getUarFollowUpActionLoV().find((item: GeneralVariableLoVInterface): boolean => item.variableCode === code);

export interface AccessItemInterface {
    id: string;
    targetUserId: string;
    nik: string;
    user: string;
    email: string;
    unit: string;
    roleId: string;
    role: string;
    position?: string;
    previousPosition?: string;
    appAccessStatus: AppUserAccessStatus;
    userCategory: UARUserCategory;
    actionType: UARItemActionType;
    followUpActionCode: string;
    targetRoleName?: string;
    supportingDocRef?: string;
    supportingDocValidUntil?: string;
    createdDate?: string;
    criteria?: string;
    exception?: string;
    comment?: string;
    lastLogin: string;
    recommendation: string;
    justification: string;
    status: ItemStatus;
    currentBpoStep: number;
    returnedFromStep?: number;
    returnedToStep?: number;
}

export interface HistoryInterface {
    action: string;
    actor: string;
    actorRole: "DRAFTER_UAR" | "BPO";
    stepOrder: number;
    returnedFromStep?: number;
    returnedToStep?: number;
    remarks: string;
    time: string;
    itemIds: string[];
}

export interface ReviewRequestInterface {
    id: string;
    application: string;
    applicationName: string;
    name: string;
    period: string;
    year: string;
    due: string;
    slaDueDate: string;
    nde: string;
    totalBpoSteps: number;
    returnCount: number;
    items: AccessItemInterface[];
    history: HistoryInterface[];
    createdAt: string;
    updatedAt: string;
    approvedAt?: string;
}

export interface UARStoreInterface {
    campaigns: ReviewRequestInterface[];
}

export const UAR_STORAGE_KEY: string = "wso2-console:uar-state:v1";

export const resolveFollowUpActionCode = (rawCode?: string, recommendation?: string): string => {
    if (rawCode && getFollowUpActionSpec(rawCode)) {
        return rawCode;
    }
    const codeNorm: string = (rawCode || "").toUpperCase();
    const recNorm: string = (recommendation || "").toLowerCase();

    if (codeNorm === "EXCEPTION" || recNorm.includes("exception") || recNorm.includes("pengecualian")) {
        return "REQUEST_EXCEPTION";
    }
    if (codeNorm === "MODIFY" || recNorm.includes("modif") || recNorm.includes("perubahan role") || recNorm.includes("ubah role")) {
        return "ROLE_MODIFICATION";
    }
    if (codeNorm === "REVOKE_ROLE" || recNorm.includes("delete role") || recNorm.includes("hapus role")) {
        return "DELETE_ROLE";
    }
    if (recNorm.includes("retire") || recNorm.includes("pensiun")) {
        return "DELETE_RETIREMENT";
    }
    if (recNorm.includes("90")) {
        return "DELETE_INACTIVE_90_DAYS";
    }
    if (recNorm.includes("uam")) {
        return "DELETE_MISMATCH_UAM";
    }
    if (recNorm.includes("muta") || recNorm.includes("promo") || recNorm.includes("resign")) {
        return "DELETE_MUTATION_PROMOTION";
    }
    if (
        codeNorm === "REMOVE_USER_FROM_APP"
        || codeNorm === "REVOKE"
        || recNorm.includes("from application")
        || recNorm.includes("langsung")
        || recNorm.includes("nonaktifkan")
    ) {
        return "DELETE_USER_FROM_APPLICATION";
    }

    return "OK_ACCORDING_TO_ASSIGNMENT";
};

/** Checks whether a BA validity date is valid and within 1 year of the reference date. */
export const isBaValidWithinOneYear = (validUntil: string | undefined, referenceDate: Date = new Date()): boolean => {
    if (!validUntil || !/^\d{4}-\d{2}-\d{2}$/.test(validUntil)) {
        return false;
    }
    const target: Date = new Date(`${validUntil}T00:00:00Z`);

    if (Number.isNaN(target.getTime())) {
        return false;
    }
    const todayUtc: Date = new Date(Date.UTC(
        referenceDate.getUTCFullYear(),
        referenceDate.getUTCMonth(),
        referenceDate.getUTCDate()
    ));
    const maxDate: Date = new Date(Date.UTC(
        referenceDate.getUTCFullYear() + 1,
        referenceDate.getUTCMonth(),
        referenceDate.getUTCDate()
    ));

    return target.getTime() >= todayUtc.getTime() && target.getTime() <= maxDate.getTime();
};

/**
 * Validates an individual UAR User x Role item before Submit:
 * - Enforces target role + BA (ROLE_MODIFICATION)
 * - Enforces BA <= 1 year (REQUEST_EXCEPTION, and OK_ACCORDING_TO_ASSIGNMENT when userCategory is USER_REVIEW)
 * - Enforces NDE (REQUEST_EXCEPTION)
 */
export const validateUARItemForSubmit = (
    item: AccessItemInterface,
    campaignNde: string,
    referenceDate: Date = new Date()
): string | null => {
    if (!item.justification.trim()) {
        return `${item.user} (${item.role}): Justifikasi wajib diisi.`;
    }

    const code: string = resolveFollowUpActionCode(item.followUpActionCode, item.recommendation);
    const spec: GeneralVariableLoVInterface | undefined = getFollowUpActionSpec(code);

    if (!spec) {
        return `${item.user} (${item.role}): Pilih salah satu dari 9 opsi tindak lanjut UAR.`;
    }

    const needsBa: boolean = Boolean(
        spec.extraConfig.requiresBa
        || (spec.extraConfig.requiresBaForUserReview && item.userCategory === "USER_REVIEW")
    );

    if (spec.extraConfig.requiresTargetRole && !item.targetRoleName?.trim()) {
        return `${item.user} (${item.role}): Role tujuan wajib diisi untuk Role Modification.`;
    }

    if (needsBa && !item.supportingDocRef?.trim()) {
        return `${item.user} (${item.role}): Referensi Berita Acara (BA) wajib dilampirkan untuk ${spec.variableLabel}.`;
    }

    if (spec.extraConfig.requiresNde && !campaignNde.trim() && !item.supportingDocRef?.toUpperCase().includes("NDE")) {
        return `${item.user} (${item.role}): Request Exception wajib mencantumkan nomor NDE dan BA Exception.`;
    }

    if (needsBa && spec.extraConfig.maxBaOneYear) {
        if (!item.supportingDocValidUntil) {
            return `${item.user} (${item.role}): Masa berlaku BA wajib diisi (maksimal 1 tahun).`;
        }
        if (!isBaValidWithinOneYear(item.supportingDocValidUntil, referenceDate)) {
            return `${item.user} (${item.role}): Masa berlaku BA tidak boleh lewat dari hari ini atau melebihi 1 tahun.`;
        }
    }

    return null;
};

export const readUARStore = (): UARStoreInterface => {
    try {
        const raw: string | null = window.localStorage.getItem(UAR_STORAGE_KEY);

        if (!raw) {
            return { campaigns: [] };
        }
        const parsed: Partial<UARStoreInterface> = JSON.parse(raw) as Partial<UARStoreInterface>;
        const rawCampaigns: unknown[] = Array.isArray(parsed.campaigns) ? parsed.campaigns : [];

        return {
            campaigns: rawCampaigns
                .filter((entry: unknown): boolean => Boolean(entry) && typeof entry === "object")
                .map((entry: unknown): ReviewRequestInterface => {
                    const obj: ReviewRequestInterface = entry as ReviewRequestInterface;
                    const slaDueDate: string = obj.slaDueDate || computeSlaDueDate(obj.year, obj.period);
                    const normalizedItems: AccessItemInterface[] = Array.isArray(obj.items)
                        ? obj.items.map((it: AccessItemInterface): AccessItemInterface => {
                            const code: string = resolveFollowUpActionCode(
                                it.followUpActionCode,
                                it.recommendation
                            );
                            const spec: GeneralVariableLoVInterface | undefined = getFollowUpActionSpec(code);
                            const userCategory: UARUserCategory = it.userCategory === "USER_REVIEW"
                                || it.userCategory === "USER_ACTIVE"
                                ? it.userCategory
                                : code === "OK_ACCORDING_TO_ASSIGNMENT"
                                    ? "USER_ACTIVE"
                                    : "USER_REVIEW";
                            const actionType: UARItemActionType = code === "DELETE_USER_FROM_APPLICATION"
                                ? "DEACTIVATE_APP_USER"
                                : it.actionType === "DEACTIVATE_APP_USER" || it.actionType === "ACTIVATE_APP_USER"
                                    ? it.actionType
                                    : "CERTIFY";

                            return {
                                ...it,
                                actionType,
                                followUpActionCode: code,
                                recommendation: spec ? spec.variableLabel : it.recommendation,
                                userCategory
                            };
                        })
                        : [];

                    return {
                        application: obj.application,
                        applicationName: obj.applicationName,
                        approvedAt: obj.approvedAt,
                        createdAt: obj.createdAt,
                        due: slaDueDate,
                        history: Array.isArray(obj.history) ? obj.history : [],
                        id: obj.id,
                        items: normalizedItems,
                        name: obj.name,
                        nde: obj.nde || "",
                        period: obj.period,
                        returnCount: obj.returnCount || 0,
                        slaDueDate,
                        totalBpoSteps: obj.totalBpoSteps || 1,
                        updatedAt: obj.updatedAt,
                        year: obj.year
                    };
                })
        };
    } catch {
        return { campaigns: [] };
    }
};

export const writeUARStore = (store: UARStoreInterface): void => {
    window.localStorage.setItem(UAR_STORAGE_KEY, JSON.stringify(store));
};

const isInactiveOver90Days = (lastLogin: string, referenceDate: Date = new Date()): boolean => {
    const dt: Date = new Date(lastLogin);

    if (Number.isNaN(dt.getTime())) {
        return false;
    }

    return (referenceDate.getTime() - dt.getTime()) / (1000 * 60 * 60 * 24) > 90;
};

const DEMO_FALLBACK_ROLES: Role[] = [
    { id: "role-viewer", name: "Viewer" },
    { id: "role-editor", name: "Editor" },
    { id: "role-approver", name: "Approver" }
];

/**
 * Pulls user access baseline from UAM store and expands each (User x Role) into 1 distinct row.
 * If a user holds N roles in the application, N separate AccessItemInterface rows are generated.
 */
export const populateItemsFromUAM = (applicationId: string, liveRoles?: Role[]): AccessItemInterface[] => {
    const uamStore = readUAMStore();
    const initialBaseline: UAMAppBaselineInterface = ensureAppBaseline(
        uamStore,
        applicationId,
        liveRoles && liveRoles.length > 0 ? liveRoles : undefined
    );
    const effectiveRoles: Role[] = initialBaseline.roles.length > 0
        ? initialBaseline.roles
        : DEMO_FALLBACK_ROLES;
    const baseline: UAMAppBaselineInterface = initialBaseline.roles.length > 0
        ? initialBaseline
        : ensureAppBaseline(uamStore, applicationId, effectiveRoles);

    const items: AccessItemInterface[] = [];
    let seq: number = 1;

    baseline.appUsers.forEach((user, userIdx: number): void => {
        const defaultRoleSlice: string[] = userIdx === 0
            ? effectiveRoles.slice(0, Math.min(3, effectiveRoles.length)).map((r: Role): string => r.id)
            : effectiveRoles.slice(0, Math.min(2, effectiveRoles.length)).map((r: Role): string => r.id);
        const roleList: string[] = user.roleIds.length > 0 ? user.roleIds : defaultRoleSlice;

        for (const roleId of roleList) {
            const roleName: string =
                effectiveRoles.find((r: Role): boolean => r.id === roleId)?.name || roleId;
            const isInactiveStatus: boolean = user.status === "INACTIVE";
            const inactive90d: boolean = isInactiveOver90Days(user.lastLogin);
            const hasPositionChange: boolean = Boolean(user.previousPositionName);
            const isReview: boolean = isInactiveStatus || inactive90d || hasPositionChange;

            const actionCode: string = hasPositionChange
                ? "DELETE_MUTATION_PROMOTION"
                : inactive90d
                    ? "DELETE_INACTIVE_90_DAYS"
                    : isInactiveStatus
                        ? "DELETE_USER_FROM_APPLICATION"
                        : "OK_ACCORDING_TO_ASSIGNMENT";
            const spec: GeneralVariableLoVInterface | undefined = getFollowUpActionSpec(actionCode);
            const criteria: string = hasPositionChange
                ? "Mutasi / promosi jabatan"
                : inactive90d
                    ? "Tidak login > 90 hari"
                    : isInactiveStatus
                        ? "Status aplikasi INACTIVE"
                        : "Sesuai baseline UAM";

            items.push({
                actionType: actionCode === "DELETE_USER_FROM_APPLICATION" ? "DEACTIVATE_APP_USER" : "CERTIFY",
                appAccessStatus: user.status,
                comment: "",
                createdDate: user.createdDate,
                criteria,
                currentBpoStep: 0,
                email: user.email,
                exception: "None",
                followUpActionCode: actionCode,
                id: `uar-item-${seq++}`,
                justification: isReview
                    ? `Perlu tindak lanjut User Review (${criteria}).`
                    : "User aktif sesuai baseline UAM.",
                lastLogin: user.lastLogin,
                nik: user.nik,
                position: `${user.positionName} (${user.positionCode})`,
                previousPosition: user.previousPositionName || "—",
                recommendation: spec ? spec.variableLabel : "OK according to assignment",
                role: roleName,
                roleId,
                status: "Draft",
                targetUserId: user.userId,
                unit: user.unit,
                user: user.displayName,
                userCategory: isReview ? "USER_REVIEW" : "USER_ACTIVE"
            });
        }
    });

    return items;
};

export const requestStatus = (request: ReviewRequestInterface): ItemStatus => {
    if (!request.items.length) {
        return "Draft";
    }
    if (request.items.every((item: AccessItemInterface): boolean => item.status === "Approved")) {
        return "Approved";
    }
    if (request.items.some((item: AccessItemInterface): boolean => item.status === "Returned")) {
        return "Returned";
    }
    if (request.items.some((item: AccessItemInterface): boolean => item.status === "Pending")) {
        return "Pending";
    }

    return "Draft";
};

export interface UARActorContextInterface {
    role: "DRAFTER_UAR" | "BPO";
    step: number;
}

/**
 * Active-Holder Editing rule (item level):
 * - Approved items are always read-only.
 * - Step 0 (Draft or Returned to Drafter): editable only by Drafter UAR.
 * - Step k (1..N, Pending or Returned to BPO k): editable only by BPO on step k.
 */
export const canEditUARItem = (
    item: AccessItemInterface | undefined,
    actor: UARActorContextInterface | undefined
): boolean => {
    if (!item || !actor || item.status === "Approved") {
        return false;
    }
    if (item.currentBpoStep === 0) {
        return actor.role === "DRAFTER_UAR" && (item.status === "Draft" || item.status === "Returned");
    }

    return (
        actor.role === "BPO"
        && actor.step === item.currentBpoStep
        && (item.status === "Pending" || item.status === "Returned")
    );
};

/**
 * Active-Holder Editing rule (campaign/request level):
 * - Approved campaigns are always read-only.
 * - Empty campaign (before populate) is editable only by Drafter UAR.
 * - Otherwise true if at least one review item is at the actor's active step.
 */
export const canEditUARRequest = (
    request: ReviewRequestInterface | undefined,
    actor: UARActorContextInterface | undefined
): boolean => {
    if (!request || !actor || requestStatus(request) === "Approved") {
        return false;
    }
    if (request.items.length === 0) {
        return actor.role === "DRAFTER_UAR";
    }

    return request.items.some((item: AccessItemInterface): boolean => canEditUARItem(item, actor));
};

export interface UARItemRevisionDiffInterface {
    itemIds: string[];
    summary: string;
}

/**
 * Computes human-readable diffs for editable UAR items modified by the active holder.
 */
export const diffUARItems = (
    baselineItems: AccessItemInterface[],
    currentItems: AccessItemInterface[],
    actor: UARActorContextInterface | undefined
): UARItemRevisionDiffInterface | null => {
    if (!actor) {
        return null;
    }
    const baselineById: Map<string, AccessItemInterface> = new Map(
        baselineItems.map((entry: AccessItemInterface): [ string, AccessItemInterface ] => [ entry.id, entry ])
    );
    const changedIds: string[] = [];
    const descriptions: string[] = [];

    for (const current of currentItems) {
        if (!canEditUARItem(current, actor)) {
            continue;
        }
        const before: AccessItemInterface | undefined = baselineById.get(current.id);

        if (!before) {
            continue;
        }
        const beforeCode: string = resolveFollowUpActionCode(before.followUpActionCode, before.recommendation);
        const afterCode: string = resolveFollowUpActionCode(current.followUpActionCode, current.recommendation);
        const actionChanged: boolean = beforeCode !== afterCode;
        const detailsChanged: boolean =
            (before.justification || "").trim() !== (current.justification || "").trim()
            || (before.targetRoleName || "").trim() !== (current.targetRoleName || "").trim()
            || (before.supportingDocRef || "").trim() !== (current.supportingDocRef || "").trim()
            || (before.supportingDocValidUntil || "").trim() !== (current.supportingDocValidUntil || "").trim();

        if (!actionChanged && !detailsChanged) {
            continue;
        }
        changedIds.push(current.id);
        const beforeLabel: string = getFollowUpActionSpec(beforeCode)?.variableLabel || beforeCode;
        const afterLabel: string = getFollowUpActionSpec(afterCode)?.variableLabel || afterCode;

        if (actionChanged) {
            descriptions.push(
                `${current.user} (${current.role}): ${beforeLabel} → ${afterLabel}${
                    detailsChanged ? " (+ detail diperbarui)" : ""
                }`
            );
        } else {
            descriptions.push(`${current.user} (${current.role}): keterangan/dokumen diperbarui`);
        }
    }

    if (changedIds.length === 0) {
        return null;
    }

    return {
        itemIds: changedIds,
        summary: descriptions.join("; ")
    };
};

export interface UARRevisionLogParamsInterface {
    actorName: string;
    actorRole: "DRAFTER_UAR" | "BPO";
    actorStep: number;
}

/**
 * Appends a revision audit entry to campaign.history when the active holder modifies review items.
 */
export const appendUARRevisionLog = (
    campaign: ReviewRequestInterface,
    baselineItems: AccessItemInterface[],
    params: UARRevisionLogParamsInterface
): ReviewRequestInterface => {
    const diff: UARItemRevisionDiffInterface | null = diffUARItems(baselineItems, campaign.items, {
        role: params.actorRole,
        step: params.actorStep
    });

    if (!diff) {
        return campaign;
    }
    const now: string = new Date().toISOString();
    const event: HistoryInterface = {
        action: params.actorRole === "BPO"
            ? `Revisi Item UAR (BPO ${params.actorStep})`
            : "Revisi Item UAR (Drafter UAR)",
        actor: params.actorName,
        actorRole: params.actorRole,
        itemIds: diff.itemIds,
        remarks: diff.summary,
        stepOrder: params.actorStep,
        time: now
    };

    return {
        ...campaign,
        history: [ ...campaign.history, event ],
        updatedAt: now
    };
};

export interface UARActionParamsInterface {
    action: "SUBMIT" | "APPROVE" | "RETURN";
    itemIds: string[];
    actorName: string;
    actorRole: "DRAFTER_UAR" | "BPO";
    actorStep: number;
    remarks?: string;
}

/**
 * Applies UAR item-level & bulk transitions including Hierarchical Step-by-Step Return:
 * BPO N to BPO (N-1) to ... to BPO 1 to Drafter UAR (step 0).
 * Workflow ends at Approved as manual handover authorization for IT Telin.
 */
export const applyUARAction = (
    campaign: ReviewRequestInterface,
    params: UARActionParamsInterface
): ReviewRequestInterface => {
    const now: string = new Date().toISOString();
    const trimmedRemarks: string = params.remarks?.trim() || "";
    const idSet: Set<string> = new Set(params.itemIds);

    if (idSet.size === 0) {
        return campaign;
    }

    if (params.action === "RETURN" && (!trimmedRemarks || params.actorRole !== "BPO" || params.actorStep < 1)) {
        return campaign;
    }

    const processedIds: string[] = [];
    const nextItems: AccessItemInterface[] = campaign.items.map(
        (item: AccessItemInterface): AccessItemInterface => {
            if (!idSet.has(item.id)) {
                return item;
            }

            if (params.action === "SUBMIT") {
                if (
                    params.actorRole !== "DRAFTER_UAR" ||
                    item.currentBpoStep !== 0 ||
                    (item.status !== "Draft" && item.status !== "Returned")
                ) {
                    return item;
                }
                processedIds.push(item.id);

                return {
                    ...item,
                    currentBpoStep: 1,
                    returnedFromStep: undefined,
                    returnedToStep: undefined,
                    status: "Pending"
                };
            }

            if (params.action === "APPROVE") {
                if (
                    params.actorRole !== "BPO" ||
                    item.currentBpoStep !== params.actorStep ||
                    (item.status !== "Pending" && item.status !== "Returned")
                ) {
                    return item;
                }
                processedIds.push(item.id);
                const isFinal: boolean = params.actorStep >= campaign.totalBpoSteps;

                return {
                    ...item,
                    currentBpoStep: isFinal ? campaign.totalBpoSteps : params.actorStep + 1,
                    returnedFromStep: undefined,
                    returnedToStep: undefined,
                    status: isFinal ? "Approved" : "Pending"
                };
            }

            // Hierarchical RETURN: BPO m -> BPO (m-1), or BPO 1 -> Drafter UAR (step 0)
            if (
                item.currentBpoStep !== params.actorStep ||
                (item.status !== "Pending" && item.status !== "Returned")
            ) {
                return item;
            }
            processedIds.push(item.id);
            const targetStep: number = params.actorStep - 1;

            return {
                ...item,
                currentBpoStep: targetStep,
                returnedFromStep: params.actorStep,
                returnedToStep: targetStep,
                status: "Returned"
            };
        }
    );

    if (processedIds.length === 0) {
        return campaign;
    }

    const targetStepOnReturn: number | undefined = params.action === "RETURN" ? params.actorStep - 1 : undefined;
    const actionLabel: string = params.action === "SUBMIT"
        ? "Submit ke BPO 1"
        : params.action === "APPROVE"
            ? params.actorStep >= campaign.totalBpoSteps
                ? `Final Approve (BPO ${params.actorStep})`
                : `Approve (BPO ${params.actorStep} → BPO ${params.actorStep + 1})`
            : `Return (BPO ${params.actorStep} → ${
                targetStepOnReturn === 0 ? "Drafter UAR" : `BPO ${targetStepOnReturn}`
            })`;

    const event: HistoryInterface = {
        action: actionLabel,
        actor: params.actorName,
        actorRole: params.actorRole,
        itemIds: processedIds,
        remarks: trimmedRemarks,
        returnedFromStep: params.action === "RETURN" ? params.actorStep : undefined,
        returnedToStep: targetStepOnReturn,
        stepOrder: params.actorStep,
        time: now
    };

    const nextCampaign: ReviewRequestInterface = {
        ...campaign,
        history: [ ...campaign.history, event ],
        items: nextItems,
        returnCount: params.action === "RETURN" ? campaign.returnCount + 1 : campaign.returnCount,
        updatedAt: now
    };

    const allApproved: boolean = requestStatus(nextCampaign) === "Approved";

    return {
        ...nextCampaign,
        approvedAt: allApproved ? now : nextCampaign.approvedAt
    };
};

const sanitizeCsvCell = (value: string): string => {
    const safe: string = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(value) ? `'${value}` : value;

    return `"${safe.replace(/"/g, "\"\"")}"`;
};

export const uarCampaignCsv = (campaign: ReviewRequestInterface): string => {
    const headers: string[] = [
        "Campaign ID",
        "Aplikasi",
        "Periode",
        "SLA Pelaporan",
        "NDE",
        "NIK",
        "User",
        "Position",
        "Role",
        "App Access Status",
        "Kategori User",
        "Kode Tindak Lanjut",
        "Tindak Lanjut UAR",
        "Role Tujuan",
        "Ref BA / NDE",
        "Masa Berlaku BA",
        "Justification",
        "Status",
        "Step BPO"
    ];
    const rows: string[][] = [
        headers,
        ...campaign.items.map((item: AccessItemInterface): string[] => [
            campaign.id,
            campaign.applicationName,
            `${campaign.period} ${campaign.year}`,
            campaign.slaDueDate,
            campaign.nde || "—",
            item.nik,
            item.user,
            item.position || "—",
            item.role,
            item.appAccessStatus,
            item.userCategory === "USER_REVIEW" ? "User Review" : "User Active",
            item.followUpActionCode,
            item.recommendation,
            item.targetRoleName || "—",
            item.supportingDocRef || "—",
            item.supportingDocValidUntil || "—",
            item.justification,
            item.status,
            item.status === "Approved"
                ? "Final Approved"
                : item.currentBpoStep === 0
                    ? "Drafter UAR"
                    : `BPO ${item.currentBpoStep}/${campaign.totalBpoSteps}`
        ])
    ];

    return rows.map((row: string[]): string => row.map(sanitizeCsvCell).join(",")).join("\n");
};
