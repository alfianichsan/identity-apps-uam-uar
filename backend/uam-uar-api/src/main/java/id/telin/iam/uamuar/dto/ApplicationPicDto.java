package id.telin.iam.uamuar.dto;

import java.util.List;

public record ApplicationPicDto(
    String applicationId,
    String tenantDomain,
    int version,
    PermissionsDto permissions,
    String drafterUAM,
    String drafterUAR,
    String uamPeriodType,
    String uarPeriodType,
    List<ApprovalStepDto> aoSteps,
    List<ApprovalStepDto> bpoSteps
) {
    public record PermissionsDto(boolean canView, boolean canUpdate) {
    }

    public record ApprovalStepDto(String id, int stepOrder, String userId) {
    }

    public record ApplicationPicListResponse(int total, List<ApplicationPicDto> items) {
    }
}
