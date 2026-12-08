import { AsgardeoSPAClient, HttpClientInstance } from "@asgardeo/auth-react";
import useRequest, {
    RequestConfigInterface,
    RequestErrorInterface,
    RequestResultInterface
} from "@wso2is/admin.core.v1/hooks/use-request";
import { store } from "@wso2is/admin.core.v1/store";
import { HttpMethods } from "@wso2is/core/models";
import {
    ApiApplicationPicListResponseInterface,
    extractUamApiError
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

export interface GeneralVariableLoVInterface {
    id?: string;
    entityGroup: string;
    variableCode: string;
    variableLabel: string;
    description: string;
    sortOrder: number;
    isActive: boolean;
    extraConfig: UARActionExtraConfigInterface;
}

export interface GeneralVariablesResponseInterface {
    entityGroup: string;
    total: number;
    items: GeneralVariableLoVInterface[];
}

export interface UarItemCountsApiInterface {
    total: number;
    draft: number;
    pending: number;
    returned: number;
    approved: number;
}

export interface UarCampaignSummaryApiInterface {
    id: string;
    campaignCode: string;
    applicationId: string;
    name: string;
    reviewYear: string;
    reviewPeriod: string;
    dueDate?: string | null;
    slaDueDate?: string | null;
    ndeNumber?: string | null;
    status: ItemStatus;
    totalBpoSteps: number;
    drafterUserId: string;
    returnCount: number;
    itemCounts: UarItemCountsApiInterface;
    createdAt: string;
    updatedAt: string;
    approvedAt?: string | null;
}

export interface UarCampaignListResponseInterface {
    total: number;
    page: number;
    limit: number;
    items: UarCampaignSummaryApiInterface[];
}

export interface UarCreateCampaignResponseInterface {
    id: string;
    campaignCode: string;
    applicationId: string;
    name: string;
    reviewYear: string;
    reviewPeriod: string;
    slaDueDate: string;
    status: ItemStatus;
    populatedItemCount: number;
    totalBpoSteps: number;
}

export interface UarReviewItemApiInterface {
    id: string;
    targetUserId: string;
    nik?: string | null;
    user: string;
    email: string;
    unit?: string | null;
    positionCode?: string | null;
    position?: string | null;
    previousPosition?: string | null;
    roleId: string;
    role: string;
    appAccessStatus: "ACTIVE" | "INACTIVE";
    userCategory: UARUserCategory;
    followUpActionCode: string;
    actionType: UARItemActionType;
    effectiveDate?: string | null;
    targetRoleName?: string | null;
    supportingDocRef?: string | null;
    supportingDocValidUntil?: string | null;
    accountCreatedDate?: string | null;
    lastLoginAt?: string | null;
    criteria?: string | null;
    exceptionName?: string | null;
    recommendation: string;
    justification?: string | null;
    reviewerComment?: string | null;
    status: ItemStatus;
    currentBpoStep: number;
    returnedFromStep?: number | null;
    returnedToStep?: number | null;
    canEditItem: boolean;
    allowedActions: string[];
}

export interface UarApprovalLogApiInterface {
    id: string;
    itemId?: string | null;
    stepOrder: number;
    returnedFromStep?: number | null;
    returnedToStep?: number | null;
    actorUserId: string;
    actorRole: string;
    action: string;
    remarks?: string | null;
    affectedItemIds: string[];
    actedAt: string;
}

export interface UarCampaignItemsResponseInterface {
    campaign: UarCampaignSummaryApiInterface;
    canEditCampaign: boolean;
    bpoSteps: Record<string, string>;
    total: number;
    page: number;
    limit: number;
    items: UarReviewItemApiInterface[];
    history: UarApprovalLogApiInterface[];
}

export interface UarItemUpdatePayloadInterface {
    itemId: string;
    userCategory?: UARUserCategory;
    followUpActionCode?: string;
    actionType?: UARItemActionType;
    effectiveDate?: string;
    targetRoleName?: string;
    supportingDocRef?: string;
    supportingDocValidUntil?: string;
    justification?: string;
    reviewerComment?: string;
}

export interface CreateUarCampaignPayloadInterface {
    applicationId: string;
    clientId?: string;
    name: string;
    reviewYear: string;
    reviewPeriod: string;
    dueDate?: string;
    ndeNumber?: string;
}

export interface PatchUarItemsPayloadInterface {
    name?: string;
    ndeNumber?: string;
    remarks?: string;
    updates?: UarItemUpdatePayloadInterface[];
}

export interface UarActionPayloadInterface {
    action: "SUBMIT" | "RESUBMIT" | "APPROVE" | "RETURN";
    clientId?: string;
    itemIds: string[];
    remarks?: string;
    itemUpdates?: UarItemUpdatePayloadInterface[];
}

export interface UarActionResponseInterface {
    campaignId: string;
    campaignCode: string;
    campaignStatus: ItemStatus;
    processedCount: number;
    returnedFromStep?: number | null;
    returnedToStep?: number | null;
    targetActorRole: string;
    statusLogsRecorded: number;
}

const uarHttpClient: HttpClientInstance = AsgardeoSPAClient.getInstance().httpRequest.bind(
    AsgardeoSPAClient.getInstance()
);

export const extractUarApiError = (err: unknown, fallback: string): string => extractUamApiError(err, fallback);

export const useUarFollowUpActionLoV = (
    shouldFetch: boolean = true
): RequestResultInterface<GeneralVariablesResponseInterface, RequestErrorInterface> => {
    const serverHost: string = store.getState().config.deployment.serverHost;
    const requestConfig: RequestConfigInterface = {
        headers: { Accept: "application/json" },
        method: HttpMethods.GET,
        url: `${serverHost}/api/uam-uar/v1/variables?entityGroup=${UAR_FOLLOW_UP_ENTITY_GROUP}&activeOnly=true`
    };
    const { data, error, isLoading, isValidating, mutate } = useRequest<
        GeneralVariablesResponseInterface,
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

export const useConfiguredUarPics = (
    shouldFetch: boolean = true
): RequestResultInterface<ApiApplicationPicListResponseInterface, RequestErrorInterface> => {
    const serverHost: string = store.getState().config.deployment.serverHost;
    const requestConfig: RequestConfigInterface = {
        headers: { Accept: "application/json" },
        method: HttpMethods.GET,
        url: `${serverHost}/api/uam-uar/v1/applications/pic?module=UAR`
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

export const useUarCampaigns = (
    applicationId: string,
    shouldFetch: boolean = true
): RequestResultInterface<UarCampaignListResponseInterface, RequestErrorInterface> => {
    const serverHost: string = store.getState().config.deployment.serverHost;
    const enabled: boolean = shouldFetch && Boolean(applicationId);
    const requestConfig: RequestConfigInterface = {
        headers: { Accept: "application/json" },
        method: HttpMethods.GET,
        url: `${serverHost}/api/uam-uar/v1/uar/campaigns?applicationId=${encodeURIComponent(applicationId)}&page=0&limit=100`
    };
    const { data, error, isLoading, isValidating, mutate } = useRequest<
        UarCampaignListResponseInterface,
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

export const useUarCampaignItems = (
    campaignId: string,
    shouldFetch: boolean = true
): RequestResultInterface<UarCampaignItemsResponseInterface, RequestErrorInterface> => {
    const serverHost: string = store.getState().config.deployment.serverHost;
    const enabled: boolean = shouldFetch && Boolean(campaignId);
    const requestConfig: RequestConfigInterface = {
        headers: { Accept: "application/json" },
        method: HttpMethods.GET,
        url: `${serverHost}/api/uam-uar/v1/uar/campaigns/${encodeURIComponent(campaignId)}/items?page=0&limit=200`
    };
    const { data, error, isLoading, isValidating, mutate } = useRequest<
        UarCampaignItemsResponseInterface,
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

export const createUarCampaignApi = async (
    payload: CreateUarCampaignPayloadInterface
): Promise<UarCreateCampaignResponseInterface> => {
    const serverHost: string = store.getState().config.deployment.serverHost;
    const response = await uarHttpClient({
        data: payload,
        headers: {
            "Accept": "application/json",
            "Content-Type": "application/json"
        },
        method: HttpMethods.POST,
        url: `${serverHost}/api/uam-uar/v1/uar/campaigns`
    });

    return response.data as UarCreateCampaignResponseInterface;
};

export const patchUarItemsApi = async (
    campaignId: string,
    payload: PatchUarItemsPayloadInterface
): Promise<{ updatedCount: number; ndeNumber?: string | null; updatedAt: string }> => {
    const serverHost: string = store.getState().config.deployment.serverHost;
    const response = await uarHttpClient({
        data: payload,
        headers: {
            "Accept": "application/json",
            "Content-Type": "application/json"
        },
        method: HttpMethods.PATCH,
        url: `${serverHost}/api/uam-uar/v1/uar/campaigns/${encodeURIComponent(campaignId)}/items`
    });

    return response.data as { updatedCount: number; ndeNumber?: string | null; updatedAt: string };
};

export const performUarActionApi = async (
    campaignId: string,
    payload: UarActionPayloadInterface
): Promise<UarActionResponseInterface> => {
    const serverHost: string = store.getState().config.deployment.serverHost;
    const response = await uarHttpClient({
        data: payload,
        headers: {
            "Accept": "application/json",
            "Content-Type": "application/json"
        },
        method: HttpMethods.POST,
        url: `${serverHost}/api/uam-uar/v1/uar/campaigns/${encodeURIComponent(campaignId)}/actions`
    });

    return response.data as UarActionResponseInterface;
};

export const fetchUarCsvApi = async (campaignId: string): Promise<string> => {
    const serverHost: string = store.getState().config.deployment.serverHost;
    const response = await uarHttpClient({
        headers: { Accept: "text/csv" },
        method: HttpMethods.GET,
        url: `${serverHost}/api/uam-uar/v1/uar/campaigns/${encodeURIComponent(campaignId)}/items?format=csv`
    });

    return typeof response.data === "string" ? response.data : String(response.data ?? "");
};
