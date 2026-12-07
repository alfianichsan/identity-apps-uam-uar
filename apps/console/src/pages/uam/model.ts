export interface Role {
    id: string;
    name: string;
}

export interface Position {
    id: string;
    name: string;
    unit?: string;
}

export interface MatrixRow {
    position: Position;
    counts: Map<string, number>;
}

export type Status = "Draft" | "Pending" | "Approved" | "Returned";
export type UAMRequestType = "MATRIX_REVIEW" | "ACCESS_CHANGE" | "USER_APP_STATUS_CHANGE";
export type AppUserAccessStatus = "ACTIVE" | "INACTIVE";
export type DirectUserActionType = "DEACTIVATE_APP_USER" | "ACTIVATE_APP_USER";

export interface AppUserMappingInterface {
    userId: string;
    nik: string;
    displayName: string;
    email: string;
    unit: string;
    positionCode: string;
    positionName: string;
    previousPositionName?: string;
    roleIds: string[];
    status: AppUserAccessStatus;
    createdDate: string;
    lastLogin: string;
    remarks: string;
    updatedAt: string;
}

export interface UserStatusChangeDetailInterface {
    targetUserId: string;
    displayName: string;
    action: DirectUserActionType;
    effectiveDate: string;
    reason: string;
    handoverApplied?: boolean;
}

export interface ApprovalEvent {
    action: string;
    actor: string;
    actorRole: "DRAFTER_UAM" | "AO";
    stepOrder: number;
    at: string;
    from?: Status;
    to: Status;
    returnedFromStep?: number;
    returnedToStep?: number;
    remarks?: string;
}

export interface UAMRequest {
    id: string;
    applicationId: string;
    applicationName: string;
    name: string;
    requestType: UAMRequestType;
    reviewYear: string;
    reviewPeriod: string;
    dueDate?: string;
    roles: Role[];
    positions: Position[];
    matrixCounts: Record<string, Record<string, number>>;
    userStatusChange?: UserStatusChangeDetailInterface;
    status: Status;
    currentStepOrder: number;
    totalSteps: number;
    returnedFromStep?: number;
    returnedToStep?: number;
    returnCount: number;
    history: ApprovalEvent[];
    createdAt: string;
    updatedAt: string;
    approvedAt?: string;
}

export interface UAMAppBaselineInterface {
    applicationId: string;
    roles: Role[];
    positions: Position[];
    matrixCounts: Record<string, Record<string, number>>;
    appUsers: AppUserMappingInterface[];
}

export interface UAMStoreInterface {
    baselines: Record<string, UAMAppBaselineInterface>;
    requests: UAMRequest[];
}

export const UAM_STORAGE_KEY: string = "wso2-console:uam-state:v1";

export const DEFAULT_UAM_ROLES: Role[] = [
    { id: "viewer", name: "Viewer" },
    { id: "editor", name: "Editor" },
    { id: "approver", name: "Approver" }
];

export const DEFAULT_UAM_POSITIONS: Position[] = [
    { id: "POS-101", name: "Finance Analyst", unit: "Corporate Finance" },
    { id: "POS-102", name: "Finance Supervisor", unit: "Corporate Finance" },
    { id: "POS-205", name: "Operations Supervisor", unit: "Service Operations" }
];

const sanitizeCsvCell = (value: string): string => {
    const safe: string = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(value) ? `'${value}` : value;

    return `"${safe.replace(/"/g, "\"\"")}"`;
};

export const matrixToRows = (
    positions: Position[],
    matrixCounts: Record<string, Record<string, number>>
): MatrixRow[] =>
    positions.map((position: Position): MatrixRow => ({
        counts: new Map<string, number>(Object.entries(matrixCounts[position.id] ?? {})),
        position
    }));

export const countUsersInMatrix = (
    positions: Position[],
    roles: Role[],
    appUsers: AppUserMappingInterface[]
): Record<string, Record<string, number>> => {
    const counts: Record<string, Record<string, number>> = {};

    for (const position of positions) {
        counts[position.id] = {};
        for (const role of roles) {
            counts[position.id][role.id] = appUsers.filter(
                (user: AppUserMappingInterface): boolean =>
                    user.positionCode === position.id && user.roleIds.includes(role.id)
            ).length;
        }
    }

    return counts;
};

export const defaultBaselineForApp = (applicationId: string, wso2Roles?: Role[]): UAMAppBaselineInterface => {
    const roles: Role[] = wso2Roles && wso2Roles.length > 0 ? wso2Roles : DEFAULT_UAM_ROLES;
    const role1: string = roles[0].id;
    const role2: string = roles[1]?.id ?? role1;
    const role3: string = roles[2]?.id ?? role2;
    const now: string = new Date().toISOString();

    const appUsers: AppUserMappingInterface[] = [
        {
            createdDate: "2025-01-15",
            displayName: "Andi Pratama",
            email: "andi.pratama@telin.net",
            lastLogin: "2026-12-01",
            nik: "901234",
            positionCode: "POS-101",
            positionName: "Finance Analyst",
            remarks: "Aktif sesuai baseline UAM",
            roleIds: [ role1, role2 ],
            status: "ACTIVE",
            unit: "Corporate Finance",
            updatedAt: now,
            userId: "u-telin-901234"
        },
        {
            createdDate: "2025-02-10",
            displayName: "Dina Putri",
            email: "dina.putri@telin.net",
            lastLogin: "2026-06-05",
            nik: "901567",
            positionCode: "POS-205",
            positionName: "Operations Supervisor",
            previousPositionName: "Operations Analyst",
            remarks: "Aktif — perlu review berkala",
            roleIds: [ role1, role3 ],
            status: "ACTIVE",
            unit: "Service Operations",
            updatedAt: now,
            userId: "u-telin-901567"
        },
        {
            createdDate: "2025-03-20",
            displayName: "Rizky Saputra",
            email: "rizky.saputra@telin.net",
            lastLogin: "2026-11-28",
            nik: "901888",
            positionCode: "POS-102",
            positionName: "Finance Supervisor",
            remarks: "Aktif sesuai baseline UAM",
            roleIds: [ role1, role3 ],
            status: "ACTIVE",
            unit: "Corporate Finance",
            updatedAt: now,
            userId: "u-telin-901888"
        }
    ];

    return {
        applicationId,
        appUsers,
        matrixCounts: countUsersInMatrix(DEFAULT_UAM_POSITIONS, roles, appUsers),
        positions: DEFAULT_UAM_POSITIONS,
        roles
    };
};

export const readUAMStore = (): UAMStoreInterface => {
    try {
        const raw: string | null = window.localStorage.getItem(UAM_STORAGE_KEY);

        if (!raw) {
            return { baselines: {}, requests: [] };
        }
        const parsed: Partial<UAMStoreInterface> = JSON.parse(raw) as Partial<UAMStoreInterface>;

        return {
            baselines: parsed.baselines && typeof parsed.baselines === "object" ? parsed.baselines : {},
            requests: Array.isArray(parsed.requests) ? parsed.requests : []
        };
    } catch {
        return { baselines: {}, requests: [] };
    }
};

export const writeUAMStore = (store: UAMStoreInterface): void => {
    window.localStorage.setItem(UAM_STORAGE_KEY, JSON.stringify(store));
};

export const ensureAppBaseline = (
    store: UAMStoreInterface,
    applicationId: string,
    wso2Roles?: Role[]
): UAMAppBaselineInterface => {
    const existing: UAMAppBaselineInterface | undefined = store.baselines[applicationId];

    if (!existing) {
        return defaultBaselineForApp(applicationId, wso2Roles);
    }

    if (wso2Roles && wso2Roles.length > 0) {
        const existingRoleIds: Set<string> = new Set(existing.roles.map((role: Role): string => role.id));
        const hasNewRoles: boolean = wso2Roles.some((role: Role): boolean => !existingRoleIds.has(role.id));

        if (hasNewRoles) {
            const mergedRoles: Role[] = [
                ...existing.roles,
                ...wso2Roles.filter((role: Role): boolean => !existingRoleIds.has(role.id))
            ];

            return { ...existing, roles: mergedRoles };
        }
    }

    return existing;
};

export interface UAMActionParamsInterface {
    action: "SUBMIT" | "RESUBMIT" | "APPROVE" | "RETURN";
    actorName: string;
    actorRole: "DRAFTER_UAM" | "AO";
    actorStep: number;
    remarks?: string;
}

/**
 * Applies UAM state transitions including Hierarchical Step-by-Step Return:
 * AO N -> AO (N-1) -> ... -> AO 1 -> Drafter UAM (step 0).
 */
export const applyUAMAction = (request: UAMRequest, params: UAMActionParamsInterface): UAMRequest => {
    const now: string = new Date().toISOString();
    const trimmedRemarks: string = params.remarks?.trim() || "";

    if (params.action === "SUBMIT" || params.action === "RESUBMIT") {
        if (
            params.actorRole !== "DRAFTER_UAM" ||
            request.currentStepOrder !== 0 ||
            (request.status !== "Draft" && request.status !== "Returned")
        ) {
            return request;
        }
        const event: ApprovalEvent = {
            action: request.status === "Returned" ? "Resubmit ke AO 1" : "Submit ke AO 1",
            actor: params.actorName,
            actorRole: "DRAFTER_UAM",
            at: now,
            from: request.status,
            remarks: trimmedRemarks || undefined,
            stepOrder: 0,
            to: "Pending"
        };

        return {
            ...request,
            currentStepOrder: 1,
            history: [ ...request.history, event ],
            returnedFromStep: undefined,
            returnedToStep: undefined,
            status: "Pending",
            updatedAt: now
        };
    }

    if (params.action === "APPROVE") {
        if (
            params.actorRole !== "AO" ||
            params.actorStep !== request.currentStepOrder ||
            params.actorStep < 1 ||
            (request.status !== "Pending" && request.status !== "Returned")
        ) {
            return request;
        }
        const isFinalStep: boolean = params.actorStep >= request.totalSteps;
        const nextStatus: Status = isFinalStep ? "Approved" : "Pending";
        const nextStep: number = isFinalStep ? request.totalSteps : params.actorStep + 1;
        const event: ApprovalEvent = {
            action: isFinalStep
                ? `Final Approve (AO ${params.actorStep})`
                : request.status === "Returned"
                    ? `Teruskan ulang ke AO ${nextStep}`
                    : `Approve (AO ${params.actorStep} → AO ${nextStep})`,
            actor: params.actorName,
            actorRole: "AO",
            at: now,
            from: request.status,
            remarks: trimmedRemarks || undefined,
            stepOrder: params.actorStep,
            to: nextStatus
        };

        return {
            ...request,
            approvedAt: isFinalStep ? now : request.approvedAt,
            currentStepOrder: nextStep,
            history: [ ...request.history, event ],
            returnedFromStep: undefined,
            returnedToStep: undefined,
            status: nextStatus,
            updatedAt: now
        };
    }

    // Hierarchical RETURN: AO k -> AO (k-1), or AO 1 -> Drafter UAM (step 0)
    if (
        params.actorRole !== "AO" ||
        params.actorStep !== request.currentStepOrder ||
        params.actorStep < 1 ||
        !trimmedRemarks ||
        (request.status !== "Pending" && request.status !== "Returned")
    ) {
        return request;
    }

    const targetStep: number = params.actorStep - 1;
    const targetLabel: string = targetStep === 0 ? "Drafter UAM" : `AO ${targetStep}`;
    const event: ApprovalEvent = {
        action: `Return (AO ${params.actorStep} → ${targetLabel})`,
        actor: params.actorName,
        actorRole: "AO",
        at: now,
        from: request.status,
        remarks: trimmedRemarks,
        returnedFromStep: params.actorStep,
        returnedToStep: targetStep,
        stepOrder: params.actorStep,
        to: "Returned"
    };

    return {
        ...request,
        currentStepOrder: targetStep,
        history: [ ...request.history, event ],
        returnCount: request.returnCount + 1,
        returnedFromStep: params.actorStep,
        returnedToStep: targetStep,
        status: "Returned",
        updatedAt: now
    };
};

export const uamRequestCsv = (request: UAMRequest): string => {
    const rows: string[][] = request.requestType === "USER_APP_STATUS_CHANGE" && request.userStatusChange
        ? [
            [
                "Request ID",
                "Aplikasi",
                "Tipe Request",
                "Periode",
                "Status",
                "Target User ID",
                "Nama User",
                "Aksi",
                "Effective Date",
                "Alasan",
                "Position & Role"
            ],
            [
                request.id,
                request.applicationName,
                request.requestType,
                `${request.reviewPeriod} ${request.reviewYear}`,
                request.status,
                request.userStatusChange.targetUserId,
                request.userStatusChange.displayName,
                request.userStatusChange.action,
                request.userStatusChange.effectiveDate,
                request.userStatusChange.reason,
                "Tidak diubah (Direct User-App Switch)"
            ]
        ]
        : [
            [ "Position ID", "Position", ...request.roles.map((role: Role): string => role.name) ],
            ...request.positions.map((position: Position): string[] => [
                position.id,
                position.name,
                ...request.roles.map((role: Role): string =>
                    String(request.matrixCounts[position.id]?.[role.id] ?? 0)
                )
            ])
        ];

    return `\uFEFF${rows.map((row: string[]): string => row.map(sanitizeCsvCell).join(",")).join("\r\n")}`;
};
