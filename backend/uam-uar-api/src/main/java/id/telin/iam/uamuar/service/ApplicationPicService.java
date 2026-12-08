package id.telin.iam.uamuar.service;

import id.telin.iam.uamuar.dto.ApplicationPicDto;
import id.telin.iam.uamuar.dto.ApplicationPicDto.ApplicationPicListResponse;
import id.telin.iam.uamuar.dto.ApplicationPicDto.PermissionsDto;
import id.telin.iam.uamuar.dto.ApplicationPicRequest;
import id.telin.iam.uamuar.dto.ApplicationPicRequest.StepInput;
import id.telin.iam.uamuar.dto.PicHistoryResponse;
import id.telin.iam.uamuar.exception.ApiException;
import id.telin.iam.uamuar.repository.ApplicationPicRepository;
import id.telin.iam.uamuar.security.ActorContext;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public class ApplicationPicService {

    private static final Set<String> VALID_PERIOD_TYPES = Set.of("QUARTERLY", "MONTHLY");
    private final ApplicationPicRepository repository;

    public ApplicationPicService() {
        this(new ApplicationPicRepository());
    }

    public ApplicationPicService(ApplicationPicRepository repository) {
        this.repository = repository;
    }

    public ApplicationPicListResponse listPics(String module, ActorContext actor) {
        List<ApplicationPicDto> all = repository.findAllByTenant(actor.tenantDomain());
        String filter = module != null ? module.trim().toUpperCase() : "";
        List<ApplicationPicDto> filtered = new ArrayList<>();
        for (ApplicationPicDto dto : all) {
            if ("UAM".equals(filter)) {
                if (dto.drafterUAM() != null && !dto.drafterUAM().isBlank() && dto.aoSteps() != null && !dto.aoSteps().isEmpty()) {
                    filtered.add(dto);
                }
            } else if ("UAR".equals(filter)) {
                if (dto.drafterUAR() != null && !dto.drafterUAR().isBlank() && dto.bpoSteps() != null && !dto.bpoSteps().isEmpty()) {
                    filtered.add(dto);
                }
            } else {
                filtered.add(dto);
            }
        }
        return new ApplicationPicListResponse(filtered.size(), filtered);
    }

    public ApplicationPicDto getPic(String applicationId, ActorContext actor) {
        String appId = requireAppId(applicationId);
        return repository.findByApplicationId(actor.tenantDomain(), appId)
            .orElseGet(() -> new ApplicationPicDto(
                appId,
                actor.tenantDomain(),
                0,
                new PermissionsDto(true, true),
                null,
                null,
                "QUARTERLY",
                "MONTHLY",
                Collections.emptyList(),
                Collections.emptyList()
            ));
    }

    public ApplicationPicDto savePic(String applicationId, ApplicationPicRequest request, ActorContext actor) {
        String appId = requireAppId(applicationId);
        if (request == null) {
            throw ApiException.badRequest("Payload request wajib diisi.", null);
        }

        String uamPeriodType = normalizePeriodType(request.getUamPeriodType(), "QUARTERLY", "uamPeriodType");
        String uarPeriodType = normalizePeriodType(request.getUarPeriodType(), "MONTHLY", "uarPeriodType");

        String drafterUam = normalizeNullableUser(request.getDrafterUAM(), "drafterUAM");
        String drafterUar = normalizeNullableUser(request.getDrafterUAR(), "drafterUAR");

        List<String> aoUserIds = normalizeSteps(request.getAoSteps(), "aoSteps");
        List<String> bpoUserIds = normalizeSteps(request.getBpoSteps(), "bpoSteps");

        // Independent UAM & UAR completeness rules (FRS-M1-01)
        if (drafterUam != null && aoUserIds.isEmpty()) {
            throw ApiException.badRequest("Minimal 1 Application Owner (AO) wajib diisi jika Drafter UAM ditentukan.", "aoSteps");
        }
        if (drafterUam == null && !aoUserIds.isEmpty()) {
            throw ApiException.badRequest("Drafter UAM wajib diisi jika urutan Application Owner (AO) ditentukan.", "drafterUAM");
        }
        if (drafterUar != null && bpoUserIds.isEmpty()) {
            throw ApiException.badRequest("Minimal 1 Business Process Owner (BPO) wajib diisi jika Drafter UAR ditentukan.", "bpoSteps");
        }
        if (drafterUar == null && !bpoUserIds.isEmpty()) {
            throw ApiException.badRequest("Drafter UAR wajib diisi jika urutan Business Process Owner (BPO) ditentukan.", "drafterUAR");
        }

        // Segregation of Duties (SoD) Mutual Exclusion (FRS-M1-02 -> 422)
        validateSoD(drafterUam, aoUserIds, "Drafter UAM", "Application Owner (AO)", "aoSteps");
        validateSoD(drafterUar, bpoUserIds, "Drafter UAR", "Business Process Owner (BPO)", "bpoSteps");

        return repository.saveAtomic(
            actor.tenantDomain(),
            appId,
            request.getVersion(),
            drafterUam,
            drafterUar,
            uamPeriodType,
            uarPeriodType,
            aoUserIds,
            bpoUserIds,
            actor.userId()
        );
    }

    public PicHistoryResponse getHistory(String applicationId, int page, int limit, ActorContext actor) {
        String appId = requireAppId(applicationId);
        int safePage = Math.max(0, page);
        int safeLimit = Math.max(1, Math.min(100, limit));
        return repository.findHistory(actor.tenantDomain(), appId, safePage, safeLimit);
    }

    private static void validateSoD(
        String drafterId,
        List<String> stepUserIds,
        String drafterLabel,
        String approverLabel,
        String fieldPrefix
    ) {
        Set<String> seen = new HashSet<>();
        for (int i = 0; i < stepUserIds.size(); i++) {
            String approverId = stepUserIds.get(i);
            String field = fieldPrefix + "[" + i + "].userId";
            if (drafterId != null && drafterId.equals(approverId)) {
                throw ApiException.unprocessable(
                    "SOD_MUTUAL_EXCLUSION_VIOLATION",
                    "User " + approverId + " tidak dapat menjadi " + drafterLabel + " sekaligus "
                        + approverLabel + " (Step " + (i + 1) + ").",
                    field
                );
            }
            if (!seen.add(approverId)) {
                throw ApiException.unprocessable(
                    "SOD_MUTUAL_EXCLUSION_VIOLATION",
                    "User " + approverId + " tidak boleh duplikat pada daftar " + approverLabel + ".",
                    field
                );
            }
        }
    }

    private static List<String> normalizeSteps(List<StepInput> rawSteps, String fieldPrefix) {
        if (rawSteps == null || rawSteps.isEmpty()) {
            return Collections.emptyList();
        }
        List<StepInput> sorted = new ArrayList<>(rawSteps);
        sorted.sort(Comparator.comparingInt(s -> s.getStepOrder() != null ? s.getStepOrder() : Integer.MAX_VALUE));

        List<String> userIds = new ArrayList<>(sorted.size());
        for (int i = 0; i < sorted.size(); i++) {
            StepInput step = sorted.get(i);
            String field = fieldPrefix + "[" + i + "].userId";
            if (step == null || step.getUserId() == null || step.getUserId().isBlank()) {
                throw ApiException.badRequest("User ID approver pada step " + (i + 1) + " wajib diisi.", field);
            }
            String trimmed = step.getUserId().trim();
            if (trimmed.startsWith("demo-")) {
                throw ApiException.badRequest("User ID placeholder ('demo-*') tidak diperbolehkan.", field);
            }
            userIds.add(trimmed);
        }
        return userIds;
    }

    private static String normalizeNullableUser(String raw, String field) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String trimmed = raw.trim();
        if (trimmed.startsWith("demo-")) {
            throw ApiException.badRequest("User ID placeholder ('demo-*') tidak diperbolehkan.", field);
        }
        return trimmed;
    }

    private static String normalizePeriodType(String raw, String defaultValue, String field) {
        if (raw == null || raw.isBlank()) {
            return defaultValue;
        }
        String upper = raw.trim().toUpperCase();
        if (!VALID_PERIOD_TYPES.contains(upper)) {
            throw ApiException.badRequest(field + " harus bernilai 'QUARTERLY' atau 'MONTHLY'.", field);
        }
        return upper;
    }

    private static String requireAppId(String applicationId) {
        if (applicationId == null || applicationId.isBlank()) {
            throw ApiException.badRequest("Parameter path 'applicationId' wajib diisi.", "applicationId");
        }
        return applicationId.trim();
    }
}
