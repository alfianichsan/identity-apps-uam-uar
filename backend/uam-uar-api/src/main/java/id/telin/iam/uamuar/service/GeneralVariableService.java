package id.telin.iam.uamuar.service;

import id.telin.iam.uamuar.dto.GeneralVariableDto;
import id.telin.iam.uamuar.dto.GeneralVariableListResponse;
import id.telin.iam.uamuar.dto.GeneralVariableRequest;
import id.telin.iam.uamuar.exception.ApiException;
import id.telin.iam.uamuar.repository.GeneralVariableRepository;
import id.telin.iam.uamuar.security.ActorContext;

import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public class GeneralVariableService {

    private final GeneralVariableRepository repository;

    public GeneralVariableService() {
        this(new GeneralVariableRepository());
    }

    public GeneralVariableService(GeneralVariableRepository repository) {
        this.repository = repository;
    }

    public GeneralVariableListResponse list(String entityGroup, boolean activeOnly) {
        String normalizedGroup = requireNonBlank(entityGroup, "Parameter query 'entityGroup' wajib diisi.", "entityGroup");
        List<GeneralVariableDto> items = repository.findByEntityGroup(normalizedGroup, activeOnly);
        return new GeneralVariableListResponse(normalizedGroup, items.size(), items);
    }

    public GeneralVariableDto create(GeneralVariableRequest req, ActorContext actor) {
        if (req == null) {
            throw ApiException.badRequest("Payload request wajib diisi.", null);
        }
        String group = requireNonBlank(req.getEntityGroup(), "entityGroup wajib diisi.", "entityGroup");
        String code = requireNonBlank(req.getVariableCode(), "variableCode wajib diisi.", "variableCode");
        String label = requireNonBlank(req.getVariableLabel(), "variableLabel wajib diisi.", "variableLabel");
        int sortOrder = req.getSortOrder() != null ? req.getSortOrder() : 0;
        boolean active = req.getIsActive() == null || req.getIsActive();
        Map<String, Object> extra = req.getExtraConfig() != null ? req.getExtraConfig() : Collections.emptyMap();

        return repository.insert(group, code, label, req.getDescription(), sortOrder, active, extra, actor.userId());
    }

    public GeneralVariableDto update(String idRaw, GeneralVariableRequest req, ActorContext actor) {
        UUID id = parseUuid(idRaw, "id");
        if (req == null) {
            throw ApiException.badRequest("Payload request wajib diisi.", null);
        }
        String label = requireNonBlank(req.getVariableLabel(), "variableLabel wajib diisi.", "variableLabel");
        int sortOrder = req.getSortOrder() != null ? req.getSortOrder() : 0;
        boolean active = req.getIsActive() == null || req.getIsActive();
        Map<String, Object> extra = req.getExtraConfig() != null ? req.getExtraConfig() : Collections.emptyMap();

        return repository.update(id, label, req.getDescription(), sortOrder, active, extra, actor.userId())
            .orElseThrow(() -> ApiException.notFound("Variable dengan id '" + idRaw + "' tidak ditemukan."));
    }

    private static String requireNonBlank(String value, String message, String field) {
        if (value == null || value.isBlank()) {
            throw ApiException.badRequest(message, field);
        }
        return value.trim();
    }

    private static UUID parseUuid(String raw, String field) {
        try {
            return UUID.fromString(requireNonBlank(raw, "ID variabel wajib diisi.", field));
        } catch (IllegalArgumentException ex) {
            throw ApiException.badRequest("Format UUID tidak valid untuk '" + field + "'.", field);
        }
    }
}
