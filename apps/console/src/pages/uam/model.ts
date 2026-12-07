export interface Role {
    id: string;
    name: string;
}

export interface Position {
    id: string;
    name: string;
    unit?: string;
    userCount?: number;
}

export type MatrixMapping = Record<string, Record<string, boolean>>;
export type MatrixDiffStatus = "UNCHANGED" | "GRANTED" | "REVOKED";

export interface MatrixChangeItemInterface {
    positionId: string;
    positionName: string;
    roleId: string;
    roleName: string;
    action: "GRANT" | "REVOKE";
}

export interface MatrixRow {
    position: Position;
    grants: Map<string, boolean>;
}

export type Status = "Draft" | "Pending" | "Approved" | "Returned";
export type UAMRequestType = "MATRIX_REVIEW" | "ACCESS_CHANGE";
export type AppUserAccessStatus = "ACTIVE" | "INACTIVE";

/** Retained in UAMAppBaselineInterface so UAR populateItemsFromUAM can derive initial user review items. */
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
    slaDueDate: string;
    dueDate?: string;
    roles: Role[];
    positions: Position[];
    baselineMatrix: MatrixMapping;
    matrix: MatrixMapping;
    changeItems?: MatrixChangeItemInterface[];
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
    matrix: MatrixMapping;
    appUsers: AppUserMappingInterface[];
}

export interface UAMStoreInterface {
    baselines: Record<string, UAMAppBaselineInterface>;
    requests: UAMRequest[];
}

export const UAM_STORAGE_KEY: string = "wso2-console:uam-state:v1";

const LEGACY_DUMMY_ROLE_IDS: Set<string> = new Set([ "viewer", "editor", "approver" ]);

export const DEFAULT_UAM_POSITIONS: Position[] = [
    { id: "POS-101", name: "Finance Analyst", unit: "Corporate Finance" },
    { id: "POS-102", name: "Finance Supervisor", unit: "Corporate Finance" },
    { id: "POS-205", name: "Operations Supervisor", unit: "Service Operations" }
];

const sanitizeCsvCell = (value: string): string => {
    const safe: string = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(value) ? `'${value}` : value;

    return `"${safe.replace(/"/g, "\"\"")}"`;
};

/**
 * Computes official SLA reporting deadline per Guidelines v2.1 (Bagian E.2):
 * 15th day of month N+1 after the reporting quarter/month ends.
 */
export const computeSlaDueDate = (year: string, period: string): string => {
    const yearNum: number = Number(year) || new Date().getFullYear();
    const norm: string = period.trim().toUpperCase();
    let endMonth: number = 12;

    if (/^Q[1-4]$/.test(norm)) {
        endMonth = Number(norm.slice(1)) * 3;
    } else if (/^\d{4}-\d{2}$/.test(norm)) {
        endMonth = Number(norm.slice(5, 7));
    } else if (/^\d{1,2}$/.test(norm)) {
        endMonth = Math.max(1, Math.min(12, Number(norm)));
    }

    const nextMonth: number = endMonth === 12 ? 1 : endMonth + 1;
    const targetYear: number = endMonth === 12 ? yearNum + 1 : yearNum;

    return `${targetYear}-${String(nextMonth).padStart(2, "0")}-15`;
};

export const matrixToRows = (positions: Position[], matrix: MatrixMapping): MatrixRow[] =>
    positions.map((position: Position): MatrixRow => ({
        grants: new Map<string, boolean>(Object.entries(matrix[position.id] ?? {})),
        position
    }));

/** Counts users per Position as read-only metadata for display on the Position column. */
export const countUsersByPosition = (
    positions: Position[],
    appUsers: AppUserMappingInterface[]
): Record<string, number> => {
    const counts: Record<string, number> = {};

    for (const position of positions) {
        counts[position.id] = appUsers.filter(
            (user: AppUserMappingInterface): boolean => user.positionCode === position.id
        ).length;
    }

    return counts;
};

/** Derives boolean Position x Role access mapping (Granted / Not Granted) from user assignments. */
export const deriveBooleanMatrix = (
    positions: Position[],
    roles: Role[],
    appUsers: AppUserMappingInterface[]
): MatrixMapping => {
    const matrix: MatrixMapping = {};

    for (const position of positions) {
        matrix[position.id] = {};
        for (const role of roles) {
            matrix[position.id][role.id] = appUsers.some(
                (user: AppUserMappingInterface): boolean =>
                    user.positionCode === position.id && user.roleIds.includes(role.id)
            );
        }
    }

    return matrix;
};

export const getCellDiff = (
    baselineMatrix: MatrixMapping,
    proposedMatrix: MatrixMapping,
    positionId: string,
    roleId: string
): MatrixDiffStatus => {
    const wasGranted: boolean = Boolean(baselineMatrix[positionId]?.[roleId]);
    const isGranted: boolean = Boolean(proposedMatrix[positionId]?.[roleId]);

    if (!wasGranted && isGranted) {
        return "GRANTED";
    }
    if (wasGranted && !isGranted) {
        return "REVOKED";
    }

    return "UNCHANGED";
};

export const computeMatrixChanges = (
    positions: Position[],
    roles: Role[],
    baselineMatrix: MatrixMapping,
    proposedMatrix: MatrixMapping
): MatrixChangeItemInterface[] => {
    const changes: MatrixChangeItemInterface[] = [];

    for (const position of positions) {
        for (const role of roles) {
            const diff: MatrixDiffStatus = getCellDiff(baselineMatrix, proposedMatrix, position.id, role.id);

            if (diff !== "UNCHANGED") {
                changes.push({
                    action: diff === "GRANTED" ? "GRANT" : "REVOKE",
                    positionId: position.id,
                    positionName: position.name,
                    roleId: role.id,
                    roleName: role.name
                });
            }
        }
    }

    return changes;
};

const seedRoleIds = (roles: Role[], indices: number[]): string[] => {
    if (roles.length === 0) {
        return [];
    }

    return Array.from(
        new Set(indices.map((idx: number): string => roles[Math.min(idx, roles.length - 1)].id))
    );
};

export const defaultBaselineForApp = (applicationId: string, liveRoles: Role[] = []): UAMAppBaselineInterface => {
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
            roleIds: seedRoleIds(liveRoles, [ 0, 1 ]),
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
            roleIds: seedRoleIds(liveRoles, [ 0, 2 ]),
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
            roleIds: seedRoleIds(liveRoles, [ 0, 2 ]),
            status: "ACTIVE",
            unit: "Corporate Finance",
            updatedAt: now,
            userId: "u-telin-901888"
        }
    ];

    const userCounts: Record<string, number> = countUsersByPosition(DEFAULT_UAM_POSITIONS, appUsers);
    const positions: Position[] = DEFAULT_UAM_POSITIONS.map((pos: Position): Position => ({
        ...pos,
        userCount: userCounts[pos.id] ?? 0
    }));

    return {
        appUsers,
        applicationId,
        matrix: deriveBooleanMatrix(positions, liveRoles, appUsers),
        positions,
        roles: liveRoles
    };
};

/** Backward-compatible converter: normalizes boolean matrix or legacy numeric matrixCounts. */
const normalizeMatrix = (raw: unknown): MatrixMapping => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        return {};
    }

    const result: MatrixMapping = {};

    for (const [ posId, row ] of Object.entries(raw as Record<string, unknown>)) {
        if (!row || typeof row !== "object" || Array.isArray(row)) {
            continue;
        }
        result[posId] = {};
        for (const [ roleId, val ] of Object.entries(row as Record<string, unknown>)) {
            result[posId][roleId] = typeof val === "boolean" ? val : typeof val === "number" ? val > 0 : false;
        }
    }

    return result;
};

export const readUAMStore = (): UAMStoreInterface => {
    try {
        const raw: string | null = window.localStorage.getItem(UAM_STORAGE_KEY);

        if (!raw) {
            return { baselines: {}, requests: [] };
        }
        const parsed: Record<string, unknown> = JSON.parse(raw) as Record<string, unknown>;
        const rawBaselines: Record<string, unknown> =
            parsed.baselines && typeof parsed.baselines === "object" && !Array.isArray(parsed.baselines)
                ? (parsed.baselines as Record<string, unknown>)
                : {};
        const baselines: Record<string, UAMAppBaselineInterface> = {};

        for (const [ appId, entry ] of Object.entries(rawBaselines)) {
            if (!entry || typeof entry !== "object") {
                continue;
            }
            const obj: Record<string, unknown> = entry as Record<string, unknown>;
            const appUsers: AppUserMappingInterface[] = Array.isArray(obj.appUsers)
                ? (obj.appUsers as AppUserMappingInterface[])
                : [];
            const rawPositions: Position[] = Array.isArray(obj.positions)
                ? (obj.positions as Position[])
                : DEFAULT_UAM_POSITIONS;
            const userCounts: Record<string, number> = countUsersByPosition(rawPositions, appUsers);

            baselines[appId] = {
                appUsers,
                applicationId: typeof obj.applicationId === "string" ? obj.applicationId : appId,
                matrix: normalizeMatrix(obj.matrix ?? obj.matrixCounts),
                positions: rawPositions.map((pos: Position): Position => ({
                    ...pos,
                    userCount: userCounts[pos.id] ?? pos.userCount ?? 0
                })),
                roles: Array.isArray(obj.roles) ? (obj.roles as Role[]) : []
            };
        }

        const rawRequests: unknown[] = Array.isArray(parsed.requests) ? parsed.requests : [];
        const requests: UAMRequest[] = rawRequests
            .filter((item: unknown): boolean => {
                if (!item || typeof item !== "object") {
                    return false;
                }

                // Exclude legacy USER_APP_STATUS_CHANGE tickets (now strictly owned by UAR)
                return (item as Record<string, unknown>).requestType !== "USER_APP_STATUS_CHANGE";
            })
            .map((item: unknown): UAMRequest => {
                const obj: Record<string, unknown> = item as Record<string, unknown>;
                const matrix: MatrixMapping = normalizeMatrix(obj.matrix ?? obj.matrixCounts);
                const baselineMatrix: MatrixMapping = obj.baselineMatrix
                    ? normalizeMatrix(obj.baselineMatrix)
                    : matrix;
                const reviewYear: string = typeof obj.reviewYear === "string"
                    ? obj.reviewYear
                    : String(new Date().getFullYear());
                const reviewPeriod: string = typeof obj.reviewPeriod === "string" ? obj.reviewPeriod : "Q1";
                const slaDueDate: string = typeof obj.slaDueDate === "string" && obj.slaDueDate
                    ? obj.slaDueDate
                    : computeSlaDueDate(reviewYear, reviewPeriod);

                return {
                    ...(obj as unknown as UAMRequest),
                    baselineMatrix,
                    dueDate: slaDueDate,
                    matrix,
                    requestType: obj.requestType === "ACCESS_CHANGE" ? "ACCESS_CHANGE" : "MATRIX_REVIEW",
                    slaDueDate
                };
            });

        return { baselines, requests };
    } catch {
        return { baselines: {}, requests: [] };
    }
};

export const writeUAMStore = (store: UAMStoreInterface): void => {
    window.localStorage.setItem(UAM_STORAGE_KEY, JSON.stringify(store));
};

const rolesEqual = (a: Role[], b: Role[]): boolean =>
    a.length === b.length && a.every((r: Role, i: number): boolean => r.id === b[i].id && r.name === b[i].name);

/**
 * Ensures an application baseline exists and synchronizes its X-axis roles strictly with live WSO2IS roles
 * (removing legacy dummy roles or deleted WSO2IS roles while preserving existing boolean grants).
 */
export const ensureAppBaseline = (
    store: UAMStoreInterface,
    applicationId: string,
    liveRoles?: Role[]
): UAMAppBaselineInterface => {
    const existing: UAMAppBaselineInterface | undefined = store.baselines[applicationId];

    if (!existing) {
        return defaultBaselineForApp(applicationId, liveRoles ?? []);
    }

    if (liveRoles === undefined) {
        return existing;
    }

    const liveRoleIdSet: Set<string> = new Set(liveRoles.map((role: Role): string => role.id));
    const hasLegacyDummyRoles: boolean = existing.appUsers.some((user: AppUserMappingInterface): boolean =>
        user.roleIds.some((rid: string): boolean => LEGACY_DUMMY_ROLE_IDS.has(rid) && !liveRoleIdSet.has(rid))
    );
    const hasUnseededUsers: boolean = liveRoles.length > 0 && existing.appUsers.every(
        (user: AppUserMappingInterface): boolean => user.roleIds.length === 0
    );

    if (rolesEqual(existing.roles, liveRoles) && !hasLegacyDummyRoles && !hasUnseededUsers) {
        return existing;
    }

    const nextAppUsers: AppUserMappingInterface[] = existing.appUsers.map(
        (user: AppUserMappingInterface, index: number): AppUserMappingInterface => {
            const validExisting: string[] = user.roleIds.filter((rid: string): boolean => liveRoleIdSet.has(rid));

            if (validExisting.length > 0 || liveRoles.length === 0) {
                return { ...user, roleIds: validExisting };
            }

            if (hasLegacyDummyRoles || hasUnseededUsers) {
                return { ...user, roleIds: seedRoleIds(liveRoles, index === 0 ? [ 0, 1 ] : [ 0, 2 ]) };
            }

            return { ...user, roleIds: [] };
        }
    );

    const nextMatrix: MatrixMapping = {};
    const derivedMatrix: MatrixMapping = deriveBooleanMatrix(existing.positions, liveRoles, nextAppUsers);
    const userCounts: Record<string, number> = countUsersByPosition(existing.positions, nextAppUsers);

    for (const position of existing.positions) {
        nextMatrix[position.id] = {};
        for (const role of liveRoles) {
            const storedVal: boolean | undefined = existing.matrix[position.id]?.[role.id];

            nextMatrix[position.id][role.id] = storedVal !== undefined
                ? storedVal
                : (derivedMatrix[position.id]?.[role.id] ?? false);
        }
    }

    return {
        ...existing,
        appUsers: nextAppUsers,
        matrix: nextMatrix,
        positions: existing.positions.map((pos: Position): Position => ({
            ...pos,
            userCount: userCounts[pos.id] ?? 0
        })),
        roles: liveRoles
    };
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
 * AO N to AO (N-1) to ... to AO 1 to Drafter UAM (step 0).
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
    const rows: string[][] = [
        [ "Position ID", "Position", ...request.roles.map((role: Role): string => role.name) ],
        ...request.positions.map((position: Position): string[] => [
            position.id,
            position.name,
            ...request.roles.map((role: Role): string => {
                const granted: boolean = Boolean(request.matrix[position.id]?.[role.id]);
                const diff: MatrixDiffStatus = getCellDiff(
                    request.baselineMatrix,
                    request.matrix,
                    position.id,
                    role.id
                );

                if (diff === "GRANTED") {
                    return "Granted (Ditambahkan)";
                }
                if (diff === "REVOKED") {
                    return "Not Granted (Dicabut)";
                }

                return granted ? "Granted" : "Not Granted";
            })
        ])
    ];

    return `\uFEFF${rows.map((row: string[]): string => row.map(sanitizeCsvCell).join(",")).join("\r\n")}`;
};
