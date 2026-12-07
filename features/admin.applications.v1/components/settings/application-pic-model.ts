/** Assignment persistence is a browser prototype; user lookup uses WSO2 APIs. */
export type PICPermissionMode = "none" | "view" | "update";
export type PeriodType = "QUARTERLY" | "MONTHLY";

export interface PICUser {
    id: string;
    userName: string;
    displayName: string;
}

export interface ApprovalStep {
    id: string;
    userId: string;
}

export interface ActivePeriodInfoInterface {
    year: string;
    period: string;
    periodKey: string;
    label: string;
    dueDate: string;
    periodType: PeriodType;
}

export interface PICChange {
    oldAOSteps?: ApprovalStep[];
    newAOSteps?: ApprovalStep[];
    oldBPOSteps?: ApprovalStep[];
    newBPOSteps?: ApprovalStep[];
    time: string;
    oldAO: string;
    oldBPO: string;
    newAO: string;
    newBPO: string;
    oldDrafterUAM?: string;
    newDrafterUAM?: string;
    oldDrafterUAR?: string;
    newDrafterUAR?: string;
    oldUamPeriodType?: PeriodType;
    newUamPeriodType?: PeriodType;
    oldUarPeriodType?: PeriodType;
    newUarPeriodType?: PeriodType;
}

export interface PICAssignment {
    ao: string;
    bpo: string;
    drafterUAM: string;
    drafterUAR: string;
    aoSteps: ApprovalStep[];
    bpoSteps: ApprovalStep[];
    uamPeriodType: PeriodType;
    uarPeriodType: PeriodType;
    users: Record<string, PICUser>;
    history: PICChange[];
}

const MONTH_NAMES_ID: Record<string, string> = {
    "01": "Januari",
    "02": "Februari",
    "03": "Maret",
    "04": "April",
    "05": "Mei",
    "06": "Juni",
    "07": "Juli",
    "08": "Agustus",
    "09": "September",
    "10": "Oktober",
    "11": "November",
    "12": "Desember"
};

let stepSequence: number = 0;

export const createApprovalStep = (): ApprovalStep => ({
    id: `pic-step-${Date.now()}-${++stepSequence}-${Math.random().toString(36).slice(2)}`,
    userId: ""
});

export const emptyAssignment = (): PICAssignment => ({
    ao: "",
    aoSteps: [ { id: "ao-initial", userId: "" } ],
    bpo: "",
    bpoSteps: [ { id: "bpo-initial", userId: "" } ],
    drafterUAM: "",
    drafterUAR: "",
    history: [],
    uamPeriodType: "QUARTERLY",
    uarPeriodType: "QUARTERLY",
    users: {}
});

export const insertApprovalStep = (steps: ApprovalStep[], index: number): ApprovalStep[] => {
    const next: ApprovalStep[] = [ ...steps ];

    next.splice(Math.max(0, Math.min(index + 1, next.length)), 0, createApprovalStep());

    return next;
};

export const removeApprovalStep = (steps: ApprovalStep[], id: string): ApprovalStep[] =>
    steps.length <= 1 ? steps : steps.filter((step: ApprovalStep): boolean => step.id !== id);

export const moveApprovalStep = (steps: ApprovalStep[], index: number, offset: number): ApprovalStep[] => {
    const target: number = index + offset;

    if (target < 0 || target >= steps.length || index < 0 || index >= steps.length) {
        return steps;
    }

    const next: ApprovalStep[] = [ ...steps ];

    [ next[index], next[target] ] = [ next[target], next[index] ];

    return next;
};

export const assignmentFingerprint = (value: PICAssignment): string => JSON.stringify({
    aoSteps: value.aoSteps,
    bpoSteps: value.bpoSteps,
    drafterUAM: value.drafterUAM,
    drafterUAR: value.drafterUAR,
    uamPeriodType: value.uamPeriodType,
    uarPeriodType: value.uarPeriodType
});

// Keep the original key so existing AO/BPO data and history remain accessible.
export const picStorageKey = (tenant: string, applicationId: string, pathname: string): string => {
    const context: string = pathname.split("/applications")[0];

    return `wso2-console:application-pic-demo:v1:${encodeURIComponent(tenant || "carbon.super")}`
        + `:${encodeURIComponent(context)}:${encodeURIComponent(applicationId)}`;
};

const legacyNames: Record<string, string> = {
    "demo-andi": "Andi Pratama (contoh lama)",
    "demo-dina": "Dina Putri (contoh lama)",
    "demo-husna": "Husna (contoh lama)",
    "demo-rizky": "Rizky Saputra (contoh lama)"
};

export const picUserLabel = (id: string | undefined, users: Record<string, PICUser>): string =>
    !id ? "Belum ditetapkan" : users[id]?.displayName || users[id]?.userName || legacyNames[id] || id;

export const isSelectableUser = (user: PICUser | undefined): boolean =>
    Boolean(user?.id) && Boolean(user?.userName) && !user.id.startsWith("demo-");

/** Mutual Exclusion (SoD) helpers: Drafter cannot be Approver and Approver steps cannot repeat. */
export const getExcludedUserIdsForDrafter = (steps: ApprovalStep[]): string[] =>
    steps.map((step: ApprovalStep): string => step.userId).filter((id: string): boolean => Boolean(id));

export const getExcludedUserIdsForStep = (
    drafterId: string,
    steps: ApprovalStep[],
    currentStepId: string
): string[] => [
    ...(drafterId ? [ drafterId ] : []),
    ...steps
        .filter((step: ApprovalStep): boolean => step.id !== currentStepId && Boolean(step.userId))
        .map((step: ApprovalStep): string => step.userId)
];

export const findPICSoDConflict = (value: PICAssignment): string | null => {
    const uamApproverIds: string[] = value.aoSteps
        .map((step: ApprovalStep): string => step.userId)
        .filter((id: string): boolean => Boolean(id));

    if (value.drafterUAM && uamApproverIds.includes(value.drafterUAM)) {
        return "Pelanggaran SoD UAM: User yang menjadi Drafter UAM tidak boleh menjadi Application Owner (AO).";
    }

    if (new Set(uamApproverIds).size !== uamApproverIds.length) {
        return "Pelanggaran SoD UAM: User yang sama tidak boleh dipilih lebih dari satu tahap AO.";
    }

    const uarApproverIds: string[] = value.bpoSteps
        .map((step: ApprovalStep): string => step.userId)
        .filter((id: string): boolean => Boolean(id));

    if (value.drafterUAR && uarApproverIds.includes(value.drafterUAR)) {
        return "Pelanggaran SoD UAR: User yang menjadi Drafter UAR tidak boleh menjadi Business Process Owner (BPO).";
    }

    if (new Set(uarApproverIds).size !== uarApproverIds.length) {
        return "Pelanggaran SoD UAR: User yang sama tidak boleh dipilih lebih dari satu tahap BPO.";
    }

    return null;
};

export const isPeriodTypeValid = (periodType?: PeriodType): boolean =>
    periodType === "QUARTERLY" || periodType === "MONTHLY";

export const isUAMSectionTouched = (value: PICAssignment): boolean =>
    Boolean(value.drafterUAM) || value.aoSteps.some((step: ApprovalStep): boolean => Boolean(step.userId));

export const isUARSectionTouched = (value: PICAssignment): boolean =>
    Boolean(value.drafterUAR) || value.bpoSteps.some((step: ApprovalStep): boolean => Boolean(step.userId));

export const isUAMConfigured = (value: PICAssignment): boolean => {
    if (!isSelectableUser(value.users[value.drafterUAM]) || value.aoSteps.length === 0) {
        return false;
    }

    const aoIds: string[] = value.aoSteps.map((step: ApprovalStep): string => step.userId);

    if (!value.aoSteps.every((step: ApprovalStep): boolean => isSelectableUser(value.users[step.userId]))) {
        return false;
    }

    if (aoIds.includes(value.drafterUAM) || new Set(aoIds).size !== aoIds.length) {
        return false;
    }

    return isPeriodTypeValid(value.uamPeriodType);
};

export const isUARConfigured = (value: PICAssignment): boolean => {
    if (!isSelectableUser(value.users[value.drafterUAR]) || value.bpoSteps.length === 0) {
        return false;
    }

    const bpoIds: string[] = value.bpoSteps.map((step: ApprovalStep): string => step.userId);

    if (!value.bpoSteps.every((step: ApprovalStep): boolean => isSelectableUser(value.users[step.userId]))) {
        return false;
    }

    if (bpoIds.includes(value.drafterUAR) || new Set(bpoIds).size !== bpoIds.length) {
        return false;
    }

    return isPeriodTypeValid(value.uarPeriodType);
};

export const formatPeriodType = (periodType?: PeriodType): string => {
    if (periodType === "QUARTERLY") {
        return "Quarterly (Quartal)";
    }

    if (periodType === "MONTHLY") {
        return "Monthly (Bulanan)";
    }

    return "Belum diatur";
};

/**
 * Computes the active calendar period automatically from the current system date (Asia/Jakarta):
 * - QUARTERLY -> current quarter (Q1/Q2/Q3/Q4 + year)
 * - MONTHLY   -> current month (YYYY-MM)
 */
export const getActivePeriodInfo = (
    periodType: PeriodType | undefined,
    referenceDate: Date = new Date()
): ActivePeriodInfoInterface | null => {
    if (!isPeriodTypeValid(periodType)) {
        return null;
    }

    const parts: Intl.DateTimeFormatPart[] = new Intl.DateTimeFormat("en-CA", {
        day: "2-digit",
        month: "2-digit",
        timeZone: "Asia/Jakarta",
        year: "numeric"
    }).formatToParts(referenceDate);

    const year: string = parts.find((part: Intl.DateTimeFormatPart): boolean => part.type === "year")?.value
        || String(referenceDate.getFullYear());
    const month: string = parts.find((part: Intl.DateTimeFormatPart): boolean => part.type === "month")?.value || "01";
    const yearNum: number = Number(year);
    const monthNum: number = Number(month);

    if (periodType === "QUARTERLY") {
        const quarterIndex: number = Math.ceil(monthNum / 3);
        const period: string = `Q${quarterIndex}`;
        const endMonthNum: number = quarterIndex * 3;
        const endMonth: string = String(endMonthNum).padStart(2, "0");
        const lastDay: string = String(new Date(yearNum, endMonthNum, 0).getDate()).padStart(2, "0");

        return {
            dueDate: `${year}-${endMonth}-${lastDay}`,
            label: `${period} ${year}`,
            period,
            periodKey: `${year}-${period}`,
            periodType: "QUARTERLY",
            year
        };
    }

    const lastDayOfMonth: string = String(new Date(yearNum, monthNum, 0).getDate()).padStart(2, "0");

    return {
        dueDate: `${year}-${month}-${lastDayOfMonth}`,
        label: `${MONTH_NAMES_ID[month] || month} ${year} (${year}-${month})`,
        period: month,
        periodKey: `${year}-${month}`,
        periodType: "MONTHLY",
        year
    };
};

/** Checks whether a stored request's year & period match the active calendar period (Q1..Q4 or YYYY-MM). */
export const matchesActivePeriod = (
    requestYear: string | undefined,
    requestPeriod: string | undefined,
    activePeriod: ActivePeriodInfoInterface
): boolean => {
    const normYear: string = (requestYear || "").trim();
    const normPeriod: string = (requestPeriod || "").trim().toUpperCase();

    if (activePeriod.periodType === "QUARTERLY") {
        return normYear === activePeriod.year && normPeriod === activePeriod.period;
    }

    // Monthly: compare canonical YYYY-MM (supports stored "YYYY-MM" or year + "MM")
    const candidateYYYYMM: string = normPeriod.includes("-")
        ? normPeriod
        : `${normYear}-${normPeriod.padStart(2, "0")}`;

    return candidateYYYYMM === activePeriod.periodKey;
};

const readSteps = (value: unknown, initialId: string, legacy: string): ApprovalStep[] => {
    if (value === undefined) {
        return [ { id: initialId, userId: legacy } ];
    }

    if (
        !Array.isArray(value) ||
        !value.length ||
        !value.every(
            (step: unknown): boolean =>
                Boolean(step) &&
                typeof (step as ApprovalStep).id === "string" &&
                Boolean((step as ApprovalStep).id) &&
                typeof (step as ApprovalStep).userId === "string"
        ) ||
        new Set(value.map((step: ApprovalStep): string => step.id)).size !== value.length
    ) {
        throw new Error("Invalid approval steps");
    }

    return value.map((step: ApprovalStep): ApprovalStep => ({ id: step.id, userId: step.userId }));
};

/** Safely extracts PeriodType from either new string field or legacy schedule objects (ignoring quarter/month). */
const extractPeriodType = (value: unknown): PeriodType | undefined => {
    if (value === "QUARTERLY" || value === "MONTHLY") {
        return value;
    }

    if (value && typeof value === "object" && !Array.isArray(value)) {
        const obj: Record<string, unknown> = value as Record<string, unknown>;
        const rawFreq: unknown = obj.periodType ?? obj.frequency;

        if (rawFreq === "QUARTERLY" || rawFreq === "MONTHLY") {
            return rawFreq;
        }
        if (typeof obj.month === "string" && obj.month) {
            return "MONTHLY";
        }
        if (typeof obj.quarter === "string" && obj.quarter) {
            return "QUARTERLY";
        }
    }

    return undefined;
};

export const readPICAssignment = (raw: string | null): PICAssignment => {
    if (!raw) {
        return emptyAssignment();
    }

    const data: Record<string, unknown> = JSON.parse(raw) as Record<string, unknown>;

    if (!data || typeof data.ao !== "string" || typeof data.bpo !== "string" || !Array.isArray(data.history)) {
        throw new Error("Invalid mapping");
    }

    for (const key of [ "drafterUAM", "drafterUAR" ]) {
        if (data[key] !== undefined && typeof data[key] !== "string") {
            throw new Error("Invalid drafter");
        }
    }

    const users: Record<string, PICUser> = {};

    if (data.users !== undefined) {
        if (!data.users || typeof data.users !== "object" || Array.isArray(data.users)) {
            throw new Error("Invalid users");
        }

        for (const [ id, value ] of Object.entries(data.users as Record<string, unknown>)) {
            const user: PICUser = value as PICUser;

            if (!user || user.id !== id || typeof user.userName !== "string" || typeof user.displayName !== "string") {
                throw new Error("Invalid user snapshot");
            }

            users[id] = user;
        }
    }

    const normalizedHistory: PICChange[] = [];

    for (const rawEntry of data.history) {
        const entry: Record<string, unknown> = rawEntry as Record<string, unknown>;

        if (
            !entry ||
            ![ entry.time, entry.oldAO, entry.oldBPO, entry.newAO, entry.newBPO ].every(
                (val: unknown): boolean => typeof val === "string"
            )
        ) {
            throw new Error("Invalid history");
        }

        for (const key of [ "oldAOSteps", "newAOSteps", "oldBPOSteps", "newBPOSteps" ]) {
            if (entry[key] !== undefined) {
                readSteps(entry[key], "history", "");
            }
        }

        for (const key of [ "oldDrafterUAM", "newDrafterUAM", "oldDrafterUAR", "newDrafterUAR" ]) {
            if (entry[key] !== undefined && typeof entry[key] !== "string") {
                throw new Error("Invalid history drafter");
            }
        }

        normalizedHistory.push({
            newAO: entry.newAO as string,
            newAOSteps: entry.newAOSteps as ApprovalStep[] | undefined,
            newBPO: entry.newBPO as string,
            newBPOSteps: entry.newBPOSteps as ApprovalStep[] | undefined,
            newDrafterUAM: entry.newDrafterUAM as string | undefined,
            newDrafterUAR: entry.newDrafterUAR as string | undefined,
            newUamPeriodType: extractPeriodType(entry.newUamPeriodType) ?? extractPeriodType(entry.newUamSchedule),
            newUarPeriodType: extractPeriodType(entry.newUarPeriodType) ?? extractPeriodType(entry.newUarSchedule),
            oldAO: entry.oldAO as string,
            oldAOSteps: entry.oldAOSteps as ApprovalStep[] | undefined,
            oldBPO: entry.oldBPO as string,
            oldBPOSteps: entry.oldBPOSteps as ApprovalStep[] | undefined,
            oldDrafterUAM: entry.oldDrafterUAM as string | undefined,
            oldDrafterUAR: entry.oldDrafterUAR as string | undefined,
            oldUamPeriodType: extractPeriodType(entry.oldUamPeriodType) ?? extractPeriodType(entry.oldUamSchedule),
            oldUarPeriodType: extractPeriodType(entry.oldUarPeriodType) ?? extractPeriodType(entry.oldUarSchedule),
            time: entry.time as string
        });
    }

    const aoSteps: ApprovalStep[] = readSteps(data.aoSteps, "ao-initial", data.ao);
    const bpoSteps: ApprovalStep[] = readSteps(data.bpoSteps, "bpo-initial", data.bpo);

    return {
        ao: aoSteps[0].userId,
        aoSteps,
        bpo: bpoSteps[0].userId,
        bpoSteps,
        drafterUAM: (data.drafterUAM as string) || "",
        drafterUAR: (data.drafterUAR as string) || "",
        history: normalizedHistory,
        uamPeriodType: extractPeriodType(data.uamPeriodType) ?? extractPeriodType(data.uamSchedule) ?? "QUARTERLY",
        uarPeriodType: extractPeriodType(data.uarPeriodType) ?? extractPeriodType(data.uarSchedule) ?? "QUARTERLY",
        users
    };
};
