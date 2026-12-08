package id.telin.iam.uamuar;

import id.telin.iam.uamuar.dto.DashboardAndAuditDtos.DashboardRequestItemDto;
import id.telin.iam.uamuar.dto.DashboardAndAuditDtos.DashboardSummaryResponse;
import id.telin.iam.uamuar.exception.ApiException;
import id.telin.iam.uamuar.security.ActorContext;
import id.telin.iam.uamuar.service.DashboardAndAuditService;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class DashboardAndAuditServiceTest {

    @Test
    void detectsOverdueOnlyForUnapprovedPastDue() {
        LocalDate today = LocalDate.of(2026, 12, 8);
        assertTrue(DashboardAndAuditService.isOverdue("Pending", LocalDate.of(2026, 12, 7), today));
        assertFalse(DashboardAndAuditService.isOverdue("Approved", LocalDate.of(2026, 12, 1), today));
        assertFalse(DashboardAndAuditService.isOverdue("Pending", LocalDate.of(2026, 12, 8), today));
        assertFalse(DashboardAndAuditService.isOverdue("Draft", null, today));
    }

    @Test
    void computesEightWidgetsAndCompletionPercentAccurately() {
        List<DashboardRequestItemDto> rows = List.of(
            new DashboardRequestItemDto("1", "UAM-1", "Req 1", "app-1", "UAM", "2026", "Q4", "Draft", "2027-01-15", "2027-01-15", false, 0, 2, "u-me", false, "2026-12-08T01:00:00Z"),
            new DashboardRequestItemDto("2", "UAM-2", "Req 2", "app-1", "UAM", "2026", "Q4", "Pending", "2026-12-01", "2026-12-01", true, 1, 2, "u-other", true, "2026-12-08T02:00:00Z"),
            new DashboardRequestItemDto("3", "UAR-1", "Camp 1", "app-1", "UAR", "2026", "12", "Returned", "2027-01-15", "2027-01-15", false, 1, 2, "u-me", true, "2026-12-08T03:00:00Z"),
            new DashboardRequestItemDto("4", "UAR-2", "Camp 2", "app-2", "UAR", "2026", "12", "Approved", "2026-11-15", "2026-11-15", false, 2, 2, "u-me", false, "2026-12-08T04:00:00Z")
        );

        DashboardSummaryResponse summary = DashboardAndAuditService.buildSummary(rows, "u-me");
        assertEquals(1, summary.widgets().myUamRequests());
        assertEquals(1, summary.widgets().uamApprovalsPending());
        assertEquals(2, summary.widgets().myUarRequests());
        assertEquals(1, summary.widgets().uarApprovalsPending());
        assertEquals(1, summary.widgets().draft());
        assertEquals(1, summary.widgets().returned());
        assertEquals(1, summary.widgets().approved());
        assertEquals(1, summary.widgets().overdue());
        assertEquals(25, summary.completionPercent());
    }

    @Test
    void rejectsInvalidAuditDomain() {
        DashboardAndAuditService service = new DashboardAndAuditService(null);
        ActorContext actor = new ActorContext("u-me", "admin", "carbon.super");
        ApiException ex = assertThrows(ApiException.class, () ->
            service.listAuditLogs("UNKNOWN", null, null, null, null, null, 0, 20, actor)
        );
        assertEquals(400, ex.getStatus());
    }
}
