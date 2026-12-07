import {
    ActivePeriodInfoInterface,
    PICAssignment,
    PeriodType,
    getActivePeriodInfo,
    isUAMConfigured,
    isUARConfigured,
    matchesActivePeriod,
    picUserLabel
} from "@wso2is/admin.applications.v1/components/settings/application-pic-model";
import { UAMRequest, readUAMStore } from "../uam/model";
import { ReviewRequestInterface, readUARStore, requestStatus } from "../uar/model";

export type Process = "UAM" | "UAR";
export type Status = "Draft" | "Pending" | "Returned" | "Approved";

export interface RequestSummary {
    id: string;
    name: string;
    applicationId: string;
    application: string;
    process: Process;
    year: string;
    period: string;
    status: Status;
    items: number;
    drafter: string;
    approver: string;
    due: string;
    returnEvents: number;
    remarks: string;
}

export interface AppComplianceSummaryInterface {
    applicationId: string;
    applicationName: string;
    uamConfigured: boolean;
    uarConfigured: boolean;
    uamPeriodType?: PeriodType;
    uarPeriodType?: PeriodType;
    uamActivePeriodMissing: boolean;
    uarActivePeriodMissing: boolean;
    uamActiveLabel?: string;
    uarActiveLabel?: string;
    totalRequests: number;
}

export const EXEC_PREFS_STORAGE_KEY: string = "wso2-console:exec-summary-prefs:v1";

export const todayJakartaIso = (): string => {
    const parts: Intl.DateTimeFormatPart[] = new Intl.DateTimeFormat("en-CA", {
        day: "2-digit",
        month: "2-digit",
        timeZone: "Asia/Jakarta",
        year: "numeric"
    }).formatToParts(new Date());
    const y: string = parts.find((p: Intl.DateTimeFormatPart): boolean => p.type === "year")?.value || "2026";
    const m: string = parts.find((p: Intl.DateTimeFormatPart): boolean => p.type === "month")?.value || "01";
    const d: string = parts.find((p: Intl.DateTimeFormatPart): boolean => p.type === "day")?.value || "01";

    return `${y}-${m}-${d}`;
};

export const isOverdue = (request: RequestSummary): boolean =>
    Boolean(request.due) && request.status !== "Approved" && request.due < todayJakartaIso();

export const activePIC = (request: RequestSummary): string =>
    request.status === "Approved" ? "IT Telin (Handover)" : request.status === "Pending" ? request.approver : request.drafter;

export const loadLiveGovernanceSummaries = (
    configuredApps: { id: string; name: string; pic: PICAssignment }[]
): { requests: RequestSummary[]; appBreakdown: AppComplianceSummaryInterface[] } => {
    const uamRequests: UAMRequest[] = readUAMStore().requests;
    const uarCampaigns: ReviewRequestInterface[] = readUARStore().campaigns;
    const appById: Map<string, { id: string; name: string; pic: PICAssignment }> = new Map(
        configuredApps.map((app) => [ app.id, app ])
    );

    const summaries: RequestSummary[] = [
        ...uamRequests.map((req: UAMRequest): RequestSummary => {
            const pic: PICAssignment | undefined = appById.get(req.applicationId)?.pic;
            const lastEvent = req.history[req.history.length - 1];
            const currentAoUserId: string | undefined = req.currentStepOrder > 0
                ? pic?.aoSteps[req.currentStepOrder - 1]?.userId
                : undefined;

            return {
                application: req.applicationName,
                applicationId: req.applicationId,
                approver: pic && currentAoUserId
                    ? `AO ${req.currentStepOrder} (${picUserLabel(currentAoUserId, pic.users)})`
                    : `AO ${Math.max(1, req.currentStepOrder)}`,
                drafter: pic ? picUserLabel(pic.drafterUAM, pic.users) : "Drafter UAM",
                due: req.dueDate || "",
                id: req.id,
                items: req.positions.length,
                name: req.name,
                period: req.reviewPeriod,
                process: "UAM",
                remarks: lastEvent?.remarks || lastEvent?.action || "—",
                returnEvents: req.returnCount,
                status: req.status,
                year: req.reviewYear
            };
        }),
        ...uarCampaigns.map((camp: ReviewRequestInterface): RequestSummary => {
            const pic: PICAssignment | undefined = appById.get(camp.application)?.pic;
            const lastEvent = camp.history[camp.history.length - 1];

            return {
                application: camp.applicationName,
                applicationId: camp.application,
                approver: pic?.bpoSteps[0]
                    ? `BPO (${picUserLabel(pic.bpoSteps[0].userId, pic.users)})`
                    : "BPO",
                drafter: pic ? picUserLabel(pic.drafterUAR, pic.users) : "Drafter UAR",
                due: camp.due || "",
                id: camp.id,
                items: camp.items.length,
                name: camp.name,
                period: camp.period,
                process: "UAR",
                remarks: lastEvent?.remarks || lastEvent?.action || "—",
                returnEvents: camp.returnCount,
                status: requestStatus(camp),
                year: camp.year
            };
        })
    ];

    const appBreakdown: AppComplianceSummaryInterface[] = configuredApps.map(
        (app): AppComplianceSummaryInterface => {
            const uamOk: boolean = isUAMConfigured(app.pic);
            const uarOk: boolean = isUARConfigured(app.pic);
            const uamPeriod: ActivePeriodInfoInterface | null = uamOk ? getActivePeriodInfo(app.pic.uamPeriodType) : null;
            const uarPeriod: ActivePeriodInfoInterface | null = uarOk ? getActivePeriodInfo(app.pic.uarPeriodType) : null;
            const appUam = uamRequests.filter((r: UAMRequest): boolean => r.applicationId === app.id);
            const appUar = uarCampaigns.filter((c: ReviewRequestInterface): boolean => c.application === app.id);

            return {
                applicationId: app.id,
                applicationName: app.name,
                totalRequests: appUam.length + appUar.length,
                uamActiveLabel: uamPeriod?.label,
                uamActivePeriodMissing: Boolean(
                    uamPeriod &&
                    !appUam.some((r: UAMRequest) => matchesActivePeriod(r.reviewYear, r.reviewPeriod, uamPeriod))
                ),
                uamConfigured: uamOk,
                uamPeriodType: uamOk ? app.pic.uamPeriodType : undefined,
                uarActiveLabel: uarPeriod?.label,
                uarActivePeriodMissing: Boolean(
                    uarPeriod &&
                    !appUar.some((c: ReviewRequestInterface) => matchesActivePeriod(c.year, c.period, uarPeriod))
                ),
                uarConfigured: uarOk,
                uarPeriodType: uarOk ? app.pic.uarPeriodType : undefined
            };
        }
    );

    return { appBreakdown, requests: summaries };
};

export const readWidgetPreferences = (count: number): boolean[] => {
    try {
        const raw: string | null = window.localStorage.getItem(EXEC_PREFS_STORAGE_KEY);

        if (!raw) {
            return Array.from({ length: count }, (): boolean => true);
        }
        const parsed: unknown = JSON.parse(raw);

        if (Array.isArray(parsed) && parsed.length === count) {
            return parsed.map((v: unknown): boolean => Boolean(v));
        }
    } catch {
        // Fallback to all enabled
    }

    return Array.from({ length: count }, (): boolean => true);
};

export const writeWidgetPreferences = (enabled: boolean[]): void => {
    window.localStorage.setItem(EXEC_PREFS_STORAGE_KEY, JSON.stringify(enabled));
};

export const csvForRequests = (requests: RequestSummary[]): string => {
    const rows: string[][] = [
        [
            "Request ID",
            "Nama",
            "Aplikasi",
            "Proses",
            "Tahun",
            "Periode",
            "Status",
            "Item Akses",
            "PIC Aktif",
            "Approver",
            "Jatuh Tempo",
            "Overdue",
            "Kejadian Return",
            "Remarks"
        ],
        ...requests.map((request: RequestSummary): string[] => [
            request.id,
            request.name,
            request.application,
            request.process,
            request.year,
            request.period,
            request.status,
            String(request.items),
            activePIC(request),
            request.approver,
            request.due || "—",
            isOverdue(request) ? "Ya" : "Tidak",
            String(request.returnEvents),
            request.remarks
        ])
    ];

    return `\uFEFF${rows
        .map((row: string[]): string =>
            row
                .map((cell: string): string =>
                    `"${(/^[\s]*[=+@-]/.test(cell) ? `'${cell}` : cell).replace(/"/g, "\"\"")}"`
                )
                .join(",")
        )
        .join("\r\n")}`;
};
