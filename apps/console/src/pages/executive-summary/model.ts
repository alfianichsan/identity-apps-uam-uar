import useRequest, {
    RequestConfigInterface,
    RequestErrorInterface,
    RequestResultInterface
} from "@wso2is/admin.core.v1/hooks/use-request";
import { store } from "@wso2is/admin.core.v1/store";
import { HttpMethods } from "@wso2is/core/models";
import { PeriodType } from "@wso2is/admin.applications.v1/components/settings/application-pic-model";

export type Process = "UAM" | "UAR";
export type Status = "Draft" | "Pending" | "Returned" | "Approved";

export interface DashboardWidgetsApiInterface {
    myUamRequests: number;
    uamApprovalsPending: number;
    myUarRequests: number;
    uarApprovalsPending: number;
    draft: number;
    returned: number;
    approved: number;
    overdue: number;
}

export interface DashboardRequestItemApiInterface {
    id: string;
    code: string;
    name: string;
    applicationId: string;
    process: Process;
    reviewYear: string;
    reviewPeriod: string;
    status: Status;
    dueDate?: string | null;
    slaDueDate?: string | null;
    overdue: boolean;
    currentStepOrder: number;
    totalSteps: number;
    drafterUserId: string;
    pendingMyApproval: boolean;
    updatedAt: string;
}

export interface DashboardSummaryResponseInterface {
    widgets: DashboardWidgetsApiInterface;
    completionPercent: number;
    totalRequests: number;
    requests: DashboardRequestItemApiInterface[];
}

export interface DashboardApplicationApiInterface {
    applicationId: string;
    uamPeriodType: PeriodType;
    uarPeriodType: PeriodType;
    uamTotal: number;
    uarTotal: number;
    pendingApprovals: number;
    overdueCount: number;
    userRolesInApp: string[];
}

export interface DashboardApplicationsResponseInterface {
    total: number;
    applications: DashboardApplicationApiInterface[];
}

export interface AppComplianceSummaryInterface {
    applicationId: string;
    applicationName: string;
    uamPeriodType: PeriodType;
    uarPeriodType: PeriodType;
    uamTotal: number;
    uarTotal: number;
    totalRequests: number;
    pendingApprovals: number;
    overdueCount: number;
    uamActivePeriodMissing: boolean;
    uarActivePeriodMissing: boolean;
    uamActiveLabel?: string;
    uarActiveLabel?: string;
}

export const EXEC_PREFS_STORAGE_KEY: string = "wso2-console:exec-summary-prefs:v1";

export const useDashboardSummary = (
    processFilter: string = "All"
): RequestResultInterface<DashboardSummaryResponseInterface, RequestErrorInterface> => {
    const serverHost: string = store.getState().config.deployment.serverHost;
    const query: string = processFilter && processFilter !== "All" ? `?process=${encodeURIComponent(processFilter)}` : "";
    const requestConfig: RequestConfigInterface = {
        headers: { Accept: "application/json" },
        method: HttpMethods.GET,
        url: `${serverHost}/api/uam-uar/v1/dashboard/summary${query}`
    };
    const { data, error, isLoading, isValidating, mutate } = useRequest<
        DashboardSummaryResponseInterface,
        RequestErrorInterface
    >(requestConfig, { revalidateOnFocus: false });

    return {
        data,
        error,
        isLoading: isLoading ?? (!error && !data),
        isValidating,
        mutate
    };
};

export const useDashboardApplications = (): RequestResultInterface<
    DashboardApplicationsResponseInterface,
    RequestErrorInterface
> => {
    const serverHost: string = store.getState().config.deployment.serverHost;
    const requestConfig: RequestConfigInterface = {
        headers: { Accept: "application/json" },
        method: HttpMethods.GET,
        url: `${serverHost}/api/uam-uar/v1/dashboard/applications`
    };
    const { data, error, isLoading, isValidating, mutate } = useRequest<
        DashboardApplicationsResponseInterface,
        RequestErrorInterface
    >(requestConfig, { revalidateOnFocus: false });

    return {
        data,
        error,
        isLoading: isLoading ?? (!error && !data),
        isValidating,
        mutate
    };
};

// ponytail: per-browser widget toggle stays in localStorage; move to backend only if cross-device sync is needed.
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

export const csvForRequests = (
    requests: DashboardRequestItemApiInterface[],
    appNames: Map<string, string>
): string => {
    const rows: string[][] = [
        [
            "Kode Request",
            "Nama",
            "Aplikasi",
            "Proses",
            "Tahun",
            "Periode",
            "Status",
            "Step",
            "Jatuh Tempo",
            "Overdue"
        ],
        ...requests.map((request: DashboardRequestItemApiInterface): string[] => [
            request.code,
            request.name,
            appNames.get(request.applicationId) || request.applicationId,
            request.process,
            request.reviewYear,
            request.reviewPeriod,
            request.status,
            `${request.currentStepOrder}/${request.totalSteps}`,
            request.dueDate || request.slaDueDate || "—",
            request.overdue ? "Ya" : "Tidak"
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
