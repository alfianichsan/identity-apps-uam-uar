package id.telin.iam.uamuar;

import id.telin.iam.uamuar.exception.ApiException;
import id.telin.iam.uamuar.repository.UarRepository.FollowUpLoV;
import id.telin.iam.uamuar.service.UarService;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class UarServiceTest {

    @Test
    void activeHolderEditingEnforcesStepAndApprovedLock() {
        Map<Integer, String> bpoSteps = Map.of(1, "u-bpo-1", 2, "u-bpo-2");

        // Step 0: Drafter UAR only
        assertTrue(UarService.canEditItem("Draft", 0, "u-drafter", bpoSteps, "u-drafter"));
        assertTrue(UarService.canEditItem("Returned", 0, "u-drafter", bpoSteps, "u-drafter"));
        assertFalse(UarService.canEditItem("Draft", 0, "u-drafter", bpoSteps, "u-bpo-1"));

        // Step 1: BPO 1 only
        assertTrue(UarService.canEditItem("Pending", 1, "u-drafter", bpoSteps, "u-bpo-1"));
        assertTrue(UarService.canEditItem("Returned", 1, "u-drafter", bpoSteps, "u-bpo-1"));
        assertFalse(UarService.canEditItem("Pending", 1, "u-drafter", bpoSteps, "u-drafter"));
        assertFalse(UarService.canEditItem("Pending", 1, "u-drafter", bpoSteps, "u-bpo-2"));

        // Approved is always read-only
        assertFalse(UarService.canEditItem("Approved", 2, "u-drafter", bpoSteps, "u-bpo-2"));
        assertEquals(List.of("APPROVE", "RETURN"), UarService.allowedItemActions("Pending", 1, "u-drafter", bpoSteps, "u-bpo-1"));
        assertEquals(List.of("RESUBMIT"), UarService.allowedItemActions("Returned", 0, "u-drafter", bpoSteps, "u-drafter"));
    }

    @Test
    void validatesRoleModificationRequiresTargetRoleAndBa() {
        FollowUpLoV roleMod = new FollowUpLoV(
            "ROLE_MODIFICATION",
            "Role Modification",
            Map.of("requiresTargetRole", true, "requiresBa", true)
        );
        LocalDate today = LocalDate.of(2026, 12, 8);

        ApiException missingRole = assertThrows(ApiException.class, () ->
            UarService.validateItemForTransition("Andi", "Editor", "USER_ACTIVE", roleMod, "", "BA-001", null, "Perlu turun role", null, today)
        );
        assertEquals(400, missingRole.getStatus());

        ApiException missingBa = assertThrows(ApiException.class, () ->
            UarService.validateItemForTransition("Andi", "Editor", "USER_ACTIVE", roleMod, "Viewer", "", null, "Perlu turun role", null, today)
        );
        assertEquals(400, missingBa.getStatus());

        assertDoesNotThrow(() ->
            UarService.validateItemForTransition("Andi", "Editor", "USER_ACTIVE", roleMod, "Viewer", "BA-001", null, "Perlu turun role", null, today)
        );
    }

    @Test
    void validatesBaMaxOneYearAndNdeForExceptionAndUserReview() {
        FollowUpLoV exceptionLov = new FollowUpLoV(
            "REQUEST_EXCEPTION",
            "Request Exception",
            Map.of("requiresNde", true, "requiresBa", true, "maxBaOneYear", true)
        );
        FollowUpLoV okLov = new FollowUpLoV(
            "OK_ACCORDING_TO_ASSIGNMENT",
            "OK according to assignment",
            Map.of("requiresBaForUserReview", true, "maxBaOneYear", true)
        );
        LocalDate today = LocalDate.of(2026, 12, 8);

        // Missing NDE for Request Exception
        assertThrows(ApiException.class, () ->
            UarService.validateItemForTransition("Dina", "Admin", "USER_REVIEW", exceptionLov, null, "BA-02", today.plusMonths(6), "Exception", "", today)
        );

        // BA valid > 1 year rejected
        assertThrows(ApiException.class, () ->
            UarService.validateItemForTransition("Dina", "Admin", "USER_REVIEW", exceptionLov, null, "BA-02", today.plusYears(1).plusDays(1), "Exception", "NDE-01", today)
        );

        // Valid Request Exception passes
        assertDoesNotThrow(() ->
            UarService.validateItemForTransition("Dina", "Admin", "USER_REVIEW", exceptionLov, null, "BA-02", today.plusYears(1), "Exception", "NDE-01", today)
        );

        // USER_REVIEW + OK_ACCORDING_TO_ASSIGNMENT requires BA <= 1 year
        assertThrows(ApiException.class, () ->
            UarService.validateItemForTransition("Dina", "Admin", "USER_REVIEW", okLov, null, null, null, "Aktif", null, today)
        );

        // USER_ACTIVE + OK_ACCORDING_TO_ASSIGNMENT does NOT require BA
        assertDoesNotThrow(() ->
            UarService.validateItemForTransition("Andi", "Admin", "USER_ACTIVE", okLov, null, null, null, "Aktif sesuai jabatan", null, today)
        );
    }

    @Test
    void aggregatesCampaignStatusByPriority() {
        assertEquals("Draft", UarService.aggregateCampaignStatus(List.of()));
        assertEquals("Returned", UarService.aggregateCampaignStatus(List.of("Approved", "Pending", "Returned")));
        assertEquals("Pending", UarService.aggregateCampaignStatus(List.of("Approved", "Pending", "Draft")));
        assertEquals("Draft", UarService.aggregateCampaignStatus(List.of("Approved", "Draft")));
        assertEquals("Approved", UarService.aggregateCampaignStatus(List.of("Approved", "Approved")));
    }
}
