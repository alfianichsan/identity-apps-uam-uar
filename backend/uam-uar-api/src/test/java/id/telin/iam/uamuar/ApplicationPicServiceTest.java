package id.telin.iam.uamuar;

import id.telin.iam.uamuar.dto.ApplicationPicDto;
import id.telin.iam.uamuar.dto.ApplicationPicDto.ApprovalStepDto;
import id.telin.iam.uamuar.dto.ApplicationPicDto.PermissionsDto;
import id.telin.iam.uamuar.dto.ApplicationPicRequest;
import id.telin.iam.uamuar.dto.ApplicationPicRequest.StepInput;
import id.telin.iam.uamuar.exception.ApiException;
import id.telin.iam.uamuar.repository.ApplicationPicRepository;
import id.telin.iam.uamuar.security.ActorContext;
import id.telin.iam.uamuar.service.ApplicationPicService;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ApplicationPicServiceTest {

    private static final ActorContext ADMIN = new ActorContext("u-admin", "admin", "carbon.super");

    @Test
    void returnsDefaultEmptyConfigWhenNotYetConfigured() {
        ApplicationPicService service = new ApplicationPicService(new StubRepo());
        ApplicationPicDto dto = service.getPic("app-1", ADMIN);
        assertEquals(0, dto.version());
        assertEquals("QUARTERLY", dto.uamPeriodType());
        assertEquals("MONTHLY", dto.uarPeriodType());
        assertTrue(dto.aoSteps().isEmpty());
        assertTrue(dto.bpoSteps().isEmpty());
    }

    @Test
    void rejectsDrafterUamAsAoWith422() {
        ApplicationPicService service = new ApplicationPicService(new StubRepo());
        ApplicationPicRequest req = new ApplicationPicRequest();
        req.setVersion(0);
        req.setDrafterUAM("u-1");
        req.setAoSteps(List.of(step(1, "u-1")));

        ApiException ex = assertThrows(ApiException.class, () -> service.savePic("app-1", req, ADMIN));
        assertEquals(422, ex.getStatus());
        assertEquals("SOD_MUTUAL_EXCLUSION_VIOLATION", ex.getErrorCode());
        assertEquals("aoSteps[0].userId", ex.getField());
    }

    @Test
    void rejectsDuplicateBpoStepsWith422() {
        ApplicationPicService service = new ApplicationPicService(new StubRepo());
        ApplicationPicRequest req = new ApplicationPicRequest();
        req.setVersion(0);
        req.setDrafterUAR("u-drafter");
        req.setBpoSteps(List.of(step(1, "u-bpo"), step(2, "u-bpo")));

        ApiException ex = assertThrows(ApiException.class, () -> service.savePic("app-1", req, ADMIN));
        assertEquals(422, ex.getStatus());
        assertEquals("bpoSteps[1].userId", ex.getField());
    }

    @Test
    void rejectsDemoPlaceholderUserIdAndInvalidPeriodType() {
        ApplicationPicService service = new ApplicationPicService(new StubRepo());
        ApplicationPicRequest demoReq = new ApplicationPicRequest();
        demoReq.setDrafterUAM("demo-user-1");
        demoReq.setAoSteps(List.of(step(1, "u-ao-1")));
        assertEquals(400, assertThrows(ApiException.class, () -> service.savePic("app-1", demoReq, ADMIN)).getStatus());

        ApplicationPicRequest badPeriod = new ApplicationPicRequest();
        badPeriod.setUamPeriodType("YEARLY");
        assertEquals(400, assertThrows(ApiException.class, () -> service.savePic("app-1", badPeriod, ADMIN)).getStatus());
    }

    @Test
    void rejectsIncompleteUamOrUarSection() {
        ApplicationPicService service = new ApplicationPicService(new StubRepo());
        ApplicationPicRequest req = new ApplicationPicRequest();
        req.setDrafterUAM("u-drafter");
        req.setAoSteps(List.of());
        assertEquals(400, assertThrows(ApiException.class, () -> service.savePic("app-1", req, ADMIN)).getStatus());
    }

    @Test
    void sortsStepOrderAndSavesValidConfig() {
        StubRepo repo = new StubRepo();
        ApplicationPicService service = new ApplicationPicService(repo);
        ApplicationPicRequest req = new ApplicationPicRequest();
        req.setVersion(0);
        req.setDrafterUAM("u-drafter-uam");
        req.setUamPeriodType("quarterly");
        req.setAoSteps(List.of(step(2, "u-ao-2"), step(1, "u-ao-1")));

        ApplicationPicDto saved = service.savePic("app-1", req, ADMIN);
        assertEquals(1, saved.version());
        assertEquals("QUARTERLY", saved.uamPeriodType());
        assertEquals(List.of("u-ao-1", "u-ao-2"), repo.lastAoUsers);
    }

    private static StepInput step(int order, String userId) {
        StepInput input = new StepInput();
        input.setStepOrder(order);
        input.setUserId(userId);
        return input;
    }

    private static final class StubRepo extends ApplicationPicRepository {
        List<String> lastAoUsers = List.of();

        @Override
        public Optional<ApplicationPicDto> findByApplicationId(String tenantDomain, String applicationId) {
            return Optional.empty();
        }

        @Override
        public ApplicationPicDto saveAtomic(
            String tenantDomain,
            String applicationId,
            Integer expectedVersion,
            String drafterUam,
            String drafterUar,
            String uamPeriodType,
            String uarPeriodType,
            List<String> aoUserIds,
            List<String> bpoUserIds,
            String actorUserId
        ) {
            this.lastAoUsers = aoUserIds;
            return new ApplicationPicDto(
                applicationId,
                tenantDomain,
                1,
                new PermissionsDto(true, true),
                drafterUam,
                drafterUar,
                uamPeriodType,
                uarPeriodType,
                List.of(new ApprovalStepDto("s1", 1, aoUserIds.get(0))),
                List.of()
            );
        }
    }
}
