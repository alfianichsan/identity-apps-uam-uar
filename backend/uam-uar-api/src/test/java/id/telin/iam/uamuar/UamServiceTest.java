package id.telin.iam.uamuar;

import id.telin.iam.uamuar.dto.UamDtos.CreateUamRequestBody;
import id.telin.iam.uamuar.dto.UamDtos.MatrixUpdateInput;
import id.telin.iam.uamuar.dto.UamDtos.PatchUamMatrixBody;
import id.telin.iam.uamuar.exception.ApiException;
import id.telin.iam.uamuar.repository.UamRepository;
import id.telin.iam.uamuar.security.ActorContext;
import id.telin.iam.uamuar.service.UamService;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class UamServiceTest {

    private static final ActorContext DRAFTER = new ActorContext("u-drafter", "drafter", "carbon.super");
    private static final Map<Integer, String> AO_STEPS = Map.of(1, "u-ao-1", 2, "u-ao-2");

    @Test
    void computesSlaDueDateOn15thOfNextMonth() {
        assertEquals(LocalDate.of(2026, 4, 15), UamService.computeSlaDueDate("2026", "Q1"));
        assertEquals(LocalDate.of(2027, 1, 15), UamService.computeSlaDueDate("2026", "Q4"));
        assertEquals(LocalDate.of(2026, 12, 15), UamService.computeSlaDueDate("2026", "11"));
        assertEquals(LocalDate.of(2027, 1, 15), UamService.computeSlaDueDate("2026", "2026-12"));
    }

    @Test
    void enforcesActiveHolderEditingRules() {
        assertTrue(UamService.canEditMatrix("Draft", 0, "u-drafter", AO_STEPS, "u-drafter"));
        assertFalse(UamService.canEditMatrix("Draft", 0, "u-drafter", AO_STEPS, "u-ao-1"));

        assertTrue(UamService.canEditMatrix("Pending", 1, "u-drafter", AO_STEPS, "u-ao-1"));
        assertFalse(UamService.canEditMatrix("Pending", 1, "u-drafter", AO_STEPS, "u-drafter"));
        assertFalse(UamService.canEditMatrix("Pending", 1, "u-drafter", AO_STEPS, "u-ao-2"));

        assertTrue(UamService.canEditMatrix("Returned", 1, "u-drafter", AO_STEPS, "u-ao-1"));
        assertFalse(UamService.canEditMatrix("Approved", 2, "u-drafter", AO_STEPS, "u-ao-2"));
    }

    @Test
    void returnsAllowedActionsPerStep() {
        assertEquals(List.of("SUBMIT"), UamService.allowedActions("Draft", 0, "u-drafter", AO_STEPS, "u-drafter"));
        assertEquals(List.of("RESUBMIT"), UamService.allowedActions("Returned", 0, "u-drafter", AO_STEPS, "u-drafter"));
        assertEquals(List.of("APPROVE", "RETURN"), UamService.allowedActions("Pending", 1, "u-drafter", AO_STEPS, "u-ao-1"));
        assertTrue(UamService.allowedActions("Pending", 1, "u-drafter", AO_STEPS, "u-ao-2").isEmpty());
    }

    @Test
    void sanitizesCsvInjectionPrefixes() {
        assertEquals("\"'=SUM(A1:A2)\"", UamService.sanitizeCsvCell("=SUM(A1:A2)"));
        assertEquals("\"'+1+1\"", UamService.sanitizeCsvCell("+1+1"));
        assertEquals("\"ADMIN CASH MANAGEMENT\"", UamService.sanitizeCsvCell("ADMIN CASH MANAGEMENT"));
    }

    @Test
    void validatesCreateAndPatchPayloads() {
        UamService service = new UamService(new UamRepository());
        CreateUamRequestBody badYear = new CreateUamRequestBody();
        badYear.setApplicationId("app-1");
        badYear.setName("Review");
        badYear.setReviewYear("26");
        badYear.setReviewPeriod("Q4");
        assertEquals(400, assertThrows(ApiException.class, () -> service.createRequest(badYear, DRAFTER)).getStatus());

        PatchUamMatrixBody emptyPatch = new PatchUamMatrixBody();
        emptyPatch.setMatrixUpdates(List.of());
        assertEquals(400, assertThrows(ApiException.class, () -> service.patchMatrix(UUID.randomUUID().toString(), emptyPatch, DRAFTER)).getStatus());

        MatrixUpdateInput missingGranted = new MatrixUpdateInput();
        missingGranted.setPositionShortName("ADMIN CASH MANAGEMENT");
        missingGranted.setRoleId("r1");
        PatchUamMatrixBody badPatch = new PatchUamMatrixBody();
        badPatch.setMatrixUpdates(List.of(missingGranted));
        assertEquals(400, assertThrows(ApiException.class, () -> service.patchMatrix(UUID.randomUUID().toString(), badPatch, DRAFTER)).getStatus());
    }
}
