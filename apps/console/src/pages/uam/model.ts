import { AsgardeoSPAClient, HttpClientInstance } from "@asgardeo/auth-react";
import useRequest, {
    RequestConfigInterface,
    RequestErrorInterface,
    RequestResultInterface
} from "@wso2is/admin.core.v1/hooks/use-request";
import { store } from "@wso2is/admin.core.v1/store";
import { HttpMethods } from "@wso2is/core/models";

const uamHttpClient: HttpClientInstance = AsgardeoSPAClient.getInstance().httpRequest.bind(
    AsgardeoSPAClient.getInstance()
);

export interface Role {
    id: string;
    name: string;
}

export interface Position {
    id: string;
    name: string;
    /** Distinct master label from public.hr_user.position_short_name (Y-axis of UAM matrix). */
    positionShortName: string;
    unit?: string;
}

export interface UamPositionApiItemInterface {
    id: string;
    positionShortName: string;
}

export interface UamPositionsResponseInterface {
    total: number;
    items: UamPositionApiItemInterface[];
}

export interface ApiApprovalStepDtoInterface {
    id: string;
    stepOrder: number;
    userId: string;
}

export interface ApiApplicationPicDtoInterface {
    applicationId: string;
    tenantDomain: string;
    version: number;
    drafterUAM: string | null;
    drafterUAR: string | null;
    uamPeriodType: "QUARTERLY" | "MONTHLY";
    uarPeriodType: "QUARTERLY" | "MONTHLY";
    aoSteps: ApiApprovalStepDtoInterface[];
    bpoSteps: ApiApprovalStepDtoInterface[];
}

export interface ApiApplicationPicListResponseInterface {
    total: number;
    items: ApiApplicationPicDtoInterface[];
}

export interface UamMatrixRowApiInterface {
    position: UamPositionApiItemInterface;
    grants: Record<string, boolean>;
}

export interface UamMatrixResponseInterface {
    applicationId: string;
    roles: Role[];
    rows: UamMatrixRowApiInterface[];
}

export interface UamRequestSummaryApiInterface {
    id: string;
    requestCode: string;
    applicationId: string;
    name: string;
    requestType: UAMRequestType;
    reviewYear: string;
    reviewPeriod: string;
    slaDueDate: string;
    status: Status;
    currentStepOrder: number;
    totalSteps: number;
    returnedFromStep?: number | null;
    returnedToStep?: number | null;
    drafterUserId: string;
    returnCount: number;
    createdAt: string;
    updatedAt: string;
    approvedAt?: string | null;
}

export interface UamRequestListResponseInterface {
    total: number;
    page: number;
    limit: number;
    items: UamRequestSummaryApiInterface[];
}

export interface UamRequestItemApiInterface {
    id: string;
    itemType: string;
    positionShortName: string;
    roleId: string;
    roleNameSnapshot?: string | null;
    changeAction: "GRANT" | "REVOKE";
    reason?: string | null;
}

export interface UamApprovalLogApiInterface {
    id: string;
    stepOrder: number;
    returnedFromStep?: number | null;
    returnedToStep?: number | null;
    actorUserId: string;
    actorRole: string;
    action: string;
    fromStatus?: string | null;
    toStatus: string;
    remarks?: string | null;
    actedAt: string;
}

export interface UamRequestDetailApiInterface {
    id: string;
    requestCode: string;
    applicationId: string;
    tenantDomain: string;
    name: string;
    requestType: UAMRequestType;
    reviewYear: string;
    reviewPeriod: string;
    slaDueDate: string;
    status: Status;
    currentStepOrder: number;
    totalSteps: number;
    returnedFromStep?: number | null;
    returnedToStep?: number | null;
    drafterUserId: string;
    returnCount: number;
    canEditMatrix: boolean;
    allowedActions: string[];
    items: UamRequestItemApiInterface[];
    history: UamApprovalLogApiInterface[];
    createdAt: string;
    updatedAt: string;
    approvedAt?: string | null;
}

export interface UamActionResponseApiInterface {
    id: string;
    requestCode: string;
    status: Status;
    currentStepOrder: number;
    totalSteps: number;
    returnedFromStep?: number | null;
    returnedToStep?: number | null;
    returnCount: number;
    baselinePromoted: boolean;
}

export interface MatrixUpdateInputInterface {
    positionShortName: string;
    roleId: string;
    roleNameSnapshot: string;
    granted: boolean;
    reason?: string;
}

export interface CreateUamRequestPayloadInterface {
    applicationId: string;
    name: string;
    requestType?: UAMRequestType;
    reviewYear: string;
    reviewPeriod: string;
    slaDueDate?: string;
    submitImmediately: boolean;
    items: MatrixUpdateInputInterface[];
}

export interface PatchUamMatrixPayloadInterface {
    matrixUpdates: MatrixUpdateInputInterface[];
    remarks?: string;
}

export interface UamActionPayloadInterface {
    action: "SUBMIT" | "RESUBMIT" | "APPROVE" | "RETURN";
    remarks?: string;
    matrixUpdates?: MatrixUpdateInputInterface[];
}

export const extractUamApiError = (err: unknown, fallback: string): string => {
    const responseData: { message?: string } | undefined = (
        err as { response?: { data?: { message?: string } } }
    )?.response?.data;

    return responseData?.message || fallback;
};

export const matrixFromApiResponse = (response?: UamMatrixResponseInterface): MatrixMapping => {
    const matrix: MatrixMapping = {};

    if (!response || !Array.isArray(response.rows)) {
        return matrix;
    }

    for (const row of response.rows) {
        const posKey: string = (row?.position?.positionShortName || row?.position?.id || "").trim();

        if (!posKey) {
            continue;
        }
        matrix[posKey] = {};
        if (row.grants && typeof row.grants === "object") {
            for (const [ roleId, granted ] of Object.entries(row.grants)) {
                matrix[posKey][roleId] = Boolean(granted);
            }
        }
    }

    return matrix;
};

const cloneMatrix = (source: MatrixMapping): MatrixMapping => {
    const copy: MatrixMapping = {};

    for (const [ posKey, row ] of Object.entries(source)) {
        copy[posKey] = { ...row };
    }

    return copy;
};

/**
 * Reconstructs baselineMatrix and proposedMatrix for a DB UAM request so persistent
 * "+ Ditambahkan" / "− Dicabut" cell diffs render accurately across Draft, Pending, Returned, and Approved.
 */
export const buildRequestMatrices = (
    activeBaseline: MatrixMapping,
    detail?: UamRequestDetailApiInterface
): { baselineMatrix: MatrixMapping; proposedMatrix: MatrixMapping } => {
    const base: MatrixMapping = cloneMatrix(activeBaseline);

    if (!detail) {
        return { baselineMatrix: base, proposedMatrix: cloneMatrix(base) };
    }

    const items: UamRequestItemApiInterface[] = Array.isArray(detail.items) ? detail.items : [];

    if (detail.status === "Approved") {
        const proposed: MatrixMapping = cloneMatrix(base);

        for (const item of items) {
            if (!item.positionShortName || !item.roleId) {
                continue;
            }
            if (!proposed[item.positionShortName]) {
                proposed[item.positionShortName] = {};
            }
            proposed[item.positionShortName][item.roleId] = item.changeAction === "GRANT";
        }

        const beforeApproval: MatrixMapping = cloneMatrix(proposed);

        for (const item of items) {
            if (!item.positionShortName || !item.roleId) {
                continue;
            }
            if (!beforeApproval[item.positionShortName]) {
                beforeApproval[item.positionShortName] = {};
            }
            beforeApproval[item.positionShortName][item.roleId] = item.changeAction !== "GRANT";
        }

        return { baselineMatrix: beforeApproval, proposedMatrix: proposed };
    }

    const proposed: MatrixMapping = cloneMatrix(base);

    for (const item of items) {
        if (!item.positionShortName || !item.roleId) {
            continue;
        }
        if (!proposed[item.positionShortName]) {
            proposed[item.positionShortName] = {};
        }
        proposed[item.positionShortName][item.roleId] = item.changeAction === "GRANT";
    }

    return { baselineMatrix: base, proposedMatrix: proposed };
};

export const changesToMatrixUpdates = (changes: MatrixChangeItemInterface[]): MatrixUpdateInputInterface[] =>
    changes.map(
        (change: MatrixChangeItemInterface): MatrixUpdateInputInterface => ({
            granted: change.action === "GRANT",
            positionShortName: change.positionName,
            roleId: change.roleId,
            roleNameSnapshot: change.roleName
        })
    );

export const getPositionDisplayName = (position: Position): string =>
    (position.positionShortName || position.name || position.id).trim();

export const mapApiPositions = (items?: UamPositionApiItemInterface[]): Position[] => {
    if (!Array.isArray(items)) {
        return [];
    }

    const seen: Set<string> = new Set();
    const mapped: Position[] = [];

    for (const item of items) {
        const shortName: string = (item?.positionShortName || item?.id || "").trim();

        if (!shortName || seen.has(shortName)) {
            continue;
        }
        seen.add(shortName);
        mapped.push({
            id: shortName,
            name: shortName,
            positionShortName: shortName
        });
    }

    return mapped;
};

/**
 * Merges live hr_user positions with historical snapshot positions (for existing request details)
 * without duplicates, keeping live hr_user entries first.
 */
export const mergePositions = (livePositions: Position[], snapshotPositions?: Position[]): Position[] => {
    const seen: Set<string> = new Set();
    const merged: Position[] = [];

    const append = (list?: Position[]): void => {
        if (!Array.isArray(list)) {
            return;
        }
        for (const pos of list) {
            const shortName: string = getPositionDisplayName(pos);
            const key: string = (pos.id || shortName).trim();

            if (!key || !shortName || seen.has(key) || seen.has(shortName)) {
                continue;
            }
            seen.add(key);
            seen.add(shortName);
            merged.push({
                id: key,
                name: shortName,
                positionShortName: shortName,
                unit: pos.unit
            });
        }
    };

    append(livePositions);
    append(snapshotPositions);

    return merged;
};

/** Fetches distinct master positions live from GET /api/uam-uar/v1/uam/positions (public.hr_user). */
export const useUamPositions = (
    shouldFetch: boolean = true
): RequestResultInterface<UamPositionsResponseInterface, RequestErrorInterface> => {
    const serverHost: string = store.getState().config.deployment.serverHost;
    const requestConfig: RequestConfigInterface = {
        headers: {
            "Accept": "application/json"
        },
        method: HttpMethods.GET,
        url: `${serverHost}/api/uam-uar/v1/uam/positions`
    };

    const { data, error, isLoading, isValidating, mutate } = useRequest<
        UamPositionsResponseInterface,
        RequestErrorInterface
    >(shouldFetch ? requestConfig : null, { revalidateOnFocus: false });

    return {
        data,
        error,
        isLoading: shouldFetch ? (isLoading ?? (!error && !data)) : false,
        isValidating,
        mutate
    };
};

export const useConfiguredUamPics = (
    shouldFetch: boolean = true
): RequestResultInterface<ApiApplicationPicListResponseInterface, RequestErrorInterface> => {
    const serverHost: string = store.getState().config.deployment.serverHost;
    const requestConfig: RequestConfigInterface = {
        headers: { Accept: "application/json" },
        method: HttpMethods.GET,
        url: `${serverHost}/api/uam-uar/v1/applications/pic?module=UAM`
    };
    const { data, error, isLoading, isValidating, mutate } = useRequest<
        ApiApplicationPicListResponseInterface,
        RequestErrorInterface
    >(shouldFetch ? requestConfig : null, { revalidateOnFocus: false });

    return {
        data,
        error,
        isLoading: shouldFetch ? (isLoading ?? (!error && !data)) : false,
        isValidating,
        mutate
    };
};

export const useUamMatrix = (
    applicationId: string,
    shouldFetch: boolean = true
): RequestResultInterface<UamMatrixResponseInterface, RequestErrorInterface> => {
    const serverHost: string = store.getState().config.deployment.serverHost;
    const enabled: boolean = shouldFetch && Boolean(applicationId);
    const requestConfig: RequestConfigInterface = {
        headers: { Accept: "application/json" },
        method: HttpMethods.GET,
        url: `${serverHost}/api/uam-uar/v1/applications/${encodeURIComponent(applicationId)}/uam/matrix`
    };
    const { data, error, isLoading, isValidating, mutate } = useRequest<
        UamMatrixResponseInterface,
        RequestErrorInterface
    >(enabled ? requestConfig : null, { revalidateOnFocus: false });

    return {
        data,
        error,
        isLoading: enabled ? (isLoading ?? (!error && !data)) : false,
        isValidating,
        mutate
    };
};

export const useUamRequests = (
    applicationId: string,
    shouldFetch: boolean = true
): RequestResultInterface<UamRequestListResponseInterface, RequestErrorInterface> => {
    const serverHost: string = store.getState().config.deployment.serverHost;
    const enabled: boolean = shouldFetch && Boolean(applicationId);
    const requestConfig: RequestConfigInterface = {
        headers: { Accept: "application/json" },
        method: HttpMethods.GET,
        url: `${serverHost}/api/uam-uar/v1/uam/requests?applicationId=${encodeURIComponent(applicationId)}&page=0&limit=100`
    };
    const { data, error, isLoading, isValidating, mutate } = useRequest<
        UamRequestListResponseInterface,
        RequestErrorInterface
    >(enabled ? requestConfig : null, { revalidateOnFocus: false });

    return {
        data,
        error,
        isLoading: enabled ? (isLoading ?? (!error && !data)) : false,
        isValidating,
        mutate
    };
};

export const useUamRequestDetail = (
    requestId: string,
    shouldFetch: boolean = true
): RequestResultInterface<UamRequestDetailApiInterface, RequestErrorInterface> => {
    const serverHost: string = store.getState().config.deployment.serverHost;
    const enabled: boolean = shouldFetch && Boolean(requestId);
    const requestConfig: RequestConfigInterface = {
        headers: { Accept: "application/json" },
        method: HttpMethods.GET,
        url: `${serverHost}/api/uam-uar/v1/uam/requests/${encodeURIComponent(requestId)}`
    };
    const { data, error, isLoading, isValidating, mutate } = useRequest<
        UamRequestDetailApiInterface,
        RequestErrorInterface
    >(enabled ? requestConfig : null, { revalidateOnFocus: false });

    return {
        data,
        error,
        isLoading: enabled ? (isLoading ?? (!error && !data)) : false,
        isValidating,
        mutate
    };
};

export const createUamRequestApi = async (
    payload: CreateUamRequestPayloadInterface
): Promise<UamRequestDetailApiInterface> => {
    const serverHost: string = store.getState().config.deployment.serverHost;
    const response = await uamHttpClient({
        data: payload,
        headers: {
            "Accept": "application/json",
            "Content-Type": "application/json"
        },
        method: HttpMethods.POST,
        url: `${serverHost}/api/uam-uar/v1/uam/requests`
    });

    return response.data as UamRequestDetailApiInterface;
};

export const patchUamRequestMatrixApi = async (
    requestId: string,
    payload: PatchUamMatrixPayloadInterface
): Promise<UamRequestDetailApiInterface> => {
    const serverHost: string = store.getState().config.deployment.serverHost;
    const response = await uamHttpClient({
        data: payload,
        headers: {
            "Accept": "application/json",
            "Content-Type": "application/json"
        },
        method: HttpMethods.PATCH,
        url: `${serverHost}/api/uam-uar/v1/uam/requests/${encodeURIComponent(requestId)}`
    });

    return response.data as UamRequestDetailApiInterface;
};

export const performUamActionApi = async (
    requestId: string,
    payload: UamActionPayloadInterface
): Promise<UamActionResponseApiInterface> => {
    const serverHost: string = store.getState().config.deployment.serverHost;
    const response = await uamHttpClient({
        data: payload,
        headers: {
            "Accept": "application/json",
            "Content-Type": "application/json"
        },
        method: HttpMethods.POST,
        url: `${serverHost}/api/uam-uar/v1/uam/requests/${encodeURIComponent(requestId)}/actions`
    });

    return response.data as UamActionResponseApiInterface;
};

export const DEFAULT_ROWS_PER_PAGE: number = 10;
export const ROWS_PER_PAGE_OPTIONS: number[] = [ 10, 25, 50 ];
export const POSITION_MAX_DISPLAY_LENGTH: number = 28;

export const truncatePositionLabel = (
    label: string,
    maxLength: number = POSITION_MAX_DISPLAY_LENGTH
): string => {
    const trimmed: string = label.trim();

    if (trimmed.length <= maxLength) {
        return trimmed;
    }

    return `${trimmed.slice(0, Math.max(1, maxLength - 3)).trimEnd()}...`;
};

export const clampPage = (page: number, totalItems: number, rowsPerPage: number): number =>
    Math.min(page, Math.max(0, Math.ceil(totalItems / Math.max(1, rowsPerPage)) - 1));

export const formatPaginationRange = ({
    from,
    to,
    count
}: {
    from: number;
    to: number;
    count: number;
}): string => (count === 0 ? "Menampilkan 0 data" : `Menampilkan ${from}–${to} dari ${count} data`);

export const filterPositionsBySearch = (positions: Position[], query: string): Position[] => {
    const normalized: string = query.trim().toLowerCase();

    if (!normalized) {
        return positions;
    }

    return positions.filter((position: Position): boolean =>
        getPositionDisplayName(position).toLowerCase().includes(normalized)
    );
};

export type MatrixMapping = Record<string, Record<string, boolean>>;
export type MatrixDiffStatus = "UNCHANGED" | "GRANTED" | "REVOKED";

export interface MatrixChangeItemInterface {
    positionId: string;
    positionName: string;
    roleId: string;
    roleName: string;
    action: "GRANT" | "REVOKE";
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
                    positionName: getPositionDisplayName(position),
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

export const defaultBaselineForApp = (
    applicationId: string,
    liveRoles: Role[] = [],
    livePositions: Position[] = []
): UAMAppBaselineInterface => {
    const now: string = new Date().toISOString();
    const positions: Position[] = livePositions.map((pos: Position): Position => ({ ...pos }));
    const posAt = (index: number): string => positions[index]?.positionShortName ?? "";

    // ponytail: temporary UAR prototype seed until P2-07 wires UAR to GET /applications/{appId}/users
    const appUsers: AppUserMappingInterface[] = [
        {
            createdDate: "2025-01-15",
            displayName: "Andi Pratama",
            email: "andi.pratama@telin.net",
            lastLogin: "2026-12-01",
            nik: "901234",
            positionCode: posAt(0),
            positionName: posAt(0) || "-",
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
            positionCode: posAt(1),
            positionName: posAt(1) || "-",
            previousPositionName: posAt(0) || undefined,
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
            positionCode: posAt(2),
            positionName: posAt(2) || "-",
            remarks: "Aktif sesuai baseline UAM",
            roleIds: seedRoleIds(liveRoles, [ 0, 2 ]),
            status: "ACTIVE",
            unit: "Corporate Finance",
            updatedAt: now,
            userId: "u-telin-901888"
        }
    ];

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
                : [];

            baselines[appId] = {
                appUsers,
                applicationId: typeof obj.applicationId === "string" ? obj.applicationId : appId,
                matrix: normalizeMatrix(obj.matrix ?? obj.matrixCounts),
                positions: rawPositions.map((pos: Position): Position => {
                    const shortName: string = getPositionDisplayName(pos);

                    return {
                        id: pos.id,
                        name: shortName,
                        positionShortName: shortName,
                        unit: pos.unit
                    };
                }),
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
                const roles: Role[] = Array.isArray(obj.roles) ? (obj.roles as Role[]) : [];
                const positions: Position[] = (
                    Array.isArray(obj.positions) ? (obj.positions as Position[]) : []
                ).map((pos: Position): Position => {
                    const shortName: string = getPositionDisplayName(pos);

                    return {
                        id: pos.id,
                        name: shortName,
                        positionShortName: shortName,
                        unit: pos.unit
                    };
                });
                const changeItems: MatrixChangeItemInterface[] = computeMatrixChanges(
                    positions,
                    roles,
                    baselineMatrix,
                    matrix
                );

                return {
                    ...(obj as unknown as UAMRequest),
                    baselineMatrix,
                    changeItems,
                    dueDate: slaDueDate,
                    matrix,
                    positions,
                    requestType: changeItems.length > 0 ? "ACCESS_CHANGE" : "MATRIX_REVIEW",
                    roles,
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

const positionsEqual = (a: Position[], b: Position[]): boolean =>
    a.length === b.length
    && a.every(
        (pos: Position, idx: number): boolean =>
            pos.id === b[idx].id && pos.positionShortName === b[idx].positionShortName
    );

/**
 * Ensures an application baseline exists and synchronizes its X-axis roles with live WSO2IS roles
 * and its Y-axis positions with live hr_user.position_short_name (preserving existing boolean grants).
 */
export const ensureAppBaseline = (
    store: UAMStoreInterface,
    applicationId: string,
    liveRoles?: Role[],
    livePositions?: Position[]
): UAMAppBaselineInterface => {
    const existing: UAMAppBaselineInterface | undefined = store.baselines[applicationId];

    if (!existing) {
        return defaultBaselineForApp(applicationId, liveRoles ?? [], livePositions ?? []);
    }

    if (liveRoles === undefined && livePositions === undefined) {
        return existing;
    }

    const effectiveRoles: Role[] = liveRoles ?? existing.roles;
    const effectivePositions: Position[] = livePositions !== undefined
        ? livePositions.map((pos: Position): Position => ({ ...pos }))
        : existing.positions;

    const liveRoleIdSet: Set<string> = new Set(effectiveRoles.map((role: Role): string => role.id));
    const hasLegacyDummyRoles: boolean = liveRoles !== undefined
        && existing.appUsers.some((user: AppUserMappingInterface): boolean =>
            user.roleIds.some((rid: string): boolean => LEGACY_DUMMY_ROLE_IDS.has(rid) && !liveRoleIdSet.has(rid))
        );
    const hasUnseededUsers: boolean = liveRoles !== undefined
        && effectiveRoles.length > 0
        && existing.appUsers.every((user: AppUserMappingInterface): boolean => user.roleIds.length === 0);
    const sameRoles: boolean = liveRoles === undefined || rolesEqual(existing.roles, effectiveRoles);
    const samePositions: boolean = livePositions === undefined || positionsEqual(existing.positions, effectivePositions);

    if (sameRoles && samePositions && !hasLegacyDummyRoles && !hasUnseededUsers) {
        return existing;
    }

    const nextAppUsers: AppUserMappingInterface[] = existing.appUsers.map(
        (user: AppUserMappingInterface, index: number): AppUserMappingInterface => {
            const validExisting: string[] = user.roleIds.filter((rid: string): boolean => liveRoleIdSet.has(rid));

            if (validExisting.length > 0 || effectiveRoles.length === 0) {
                return { ...user, roleIds: validExisting };
            }

            if (hasLegacyDummyRoles || hasUnseededUsers) {
                return { ...user, roleIds: seedRoleIds(effectiveRoles, index === 0 ? [ 0, 1 ] : [ 0, 2 ]) };
            }

            return { ...user, roleIds: [] };
        }
    );

    const nextMatrix: MatrixMapping = {};

    for (const position of effectivePositions) {
        const existingRow: Record<string, boolean> | undefined =
            existing.matrix[position.id] ?? existing.matrix[position.positionShortName];

        nextMatrix[position.id] = {};
        for (const role of effectiveRoles) {
            nextMatrix[position.id][role.id] = Boolean(existingRow?.[role.id]);
        }
    }

    return {
        ...existing,
        appUsers: nextAppUsers,
        matrix: nextMatrix,
        positions: effectivePositions,
        roles: effectiveRoles
    };
};

export interface UAMActorContextInterface {
    role: "DRAFTER_UAM" | "AO";
    step: number;
}

/**
 * Active-Holder Editing rule:
 * - Approved requests are always read-only.
 * - Step 0 (Draft or Returned to Drafter): editable only by Drafter UAM.
 * - Step k >= 1 (Pending or Returned to AO k): editable only by AO on step k.
 */
export const canEditRequestMatrix = (
    request: UAMRequest | undefined,
    actor: UAMActorContextInterface | undefined
): boolean => {
    if (!request || !actor || request.status === "Approved") {
        return false;
    }
    if (request.currentStepOrder === 0) {
        return actor.role === "DRAFTER_UAM" && (request.status === "Draft" || request.status === "Returned");
    }

    return (
        actor.role === "AO"
        && actor.step === request.currentStepOrder
        && (request.status === "Pending" || request.status === "Returned")
    );
};

export interface MatrixRevisionParamsInterface {
    nextMatrix: MatrixMapping;
    actorName: string;
    actorRole: "DRAFTER_UAM" | "AO";
    actorStep: number;
    positions?: Position[];
}

/**
 * Applies matrix edits made by the active holder (Drafter UAM or active AO step),
 * keeping baselineMatrix immutable so history always shows Ditambahkan / Dicabut diffs.
 */
export const applyMatrixRevision = (
    request: UAMRequest,
    params: MatrixRevisionParamsInterface
): UAMRequest => {
    if (!canEditRequestMatrix(request, { role: params.actorRole, step: params.actorStep })) {
        return request;
    }
    const effectivePositions: Position[] = params.positions ?? request.positions;
    const delta: MatrixChangeItemInterface[] = computeMatrixChanges(
        effectivePositions,
        request.roles,
        request.matrix,
        params.nextMatrix
    );

    if (delta.length === 0) {
        return request;
    }
    const now: string = new Date().toISOString();
    const proposedSnapshot: MatrixMapping = JSON.parse(JSON.stringify(params.nextMatrix)) as MatrixMapping;
    const totalDiffFromBaseline: MatrixChangeItemInterface[] = computeMatrixChanges(
        effectivePositions,
        request.roles,
        request.baselineMatrix,
        proposedSnapshot
    );
    const deltaSummary: string = delta
        .map((item: MatrixChangeItemInterface): string =>
            `${item.action === "GRANT" ? "+ Ditambahkan" : "− Dicabut"}: ${item.positionName} → ${item.roleName}`
        )
        .join("; ");
    const event: ApprovalEvent = {
        action: params.actorRole === "AO"
            ? `Revisi Matriks (AO ${params.actorStep})`
            : "Revisi Matriks (Drafter UAM)",
        actor: params.actorName,
        actorRole: params.actorRole,
        at: now,
        from: request.status,
        remarks: deltaSummary,
        stepOrder: params.actorStep,
        to: request.status
    };

    return {
        ...request,
        changeItems: totalDiffFromBaseline,
        history: [ ...request.history, event ],
        matrix: proposedSnapshot,
        positions: effectivePositions,
        requestType: totalDiffFromBaseline.length > 0 ? "ACCESS_CHANGE" : "MATRIX_REVIEW",
        updatedAt: now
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

export const uamRequestCsv = (
    request: Pick<UAMRequest, "roles" | "positions" | "baselineMatrix" | "matrix">
): string => {
    const rows: string[][] = [
        [ "Position", ...request.roles.map((role: Role): string => role.name) ],
        ...request.positions.map((position: Position): string[] => [
            getPositionDisplayName(position),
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
