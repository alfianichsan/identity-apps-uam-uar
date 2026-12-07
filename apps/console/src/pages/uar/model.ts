import {
    AppUserAccessStatus,
    AppUserMappingInterface,
    Role,
    UAMAppBaselineInterface,
    ensureAppBaseline,
    readUAMStore
} from "../uam/model";

export type ItemStatus = "Draft" | "Pending" | "Returned" | "Approved";

export type Recommendation =
    | "Retain"
    | "Revoke"
    | "Modify"
    | "User active"
    | "OK according to assignment"
    | "Delete due to retirement"
    | "Delete for not logging in > 90 days"
    | "Delete because it does not match UAM"
    | "Role modification"
    | "Delete role"
    | "Delete due to mutation and/or promotion"
    | "Request exception";

export const RECOMMENDATION_OPTIONS: Recommendation[] = [
    "User active",
    "OK according to assignment",
    "Delete due to retirement",
    "Delete for not logging in > 90 days",
    "Delete because it does not match UAM",
    "Role modification",
    "Delete role",
    "Delete due to mutation and/or promotion",
    "Request exception",
    "Retain",
    "Revoke",
    "Modify"
];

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
    createdDate?: string;
    criteria?: string;
    exception?: string;
    comment?: string;
    lastLogin: string;
    recommendation: Recommendation;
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

export const readUARStore = (): UARStoreInterface => {
    try {
        const raw: string | null = window.localStorage.getItem(UAR_STORAGE_KEY);

        if (!raw) {
            return { campaigns: [] };
        }
        const parsed: Partial<UARStoreInterface> = JSON.parse(raw) as Partial<UARStoreInterface>;

        return {
            campaigns: Array.isArray(parsed.campaigns) ? parsed.campaigns : []
        };
    } catch {
        return { campaigns: [] };
    }
};

export const writeUARStore = (store: UARStoreInterface): void => {
    window.localStorage.setItem(UAR_STORAGE_KEY, JSON.stringify(store));
};

/** Pulls user access baseline from UAM store (preserving appAccessStatus ACTIVE/INACTIVE + intact Position/Role). */
export const populateItemsFromUAM = (applicationId: string): AccessItemInterface[] => {
    const baseline: UAMAppBaselineInterface = ensureAppBaseline(readUAMStore(), applicationId);
    const items: AccessItemInterface[] = [];
    let seq: number = 1;

    for (const user of baseline.appUsers) {
        const roleList: string[] = user.roleIds.length > 0
            ? user.roleIds
            : baseline.roles.length > 0
                ? [ baseline.roles[0].id ]
                : [ "unassigned" ];

        for (const roleId of roleList) {
            const roleName: string = roleId === "unassigned"
                ? "Belum ada role"
                : baseline.roles.find((r: Role): boolean => r.id === roleId)?.name || roleId;
            const isInactive: boolean = user.status === "INACTIVE";
            const criteria: string = isInactive
                ? "App user deactivated (FR-06)"
                : user.previousPositionName
                    ? "Position changed"
                    : "User active";
            const defaultRec: Recommendation = isInactive
                ? "Retain"
                : user.previousPositionName
                    ? "Delete because it does not match UAM"
                    : "OK according to assignment";

            items.push({
                appAccessStatus: user.status,
                comment: "",
                createdDate: user.createdDate,
                criteria,
                currentBpoStep: 0,
                email: user.email,
                exception: "None",
                id: `uar-item-${seq++}`,
                justification: isInactive
                    ? "User nonaktif pada level aplikasi sesuai UAM; Position & Role utuh."
                    : "Akses sesuai baseline UAM aktif.",
                lastLogin: user.lastLogin,
                nik: user.nik,
                position: `${user.positionName} (${user.positionCode})`,
                previousPosition: user.previousPositionName || "—",
                recommendation: defaultRec,
                role: roleName,
                roleId,
                status: "Draft",
                targetUserId: user.userId,
                unit: user.unit,
                user: user.displayName
            });
        }
    }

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
 * BPO N -> BPO (N-1) -> ... -> BPO 1 -> Drafter UAR (step 0).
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

    let processedIds: string[] = [];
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

    const updated: ReviewRequestInterface = {
        ...campaign,
        history: [ ...campaign.history, event ],
        items: nextItems,
        returnCount: params.action === "RETURN" ? campaign.returnCount + 1 : campaign.returnCount,
        updatedAt: now
    };

    if (requestStatus(updated) === "Approved") {
        updated.approvedAt = now;
    }

    return updated;
};

export const uarCampaignCsv = (campaign: ReviewRequestInterface): string => {
    const sanitize = (cell: string): string =>
        `"${(/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(cell) ? `'${cell}` : cell).replace(/"/g, "\"\"")}"`;
    const rows: string[][] = [
        [
            "Campaign ID",
            "Aplikasi",
            "Periode",
            "NDE",
            "NIK",
            "User",
            "Email",
            "Unit",
            "Position",
            "Role",
            "App Access Status",
            "Last Login",
            "Recommendation",
            "Justification",
            "Status"
        ],
        ...campaign.items.map((item: AccessItemInterface): string[] => [
            campaign.id,
            campaign.applicationName,
            `${campaign.period} ${campaign.year}`,
            campaign.nde || "—",
            item.nik,
            item.user,
            item.email,
            item.unit,
            item.position || "—",
            item.role,
            item.appAccessStatus,
            item.lastLogin,
            item.recommendation,
            item.justification,
            item.status
        ])
    ];

    return `\uFEFF${rows.map((row: string[]): string => row.map(sanitize).join(",")).join("\r\n")}`;
};

export type { AppUserMappingInterface };
