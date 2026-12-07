/** Assignment persistence is a browser prototype; user lookup uses WSO2 APIs. */
export type PICPermissionMode = "none" | "view" | "update";
export type ScheduleFrequency = "QUARTERLY" | "MONTHLY";

export interface PICUser {
    id: string;
    userName: string;
    displayName: string;
}

export interface ApprovalStep {
    id: string;
    userId: string;
}

export interface GovernanceScheduleInterface {
    frequency: ScheduleFrequency;
    selectedPeriods: string[];
    dueDayOfPeriod: number;
    isActive: boolean;
}

export interface ActivePeriodInfoInterface {
    year: string;
    period: string;
    label: string;
    dueDate: string;
    frequency: ScheduleFrequency;
    isScheduledNow: boolean;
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
    oldUamSchedule?: GovernanceScheduleInterface;
    newUamSchedule?: GovernanceScheduleInterface;
    oldUarSchedule?: GovernanceScheduleInterface;
    newUarSchedule?: GovernanceScheduleInterface;
}

export interface PICAssignment {
    ao: string;
    bpo: string;
    drafterUAM: string;
    drafterUAR: string;
    aoSteps: ApprovalStep[];
    bpoSteps: ApprovalStep[];
    uamSchedule?: GovernanceScheduleInterface;
    uarSchedule?: GovernanceScheduleInterface;
    users: Record<string, PICUser>;
    history: PICChange[];
}

export const QUARTER_OPTIONS: string[] = [ "Q1", "Q2", "Q3", "Q4" ];

export const MONTH_OPTIONS: { value: string; label: string }[] = [
    { label: "Jan", value: "01" },
    { label: "Feb", value: "02" },
    { label: "Mar", value: "03" },
    { label: "Apr", value: "04" },
    { label: "Mei", value: "05" },
    { label: "Jun", value: "06" },
    { label: "Jul", value: "07" },
    { label: "Agu", value: "08" },
    { label: "Sep", value: "09" },
    { label: "Okt", value: "10" },
    { label: "Nov", value: "11" },
    { label: "Des", value: "12" }
];

const MONTH_FULL_NAMES: Record<string, string> = {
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

export const defaultSchedule = (frequency: ScheduleFrequency = "QUARTERLY"): GovernanceScheduleInterface => ({
    dueDayOfPeriod: frequency === "QUARTERLY" ? 15 : 25,
    frequency,
    isActive: true,
    selectedPeriods: frequency === "QUARTERLY"
        ? [ ...QUARTER_OPTIONS ]
        : MONTH_OPTIONS.map((month: { value: string; label: string }): string => month.value)
});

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
    uamSchedule: defaultSchedule("QUARTERLY"),
    uarSchedule: defaultSchedule("QUARTERLY"),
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
    uamSchedule: value.uamSchedule,
    uarSchedule: value.uarSchedule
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

export const isScheduleValid = (schedule?: GovernanceScheduleInterface): boolean => {
    if (!schedule || !schedule.isActive) {
        return false;
    }

    const validPeriods: string[] = schedule.frequency === "QUARTERLY"
        ? QUARTER_OPTIONS
        : MONTH_OPTIONS.map((month: { value: string; label: string }): string => month.value);

    return (
        Array.isArray(schedule.selectedPeriods) &&
        schedule.selectedPeriods.length > 0 &&
        schedule.selectedPeriods.every((period: string): boolean => validPeriods.includes(period)) &&
        Number.isInteger(schedule.dueDayOfPeriod) &&
        schedule.dueDayOfPeriod >= 1 &&
        schedule.dueDayOfPeriod <= 28
    );
};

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

    return value.uamSchedule ? isScheduleValid(value.uamSchedule) : true;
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

    return value.uarSchedule ? isScheduleValid(value.uarSchedule) : true;
};

export const formatScheduleSummary = (schedule?: GovernanceScheduleInterface): string => {
    if (!schedule) {
        return "Belum diatur";
    }

    if (!schedule.isActive) {
        return "Nonaktif";
    }

    const freqLabel: string = schedule.frequency === "QUARTERLY" ? "Quartal" : "Bulanan";
    const periods: string = schedule.frequency === "QUARTERLY"
        ? schedule.selectedPeriods.join(", ")
        : schedule.selectedPeriods.length === 12
            ? "Semua bulan (Jan–Des)"
            : schedule.selectedPeriods
                .map((code: string): string => MONTH_OPTIONS.find((m) => m.value === code)?.label || code)
                .join(", ");

    return `${freqLabel} (${periods}) · Batas tgl ${schedule.dueDayOfPeriod}`;
};

export const getActivePeriodInfo = (
    schedule: GovernanceScheduleInterface | undefined,
    referenceDate: Date = new Date()
): ActivePeriodInfoInterface | null => {
    if (!schedule || !isScheduleValid(schedule)) {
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
    const monthNum: number = Number(month);
    const dueDay: string = String(schedule.dueDayOfPeriod).padStart(2, "0");

    if (schedule.frequency === "QUARTERLY") {
        const quarterIndex: number = Math.ceil(monthNum / 3);
        const period: string = `Q${quarterIndex}`;
        const endMonth: string = String(quarterIndex * 3).padStart(2, "0");

        return {
            dueDate: `${year}-${endMonth}-${dueDay}`,
            frequency: "QUARTERLY",
            isScheduledNow: schedule.selectedPeriods.includes(period),
            label: `${period} ${year}`,
            period,
            year
        };
    }

    return {
        dueDate: `${year}-${month}-${dueDay}`,
        frequency: "MONTHLY",
        isScheduledNow: schedule.selectedPeriods.includes(month),
        label: `${MONTH_FULL_NAMES[month] || month} ${year}`,
        period: month,
        year
    };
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

const readSchedule = (value: unknown): GovernanceScheduleInterface | undefined => {
    if (value === undefined || value === null) {
        return undefined;
    }

    const candidate: Partial<GovernanceScheduleInterface> = value as Partial<GovernanceScheduleInterface>;

    if (
        (candidate.frequency !== "QUARTERLY" && candidate.frequency !== "MONTHLY") ||
        !Array.isArray(candidate.selectedPeriods) ||
        !candidate.selectedPeriods.every((item: unknown): boolean => typeof item === "string") ||
        typeof candidate.dueDayOfPeriod !== "number" ||
        typeof candidate.isActive !== "boolean"
    ) {
        throw new Error("Invalid governance schedule");
    }

    return {
        dueDayOfPeriod: candidate.dueDayOfPeriod,
        frequency: candidate.frequency,
        isActive: candidate.isActive,
        selectedPeriods: [ ...candidate.selectedPeriods ]
    };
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
        history: data.history as PICChange[],
        uamSchedule: readSchedule(data.uamSchedule) ?? defaultSchedule("QUARTERLY"),
        uarSchedule: readSchedule(data.uarSchedule) ?? defaultSchedule("QUARTERLY"),
        users
    };
};
