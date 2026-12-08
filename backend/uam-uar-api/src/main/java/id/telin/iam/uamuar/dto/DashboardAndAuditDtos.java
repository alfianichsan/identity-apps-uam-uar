package id.telin.iam.uamuar.dto;

import java.util.List;

public final class DashboardAndAuditDtos {

    private DashboardAndAuditDtos() {
    }

    public record DashboardWidgetsDto(
        int myUamRequests,
        int uamApprovalsPending,
        int myUarRequests,
        int uarApprovalsPending,
        int draft,
        int returned,
        int approved,
        int overdue
    ) {
    }

    public record DashboardRequestItemDto(
        String id,
        String code,
        String name,
        String applicationId,
        String process,
        String reviewYear,
        String reviewPeriod,
        String status,
        String dueDate,
        String slaDueDate,
        boolean overdue,
        int currentStepOrder,
        int totalSteps,
        String drafterUserId,
        boolean pendingMyApproval,
        String updatedAt
    ) {
    }

    public record DashboardSummaryResponse(
        DashboardWidgetsDto widgets,
        int completionPercent,
        int totalRequests,
        List<DashboardRequestItemDto> requests
    ) {
    }

    public record DashboardApplicationDto(
        String applicationId,
        String uamPeriodType,
        String uarPeriodType,
        int uamTotal,
        int uarTotal,
        int pendingApprovals,
        int overdueCount,
        List<String> userRolesInApp
    ) {
    }

    public record DashboardApplicationsResponse(int total, List<DashboardApplicationDto> applications) {
    }

    public record AuditLogItemDto(
        String id,
        String domain,
        String referenceCode,
        String applicationId,
        String actorUserId,
        String actorRole,
        String action,
        String remarks,
        String actedAt
    ) {
    }

    public record AuditLogListResponse(int total, int page, int limit, List<AuditLogItemDto> items) {
    }
}
