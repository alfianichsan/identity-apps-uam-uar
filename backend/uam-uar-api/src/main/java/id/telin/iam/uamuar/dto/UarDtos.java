package id.telin.iam.uamuar.dto;

import java.util.List;
import java.util.Map;

public final class UarDtos {

    private UarDtos() {
    }

    public record AppUserAccessDto(
        String userId,
        String clientId,
        String nik,
        String displayName,
        String email,
        String unit,
        String positionCode,
        String positionName,
        List<String> roles,
        String appAccessStatus,
        boolean isEnabled,
        String remarks,
        String updatedAt
    ) {
    }

    public record AppUserListResponse(
        String applicationId,
        String clientId,
        int total,
        int page,
        int limit,
        List<AppUserAccessDto> items
    ) {
    }

    public record UarItemCountsDto(int total, int draft, int pending, int returned, int approved) {
    }

    public record UarCampaignSummaryDto(
        String id,
        String campaignCode,
        String applicationId,
        String name,
        String reviewYear,
        String reviewPeriod,
        String dueDate,
        String slaDueDate,
        String ndeNumber,
        String status,
        int totalBpoSteps,
        String drafterUserId,
        int returnCount,
        UarItemCountsDto itemCounts,
        String createdAt,
        String updatedAt,
        String approvedAt
    ) {
    }

    public record UarCampaignListResponse(int total, int page, int limit, List<UarCampaignSummaryDto> items) {
    }

    public record UarCreateCampaignResponse(
        String id,
        String campaignCode,
        String applicationId,
        String name,
        String reviewYear,
        String reviewPeriod,
        String slaDueDate,
        String status,
        int populatedItemCount,
        int totalBpoSteps
    ) {
    }

    public record UarReviewItemDto(
        String id,
        String targetUserId,
        String nik,
        String user,
        String email,
        String unit,
        String positionCode,
        String position,
        String previousPosition,
        String roleId,
        String role,
        String appAccessStatus,
        String userCategory,
        String followUpActionCode,
        String actionType,
        String effectiveDate,
        String targetRoleName,
        String supportingDocRef,
        String supportingDocValidUntil,
        String accountCreatedDate,
        String lastLoginAt,
        String criteria,
        String exceptionName,
        String recommendation,
        String justification,
        String reviewerComment,
        String status,
        int currentBpoStep,
        Integer returnedFromStep,
        Integer returnedToStep,
        boolean canEditItem,
        List<String> allowedActions
    ) {
    }

    public record UarApprovalLogDto(
        String id,
        String itemId,
        int stepOrder,
        Integer returnedFromStep,
        Integer returnedToStep,
        String actorUserId,
        String actorRole,
        String action,
        String remarks,
        List<String> affectedItemIds,
        String actedAt
    ) {
    }

    public record UarCampaignItemsResponse(
        UarCampaignSummaryDto campaign,
        boolean canEditCampaign,
        Map<Integer, String> bpoSteps,
        int total,
        int page,
        int limit,
        List<UarReviewItemDto> items,
        List<UarApprovalLogDto> history
    ) {
    }

    public record UarPatchItemsResponse(int updatedCount, String ndeNumber, String updatedAt) {
    }

    public record UarActionResponse(
        String campaignId,
        String campaignCode,
        String campaignStatus,
        int processedCount,
        Integer returnedFromStep,
        Integer returnedToStep,
        String targetActorRole,
        int statusLogsRecorded
    ) {
    }

    public static class PopulateItemInput {
        private String targetUserId;
        private String nik;
        private String userName;
        private String email;
        private String unit;
        private String positionCode;
        private String positionName;
        private String previousPositionName;
        private String roleId;
        private String roleName;
        private String appAccessStatus;
        private String userCategory;
        private String accountCreatedDate;
        private String lastLoginAt;
        private String criteria;

        public String getTargetUserId() { return targetUserId; }
        public void setTargetUserId(String targetUserId) { this.targetUserId = targetUserId; }
        public String getNik() { return nik; }
        public void setNik(String nik) { this.nik = nik; }
        public String getUserName() { return userName; }
        public void setUserName(String userName) { this.userName = userName; }
        public String getEmail() { return email; }
        public void setEmail(String email) { this.email = email; }
        public String getUnit() { return unit; }
        public void setUnit(String unit) { this.unit = unit; }
        public String getPositionCode() { return positionCode; }
        public void setPositionCode(String positionCode) { this.positionCode = positionCode; }
        public String getPositionName() { return positionName; }
        public void setPositionName(String positionName) { this.positionName = positionName; }
        public String getPreviousPositionName() { return previousPositionName; }
        public void setPreviousPositionName(String previousPositionName) { this.previousPositionName = previousPositionName; }
        public String getRoleId() { return roleId; }
        public void setRoleId(String roleId) { this.roleId = roleId; }
        public String getRoleName() { return roleName; }
        public void setRoleName(String roleName) { this.roleName = roleName; }
        public String getAppAccessStatus() { return appAccessStatus; }
        public void setAppAccessStatus(String appAccessStatus) { this.appAccessStatus = appAccessStatus; }
        public String getUserCategory() { return userCategory; }
        public void setUserCategory(String userCategory) { this.userCategory = userCategory; }
        public String getAccountCreatedDate() { return accountCreatedDate; }
        public void setAccountCreatedDate(String accountCreatedDate) { this.accountCreatedDate = accountCreatedDate; }
        public String getLastLoginAt() { return lastLoginAt; }
        public void setLastLoginAt(String lastLoginAt) { this.lastLoginAt = lastLoginAt; }
        public String getCriteria() { return criteria; }
        public void setCriteria(String criteria) { this.criteria = criteria; }
    }

    public static class CreateUarCampaignBody {
        private String applicationId;
        private String clientId;
        private String name;
        private String reviewYear;
        private String reviewPeriod;
        private String dueDate;
        private String ndeNumber;
        private List<PopulateItemInput> items;

        public String getApplicationId() { return applicationId; }
        public void setApplicationId(String applicationId) { this.applicationId = applicationId; }
        public String getClientId() { return clientId; }
        public void setClientId(String clientId) { this.clientId = clientId; }
        public String getName() { return name; }
        public void setName(String name) { this.name = name; }
        public String getReviewYear() { return reviewYear; }
        public void setReviewYear(String reviewYear) { this.reviewYear = reviewYear; }
        public String getReviewPeriod() { return reviewPeriod; }
        public void setReviewPeriod(String reviewPeriod) { this.reviewPeriod = reviewPeriod; }
        public String getDueDate() { return dueDate; }
        public void setDueDate(String dueDate) { this.dueDate = dueDate; }
        public String getNdeNumber() { return ndeNumber; }
        public void setNdeNumber(String ndeNumber) { this.ndeNumber = ndeNumber; }
        public List<PopulateItemInput> getItems() { return items; }
        public void setItems(List<PopulateItemInput> items) { this.items = items; }
    }

    public static class UarItemUpdateInput {
        private String itemId;
        private String userCategory;
        private String followUpActionCode;
        private String actionType;
        private String effectiveDate;
        private String targetRoleName;
        private String supportingDocRef;
        private String supportingDocValidUntil;
        private String justification;
        private String reviewerComment;

        public String getItemId() { return itemId; }
        public void setItemId(String itemId) { this.itemId = itemId; }
        public String getUserCategory() { return userCategory; }
        public void setUserCategory(String userCategory) { this.userCategory = userCategory; }
        public String getFollowUpActionCode() { return followUpActionCode; }
        public void setFollowUpActionCode(String followUpActionCode) { this.followUpActionCode = followUpActionCode; }
        public String getActionType() { return actionType; }
        public void setActionType(String actionType) { this.actionType = actionType; }
        public String getEffectiveDate() { return effectiveDate; }
        public void setEffectiveDate(String effectiveDate) { this.effectiveDate = effectiveDate; }
        public String getTargetRoleName() { return targetRoleName; }
        public void setTargetRoleName(String targetRoleName) { this.targetRoleName = targetRoleName; }
        public String getSupportingDocRef() { return supportingDocRef; }
        public void setSupportingDocRef(String supportingDocRef) { this.supportingDocRef = supportingDocRef; }
        public String getSupportingDocValidUntil() { return supportingDocValidUntil; }
        public void setSupportingDocValidUntil(String supportingDocValidUntil) { this.supportingDocValidUntil = supportingDocValidUntil; }
        public String getJustification() { return justification; }
        public void setJustification(String justification) { this.justification = justification; }
        public String getReviewerComment() { return reviewerComment; }
        public void setReviewerComment(String reviewerComment) { this.reviewerComment = reviewerComment; }
    }

    public static class PatchUarItemsBody {
        private String name;
        private String ndeNumber;
        private String remarks;
        private List<UarItemUpdateInput> updates;

        public String getName() { return name; }
        public void setName(String name) { this.name = name; }
        public String getNdeNumber() { return ndeNumber; }
        public void setNdeNumber(String ndeNumber) { this.ndeNumber = ndeNumber; }
        public String getRemarks() { return remarks; }
        public void setRemarks(String remarks) { this.remarks = remarks; }
        public List<UarItemUpdateInput> getUpdates() { return updates; }
        public void setUpdates(List<UarItemUpdateInput> updates) { this.updates = updates; }
    }

    public static class UarActionBody {
        private String action;
        private String clientId;
        private List<String> itemIds;
        private String remarks;
        private List<UarItemUpdateInput> itemUpdates;

        public String getAction() { return action; }
        public void setAction(String action) { this.action = action; }
        public String getClientId() { return clientId; }
        public void setClientId(String clientId) { this.clientId = clientId; }
        public List<String> getItemIds() { return itemIds; }
        public void setItemIds(List<String> itemIds) { this.itemIds = itemIds; }
        public String getRemarks() { return remarks; }
        public void setRemarks(String remarks) { this.remarks = remarks; }
        public List<UarItemUpdateInput> getItemUpdates() { return itemUpdates; }
        public void setItemUpdates(List<UarItemUpdateInput> itemUpdates) { this.itemUpdates = itemUpdates; }
    }
}
