package id.telin.iam.uamuar.service;

import id.telin.iam.uamuar.dto.UamDtos.CreateUamRequestBody;
import id.telin.iam.uamuar.dto.UamDtos.MatrixUpdateInput;
import id.telin.iam.uamuar.dto.UamDtos.PatchUamMatrixBody;
import id.telin.iam.uamuar.dto.UamDtos.PositionsResponse;
import id.telin.iam.uamuar.dto.UamDtos.UamActionBody;
import id.telin.iam.uamuar.dto.UamDtos.UamActionResponse;
import id.telin.iam.uamuar.dto.UamDtos.UamMatrixResponse;
import id.telin.iam.uamuar.dto.UamDtos.UamRequestDetailDto;
import id.telin.iam.uamuar.dto.UamDtos.UamRequestItemDto;
import id.telin.iam.uamuar.dto.UamDtos.UamRequestListResponse;
import id.telin.iam.uamuar.dto.UamDtos.UamRequestSummaryDto;
import id.telin.iam.uamuar.exception.ApiException;
import id.telin.iam.uamuar.repository.UamRepository;
import id.telin.iam.uamuar.repository.UamRepository.LoadedUamRequest;
import id.telin.iam.uamuar.security.ActorContext;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

public class UamService {

    private static final Set<String> VALID_REQUEST_TYPES = Set.of("MATRIX_REVIEW", "ACCESS_CHANGE");
    private final UamRepository repository;

    public UamService() {
        this(new UamRepository());
    }

    public UamService(UamRepository repository) {
        this.repository = repository;
    }

    public PositionsResponse listPositions(String search, Integer limit) {
        return repository.findDistinctPositions(search, limit);
    }

    public UamMatrixResponse getMatrix(String applicationId, String search, ActorContext actor) {
        String appId = requireNonBlank(applicationId, "Parameter 'applicationId' wajib diisi.", "applicationId");
        return repository.findActiveMatrix(actor.tenantDomain(), appId, search);
    }

    public UamRequestListResponse listRequests(
        String applicationId,
        String status,
        String requestType,
        boolean mineOnly,
        String search,
        int page,
        int limit,
        ActorContext actor
    ) {
        return repository.findRequests(
            actor.tenantDomain(),
            applicationId,
            status,
            requestType,
            mineOnly,
            actor.userId(),
            search,
            Math.max(0, page),
            Math.max(1, Math.min(100, limit))
        );
    }

    public UamRequestDetailDto createRequest(CreateUamRequestBody body, ActorContext actor) {
        if (body == null) {
            throw ApiException.badRequest("Payload request wajib diisi.", null);
        }
        String appId = requireNonBlank(body.getApplicationId(), "applicationId wajib diisi.", "applicationId");
        String name = requireNonBlank(body.getName(), "Nama request UAM wajib diisi.", "name");
        String reviewYear = requireNonBlank(body.getReviewYear(), "reviewYear wajib diisi (YYYY).", "reviewYear");
        if (!reviewYear.matches("^[0-9]{4}$")) {
            throw ApiException.badRequest("reviewYear harus berformat 4 digit tahun (YYYY).", "reviewYear");
        }
        String reviewPeriod = requireNonBlank(body.getReviewPeriod(), "reviewPeriod wajib diisi.", "reviewPeriod").toUpperCase();

        List<MatrixUpdateInput> items = body.getItems() != null ? body.getItems() : Collections.emptyList();
        validateMatrixUpdates(items, false);

        String reqType = (body.getRequestType() != null && !body.getRequestType().isBlank())
            ? body.getRequestType().trim().toUpperCase()
            : (items.isEmpty() ? "MATRIX_REVIEW" : "ACCESS_CHANGE");
        if (!VALID_REQUEST_TYPES.contains(reqType)) {
            throw ApiException.badRequest("requestType harus 'MATRIX_REVIEW' atau 'ACCESS_CHANGE'.", "requestType");
        }

        LocalDate slaDate = (body.getSlaDueDate() != null && !body.getSlaDueDate().isBlank())
            ? parseDate(body.getSlaDueDate(), "slaDueDate")
            : computeSlaDueDate(reviewYear, reviewPeriod);

        LoadedUamRequest created = repository.createRequestTx(
            actor.tenantDomain(),
            appId,
            name,
            reqType,
            reviewYear,
            reviewPeriod,
            slaDate,
            Boolean.TRUE.equals(body.getSubmitImmediately()),
            items,
            actor.userId()
        );
        return toDetailDto(created, actor.userId());
    }

    public UamRequestDetailDto getRequestDetail(String requestIdRaw, ActorContext actor) {
        UUID requestId = parseUuid(requestIdRaw, "requestId");
        LoadedUamRequest loaded = repository.findRequestDetail(actor.tenantDomain(), requestId)
            .orElseThrow(() -> ApiException.notFound("Request UAM tidak ditemukan."));
        return toDetailDto(loaded, actor.userId());
    }

    public UamRequestDetailDto patchMatrix(String requestIdRaw, PatchUamMatrixBody body, ActorContext actor) {
        UUID requestId = parseUuid(requestIdRaw, "requestId");
        if (body == null) {
            throw ApiException.badRequest("Payload revisi matriks wajib diisi.", null);
        }
        validateMatrixUpdates(body.getMatrixUpdates(), true);
        LoadedUamRequest updated = repository.reviseMatrixTx(
            actor.tenantDomain(),
            requestId,
            body.getMatrixUpdates(),
            body.getRemarks(),
            actor.userId(),
            UamService::canEditMatrix
        );
        return toDetailDto(updated, actor.userId());
    }

    public UamActionResponse performAction(String requestIdRaw, UamActionBody body, ActorContext actor) {
        UUID requestId = parseUuid(requestIdRaw, "requestId");
        if (body == null) {
            throw ApiException.badRequest("Payload aksi wajib diisi.", null);
        }
        String action = requireNonBlank(body.getAction(), "action wajib diisi.", "action").toUpperCase();
        if (body.getMatrixUpdates() != null && !body.getMatrixUpdates().isEmpty()) {
            validateMatrixUpdates(body.getMatrixUpdates(), true);
        }
        return repository.applyActionTx(
            actor.tenantDomain(),
            requestId,
            action,
            body.getRemarks(),
            body.getMatrixUpdates(),
            actor.userId(),
            UamService::canEditMatrix
        );
    }

    public ExportedCsv exportCsv(String requestIdRaw, ActorContext actor) {
        UamRequestDetailDto detail = getRequestDetail(requestIdRaw, actor);
        StringBuilder sb = new StringBuilder("\uFEFF");
        sb.append(csvRow("Request Code", "Aplikasi", "Periode", "SLA", "Status", "Position", "Role", "Perubahan", "Catatan"));
        for (UamRequestItemDto item : detail.items()) {
            sb.append(csvRow(
                detail.requestCode(),
                detail.applicationId(),
                detail.reviewPeriod() + " " + detail.reviewYear(),
                detail.slaDueDate(),
                detail.status(),
                item.positionShortName(),
                item.roleNameSnapshot() != null ? item.roleNameSnapshot() : item.roleId(),
                item.changeAction(),
                item.reason()
            ));
        }
        return new ExportedCsv(detail.requestCode() + "-uam-handover.csv", sb.toString());
    }

    /**
     * Active-Holder Editing rule (matching frontend uam/model.ts):
     * - Approved requests are always read-only.
     * - Step 0 (Draft or Returned): editable only by Drafter UAM.
     * - Step k >= 1 (Pending or Returned): editable only by AO on step k.
     */
    public static boolean canEditMatrix(
        String status,
        int currentStepOrder,
        String drafterUserId,
        Map<Integer, String> aoSteps,
        String actorUserId
    ) {
        if (actorUserId == null || "Approved".equals(status)) {
            return false;
        }
        if (currentStepOrder == 0) {
            return actorUserId.equals(drafterUserId) && ("Draft".equals(status) || "Returned".equals(status));
        }
        String expectedAo = aoSteps != null ? aoSteps.get(currentStepOrder) : null;
        return actorUserId.equals(expectedAo) && ("Pending".equals(status) || "Returned".equals(status));
    }

    public static List<String> allowedActions(
        String status,
        int currentStepOrder,
        String drafterUserId,
        Map<Integer, String> aoSteps,
        String actorUserId
    ) {
        if (!canEditMatrix(status, currentStepOrder, drafterUserId, aoSteps, actorUserId)) {
            return Collections.emptyList();
        }
        if (currentStepOrder == 0) {
            return List.of("Returned".equals(status) ? "RESUBMIT" : "SUBMIT");
        }
        return List.of("APPROVE", "RETURN");
    }

    /** Computes official SLA reporting deadline: 15th day of month N+1 after the reporting quarter/month ends. */
    public static LocalDate computeSlaDueDate(String reviewYear, String reviewPeriod) {
        int year = Integer.parseInt(reviewYear);
        String norm = reviewPeriod.trim().toUpperCase();
        int endMonth = 12;
        if (norm.matches("^Q[1-4]$")) {
            endMonth = Integer.parseInt(norm.substring(1)) * 3;
        } else if (norm.matches("^\\d{4}-\\d{2}$")) {
            endMonth = Integer.parseInt(norm.substring(5, 7));
        } else if (norm.matches("^\\d{1,2}$")) {
            endMonth = Math.max(1, Math.min(12, Integer.parseInt(norm)));
        }
        int nextMonth = endMonth == 12 ? 1 : endMonth + 1;
        int targetYear = endMonth == 12 ? year + 1 : year;
        return LocalDate.of(targetYear, nextMonth, 15);
    }

    public static String sanitizeCsvCell(String raw) {
        String value = raw != null ? raw : "";
        String safe = value.matches("^[\\s\\uFEFF]*[=+@-].*") || value.startsWith("\t") || value.startsWith("\r") || value.startsWith("\n")
            ? "'" + value : value;
        return "\"" + safe.replace("\"", "\"\"") + "\"";
    }

    private static String csvRow(String... cells) {
        List<String> escaped = new ArrayList<>(cells.length);
        for (String c : cells) {
            escaped.add(sanitizeCsvCell(c));
        }
        return String.join(",", escaped) + "\r\n";
    }

    private UamRequestDetailDto toDetailDto(LoadedUamRequest loaded, String actorUserId) {
        UamRequestSummaryDto s = loaded.summary();
        boolean canEdit = canEditMatrix(s.status(), s.currentStepOrder(), s.drafterUserId(), loaded.aoSteps(), actorUserId);
        List<String> actions = allowedActions(s.status(), s.currentStepOrder(), s.drafterUserId(), loaded.aoSteps(), actorUserId);
        return new UamRequestDetailDto(
            s.id(), s.requestCode(), s.applicationId(), loaded.tenantDomain(),
            s.name(), s.requestType(), s.reviewYear(), s.reviewPeriod(), s.slaDueDate(),
            s.status(), s.currentStepOrder(), s.totalSteps(),
            s.returnedFromStep(), s.returnedToStep(), s.drafterUserId(), s.returnCount(),
            canEdit, actions, loaded.items(), loaded.history(),
            s.createdAt(), s.updatedAt(), s.approvedAt()
        );
    }

    private static void validateMatrixUpdates(List<MatrixUpdateInput> updates, boolean requireNonEmpty) {
        if (updates == null || updates.isEmpty()) {
            if (requireNonEmpty) {
                throw ApiException.badRequest("matrixUpdates wajib berisi minimal 1 perubahan sel.", "matrixUpdates");
            }
            return;
        }
        for (int i = 0; i < updates.size(); i++) {
            MatrixUpdateInput u = updates.get(i);
            if (u == null || u.getPositionShortName() == null || u.getPositionShortName().isBlank()) {
                throw ApiException.badRequest("positionShortName wajib diisi.", "matrixUpdates[" + i + "].positionShortName");
            }
            if (u.getRoleId() == null || u.getRoleId().isBlank()) {
                throw ApiException.badRequest("roleId wajib diisi.", "matrixUpdates[" + i + "].roleId");
            }
            if (u.getGranted() == null) {
                throw ApiException.badRequest("granted (true/false) wajib diisi.", "matrixUpdates[" + i + "].granted");
            }
        }
    }

    private static String requireNonBlank(String value, String message, String field) {
        if (value == null || value.isBlank()) {
            throw ApiException.badRequest(message, field);
        }
        return value.trim();
    }

    private static UUID parseUuid(String raw, String field) {
        try {
            return UUID.fromString(requireNonBlank(raw, field + " wajib diisi.", field));
        } catch (IllegalArgumentException ex) {
            throw ApiException.badRequest("Format UUID tidak valid untuk '" + field + "'.", field);
        }
    }

    private static LocalDate parseDate(String raw, String field) {
        try {
            return LocalDate.parse(raw.trim());
        } catch (Exception ex) {
            throw ApiException.badRequest("Format tanggal harus YYYY-MM-DD untuk '" + field + "'.", field);
        }
    }

    public record ExportedCsv(String fileName, String content) {
    }
}
