package id.telin.iam.uamuar;

import id.telin.iam.uamuar.dto.GeneralVariableDto;
import id.telin.iam.uamuar.dto.GeneralVariableListResponse;
import id.telin.iam.uamuar.dto.GeneralVariableRequest;
import id.telin.iam.uamuar.exception.ApiException;
import id.telin.iam.uamuar.repository.GeneralVariableRepository;
import id.telin.iam.uamuar.security.ActorContext;
import id.telin.iam.uamuar.service.GeneralVariableService;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class GeneralVariableServiceTest {

    private static final ActorContext ADMIN = new ActorContext("u-admin-1", "admin", "carbon.super");

    @Test
    void listRejectsBlankEntityGroup() {
        GeneralVariableService service = new GeneralVariableService(new StubRepo());
        ApiException ex = assertThrows(ApiException.class, () -> service.list("  ", true));
        assertEquals(400, ex.getStatus());
        assertEquals("entityGroup", ex.getField());
    }

    @Test
    void listReturnsItemsAndCount() {
        GeneralVariableService service = new GeneralVariableService(new StubRepo());
        GeneralVariableListResponse response = service.list("UAR_FOLLOW_UP_ACTION", true);
        assertEquals("UAR_FOLLOW_UP_ACTION", response.entityGroup());
        assertEquals(1, response.total());
        assertEquals("Delete User from Application", response.items().get(0).variableLabel());
    }

    @Test
    void createValidatesRequiredFields() {
        GeneralVariableService service = new GeneralVariableService(new StubRepo());
        GeneralVariableRequest req = new GeneralVariableRequest();
        req.setEntityGroup("UAR_FOLLOW_UP_ACTION");
        req.setVariableCode("");
        req.setVariableLabel("Label");

        ApiException ex = assertThrows(ApiException.class, () -> service.create(req, ADMIN));
        assertEquals(400, ex.getStatus());
        assertEquals("variableCode", ex.getField());
    }

    @Test
    void updateRejectsInvalidUuidAndNotFound() {
        GeneralVariableService service = new GeneralVariableService(new StubRepo());
        GeneralVariableRequest req = new GeneralVariableRequest();
        req.setVariableLabel("Updated");

        ApiException invalid = assertThrows(ApiException.class, () -> service.update("not-a-uuid", req, ADMIN));
        assertEquals(400, invalid.getStatus());

        ApiException notFound = assertThrows(ApiException.class, () -> service.update(UUID.randomUUID().toString(), req, ADMIN));
        assertEquals(404, notFound.getStatus());
    }

    private static final class StubRepo extends GeneralVariableRepository {
        @Override
        public List<GeneralVariableDto> findByEntityGroup(String entityGroup, boolean activeOnly) {
            return List.of(new GeneralVariableDto(
                "var-9",
                entityGroup,
                "DELETE_USER_FROM_APPLICATION",
                "Delete User from Application",
                "Direct app removal",
                9,
                true,
                Map.of("directAppUserRemoval", true, "fullDeactivate", true)
            ));
        }

        @Override
        public Optional<GeneralVariableDto> update(
            UUID id,
            String variableLabel,
            String description,
            int sortOrder,
            boolean isActive,
            Map<String, Object> extraConfig,
            String actorUserId
        ) {
            return Optional.empty();
        }
    }
}
