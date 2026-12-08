package id.telin.iam.uamuar.dto;

import java.util.List;
import java.util.Map;

public final class UamDtos {

    private UamDtos() {
    }

    public record PositionItemDto(String id, String positionShortName) {
    }

    public record PositionsResponse(int total, List<PositionItemDto> items) {
    }

    public record RoleItemDto(String id, String name) {
    }

    public record MatrixRowDto(PositionItemDto position, Map<String, Boolean> grants) {
    }

    public record UamMatrixResponse(String applicationId, List<RoleItemDto> roles, List<MatrixRowDto> rows) {
    }

    public record UamRequestSummaryDto(
        String id,
        String requestCode,
        String applicationId,
        String name,
        String requestType,
        String reviewYear,
        String reviewPeriod,
        String slaDueDate,
        String status,
        int currentStepOrder,
        int totalSteps,
        Integer returnedFromStep,
        Integer returnedToStep,
        String drafterUserId,
        int returnCount,
        String createdAt,
        String updatedAt,
        String approvedAt
    ) {
    }

    public record UamRequestListResponse(int total, int page, int limit, List<UamRequestSummaryDto> items) {
    }

    public record UamRequestItemDto(
        String id,
        String itemType,
        String positionShortName,
        String roleId,
        String roleNameSnapshot,
        String changeAction,
        String reason
    ) {
    }

    public record UamApprovalLogDto(
        String id,
        int stepOrder,
        Integer returnedFromStep,
        Integer returnedToStep,
        String actorUserId,
        String actorRole,
        String action,
        String fromStatus,
        String toStatus,
        String remarks,
        String actedAt
    ) {
    }

    public record UamRequestDetailDto(
        String id,
        String requestCode,
        String applicationId,
        String tenantDomain,
        String name,
        String requestType,
        String reviewYear,
        String reviewPeriod,
        String slaDueDate,
        String status,
        int currentStepOrder,
        int totalSteps,
        Integer returnedFromStep,
        Integer returnedToStep,
        String drafterUserId,
        int returnCount,
        boolean canEditMatrix,
        List<String> allowedActions,
        List<UamRequestItemDto> items,
        List<UamApprovalLogDto> history,
        String createdAt,
        String updatedAt,
        String approvedAt
    ) {
    }

    public record UamActionResponse(
        String id,
        String requestCode,
        String status,
        int currentStepOrder,
        int totalSteps,
        Integer returnedFromStep,
        Integer returnedToStep,
        int returnCount,
        boolean baselinePromoted
    ) {
    }

    public static class MatrixUpdateInput {
        private String positionShortName;
        private String roleId;
        private String roleNameSnapshot;
        private Boolean granted;
        private String reason;

        public String getPositionShortName() {
            return positionShortName;
        }

        public void setPositionShortName(String positionShortName) {
            this.positionShortName = positionShortName;
        }

        public String getRoleId() {
            return roleId;
        }

        public void setRoleId(String roleId) {
            this.roleId = roleId;
        }

        public String getRoleNameSnapshot() {
            return roleNameSnapshot;
        }

        public void setRoleNameSnapshot(String roleNameSnapshot) {
            this.roleNameSnapshot = roleNameSnapshot;
        }

        public Boolean getGranted() {
            return granted;
        }

        public void setGranted(Boolean granted) {
            this.granted = granted;
        }

        public String getReason() {
            return reason;
        }

        public void setReason(String reason) {
            this.reason = reason;
        }
    }

    public static class CreateUamRequestBody {
        private String applicationId;
        private String name;
        private String requestType;
        private String reviewYear;
        private String reviewPeriod;
        private String slaDueDate;
        private Boolean submitImmediately;
        private List<MatrixUpdateInput> items;

        public String getApplicationId() {
            return applicationId;
        }

        public void setApplicationId(String applicationId) {
            this.applicationId = applicationId;
        }

        public String getName() {
            return name;
        }

        public void setName(String name) {
            this.name = name;
        }

        public String getRequestType() {
            return requestType;
        }

        public void setRequestType(String requestType) {
            this.requestType = requestType;
        }

        public String getReviewYear() {
            return reviewYear;
        }

        public void setReviewYear(String reviewYear) {
            this.reviewYear = reviewYear;
        }

        public String getReviewPeriod() {
            return reviewPeriod;
        }

        public void setReviewPeriod(String reviewPeriod) {
            this.reviewPeriod = reviewPeriod;
        }

        public String getSlaDueDate() {
            return slaDueDate;
        }

        public void setSlaDueDate(String slaDueDate) {
            this.slaDueDate = slaDueDate;
        }

        public Boolean getSubmitImmediately() {
            return submitImmediately;
        }

        public void setSubmitImmediately(Boolean submitImmediately) {
            this.submitImmediately = submitImmediately;
        }

        public List<MatrixUpdateInput> getItems() {
            return items;
        }

        public void setItems(List<MatrixUpdateInput> items) {
            this.items = items;
        }
    }

    public static class PatchUamMatrixBody {
        private List<MatrixUpdateInput> matrixUpdates;
        private String remarks;

        public List<MatrixUpdateInput> getMatrixUpdates() {
            return matrixUpdates;
        }

        public void setMatrixUpdates(List<MatrixUpdateInput> matrixUpdates) {
            this.matrixUpdates = matrixUpdates;
        }

        public String getRemarks() {
            return remarks;
        }

        public void setRemarks(String remarks) {
            this.remarks = remarks;
        }
    }

    public static class UamActionBody {
        private String action;
        private String remarks;
        private List<MatrixUpdateInput> matrixUpdates;

        public String getAction() {
            return action;
        }

        public void setAction(String action) {
            this.action = action;
        }

        public String getRemarks() {
            return remarks;
        }

        public void setRemarks(String remarks) {
            this.remarks = remarks;
        }

        public List<MatrixUpdateInput> getMatrixUpdates() {
            return matrixUpdates;
        }

        public void setMatrixUpdates(List<MatrixUpdateInput> matrixUpdates) {
            this.matrixUpdates = matrixUpdates;
        }
    }
}
