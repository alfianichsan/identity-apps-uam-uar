package id.telin.iam.uamuar.service;

import id.telin.iam.uamuar.dto.UarDtos.AppUserListResponse;
import id.telin.iam.uamuar.dto.UarDtos.CreateUarCampaignBody;
import id.telin.iam.uamuar.dto.UarDtos.PatchUarItemsBody;
import id.telin.iam.uamuar.dto.UarDtos.UarActionBody;
import id.telin.iam.uamuar.dto.UarDtos.UarActionResponse;
import id.telin.iam.uamuar.dto.UarDtos.UarCampaignItemsResponse;
import id.telin.iam.uamuar.dto.UarDtos.UarCampaignListResponse;
import id.telin.iam.uamuar.dto.UarDtos.UarCreateCampaignResponse;
import id.telin.iam.uamuar.dto.UarDtos.UarItemUpdateInput;
import id.telin.iam.uamuar.dto.UarDtos.UarPatchItemsResponse;
import id.telin.iam.uamuar.dto.UarDtos.UarReviewItemDto;
import id.telin.iam.uamuar.exception.ApiException;
import id.telin.iam.uamuar.repository.UarRepository;
import id.telin.iam.uamuar.repository.UarRepository.FollowUpLoV;
import id.telin.iam.uamuar.repository.UarRepository.LoadedCampaignItems;
import id.telin.iam.uamuar.security.ActorContext;
import id.telin.iam.uamuar.service.UamService.ExportedCsv;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public class UarService {

    private final UarRepository repository;

    public UarService() {
        this(new UarRepository());
    }

    public UarService(UarRepository repository) {
        this.repository = repository;
    }

    public AppUserListResponse listAppUsers(
        String applicationId,
        String clientId,
        String status,
        String search,
        int page,
        int limit,
        ActorContext actor
    ) {
        String appId = requireNonBlank(applicationId, "Parameter 'applicationId' wajib diisi.", "applicationId");
        return repository.findAppUsers(
            actor.tenantDomain(),
            appId,
            clientId,
            status,
            search,
            Math.max(0, page),
            Math.max(1, Math.min(100, limit))
        );
    }

    public UarCampaignListResponse listCampaigns(
        String applicationId,
        String year,
        String period,
        String status,
        String search,
        int page,
        int limit,
        ActorContext actor
    ) {
        return repository.findCampaigns(
            actor.tenantDomain(),
            applicationId,
            year,
            period,
            status,
            search,
            Math.max(0, page),
            Math.max(1, Math.min(100, limit))
        );
    }

    public UarCreateCampaignResponse createCampaign(CreateUarCampaignBody body, ActorContext actor) {
        if (body == null) {
            throw ApiException.badRequest("Payload campaign UAR wajib diisi.", null);
        }
        String appId = requireNonBlank(body.getApplicationId(), "applicationId wajib diisi.", "applicationId");
        String name = requireNonBlank(body.getName(), "Nama campaign UAR wajib diisi.", "name");
        String reviewYear = requireNonBlank(body.getReviewYear(), "reviewYear wajib diisi (YYYY).", "reviewYear");
        if (!reviewYear.matches("^[0-9]{4}$")) {
            throw ApiException.badRequest("reviewYear harus berformat 4 digit tahun (YYYY).", "reviewYear");
        }
        String reviewPeriod = requireNonBlank(body.getReviewPeriod(), "reviewPeriod wajib diisi.", "reviewPeriod").toUpperCase();
        LocalDate slaDate = UamService.computeSlaDueDate(reviewYear, reviewPeriod);
        LocalDate dueDate = (body.getDueDate() != null && !body.getDueDate().isBlank())
            ? parseDate(body.getDueDate(), "dueDate")
            : slaDate;

        return repository.createCampaignTx(
            actor.tenantDomain(),
            appId,
            body.getClientId(),
            name,
            reviewYear,
            reviewPeriod,
            dueDate,
            slaDate,
            body.getNdeNumber(),
            body.getItems(),
            actor.userId()
        );
    }

    public UarCampaignItemsResponse getCampaignItems(
        String campaignIdRaw,
        String search,
        String status,
        int page,
        int limit,
        ActorContext actor
    ) {
        UUID campaignId = parseUuid(campaignIdRaw, "campaignId");
        LoadedCampaignItems loaded = repository.findCampaignItems(
            actor.tenantDomain(),
            campaignId,
            search,
            status,
            Math.max(0, page),
            Math.max(1, Math.min(200, limit))
        );
        return toCampaignItemsResponse(loaded, actor.userId());
    }

    public ExportedCsv exportCampaignCsv(
        String campaignIdRaw,
        String search,
        String status,
        ActorContext actor
    ) {
        UUID campaignId = parseUuid(campaignIdRaw, "campaignId");
        LoadedCampaignItems loaded = repository.findCampaignItems(
            actor.tenantDomain(),
            campaignId,
            search,
            status,
            0,
            5000
        );
        UarCampaignItemsResponse resp = toCampaignItemsResponse(loaded, actor.userId());
        StringBuilder sb = new StringBuilder("\uFEFF");
        sb.append(csvRow(
            "Campaign Code", "Aplikasi", "Periode", "SLA", "NDE",
            "NIK", "Nama Pengguna", "Email", "Unit", "Position", "Role",
            "Status Akses App", "Kategori User", "Tindak Lanjut UAR",
            "Role Tujuan", "Ref Dokumen Pendukung", "Berlaku s.d.",
            "Justifikasi", "Status Item", "Step BPO"
        ));
        for (UarReviewItemDto item : resp.items()) {
            sb.append(csvRow(
                resp.campaign().campaignCode(),
                resp.campaign().applicationId(),
                resp.campaign().reviewPeriod() + " " + resp.campaign().reviewYear(),
                resp.campaign().slaDueDate(),
                resp.campaign().ndeNumber(),
                item.nik(),
                item.user(),
                item.email(),
                item.unit(),
                item.position(),
                item.role(),
                item.appAccessStatus(),
                item.userCategory(),
                item.recommendation(),
                item.targetRoleName(),
                item.supportingDocRef(),
                item.supportingDocValidUntil(),
                item.justification(),
                item.status(),
                item.currentBpoStep() == 0 ? "Drafter" : "BPO " + item.currentBpoStep()
            ));
        }
        return new ExportedCsv(resp.campaign().campaignCode() + "-uar-handover.csv", sb.toString());
    }

    public UarPatchItemsResponse patchItems(String campaignIdRaw, PatchUarItemsBody body, ActorContext actor) {
        UUID campaignId = parseUuid(campaignIdRaw, "campaignId");
        if (body == null) {
            throw ApiException.badRequest("Payload revisi item UAR wajib diisi.", null);
        }
        boolean hasMeta = (body.getName() != null && !body.getName().isBlank()) || body.getNdeNumber() != null;
        boolean hasUpdates = body.getUpdates() != null && !body.getUpdates().isEmpty();
        if (!hasMeta && !hasUpdates) {
            throw ApiException.badRequest("Minimal satu perubahan metadata atau 'updates' wajib diisi.", "updates");
        }
        if (hasUpdates) {
            validateUpdateInputs(body.getUpdates());
        }
        return repository.patchItemsTx(
            actor.tenantDomain(),
            campaignId,
            body.getName(),
            body.getNdeNumber(),
            body.getRemarks(),
            body.getUpdates(),
            actor.userId(),
            UarService::canEditItem
        );
    }

    public UarActionResponse performAction(String campaignIdRaw, UarActionBody body, ActorContext actor) {
        UUID campaignId = parseUuid(campaignIdRaw, "campaignId");
        if (body == null) {
            throw ApiException.badRequest("Payload aksi UAR wajib diisi.", null);
        }
        String action = requireNonBlank(body.getAction(), "action wajib diisi.", "action").toUpperCase();
        if (body.getItemIds() == null || body.getItemIds().isEmpty()) {
            throw ApiException.badRequest("Minimal satu itemIds wajib dipilih.", "itemIds");
        }
        List<UUID> itemIds = new ArrayList<>(body.getItemIds().size());
        for (String raw : body.getItemIds()) {
            itemIds.add(parseUuid(raw, "itemIds"));
        }
        if (body.getItemUpdates() != null && !body.getItemUpdates().isEmpty()) {
            validateUpdateInputs(body.getItemUpdates());
        }
        return repository.applyActionTx(
            actor.tenantDomain(),
            campaignId,
            action,
            body.getClientId(),
            itemIds,
            body.getRemarks(),
            body.getItemUpdates(),
            actor.userId(),
            UarService::canEditItem,
            UarService::validateItemForTransition
        );
    }

    /**
     * Active-Holder Editing rule for UAR (matching frontend uar/model.ts):
     * - Approved items are always read-only.
     * - Step 0 (Draft or Returned): editable only by Drafter UAR.
     * - Step k >= 1 (Pending or Returned): editable only by BPO on step k.
     */
    public static boolean canEditItem(
        String status,
        int currentBpoStep,
        String drafterUserId,
        Map<Integer, String> bpoSteps,
        String actorUserId
    ) {
        if (actorUserId == null || "Approved".equals(status)) {
            return false;
        }
        if (currentBpoStep == 0) {
            return actorUserId.equals(drafterUserId) && ("Draft".equals(status) || "Returned".equals(status));
        }
        String expectedBpo = bpoSteps != null ? bpoSteps.get(currentBpoStep) : null;
        return actorUserId.equals(expectedBpo) && ("Pending".equals(status) || "Returned".equals(status));
    }

    public static List<String> allowedItemActions(
        String status,
        int currentBpoStep,
        String drafterUserId,
        Map<Integer, String> bpoSteps,
        String actorUserId
    ) {
        if (!canEditItem(status, currentBpoStep, drafterUserId, bpoSteps, actorUserId)) {
            return Collections.emptyList();
        }
        if (currentBpoStep == 0) {
            return List.of("Returned".equals(status) ? "RESUBMIT" : "SUBMIT");
        }
        return List.of("APPROVE", "RETURN");
    }

    /**
     * Validates a UAR review item against dynamic m_general_variable.extra_config rules
     * on both SUBMIT (Drafter UAR) and APPROVE (BPO k).
     */
    public static void validateItemForTransition(
        String userName,
        String roleName,
        String userCategory,
        FollowUpLoV lov,
        String targetRoleName,
        String supportingDocRef,
        LocalDate supportingDocValidUntil,
        String justification,
        String campaignNdeNumber,
        LocalDate today
    ) {
        String label = (userName != null ? userName : "User") + " (" + (roleName != null ? roleName : "Role") + ")";
        if (justification == null || justification.isBlank()) {
            throw ApiException.badRequest("Justifikasi wajib diisi untuk item " + label + ".", "justification");
        }
        if (lov == null) {
            throw ApiException.badRequest("Kode tindak lanjut UAR tidak ditemukan di m_general_variable untuk " + label + ".", "followUpActionCode");
        }
        Map<String, Object> cfg = lov.extraConfig() != null ? lov.extraConfig() : Collections.emptyMap();

        boolean requiresTargetRole = boolFlag(cfg, "requiresTargetRole");
        boolean requiresNde = boolFlag(cfg, "requiresNde");
        boolean requiresBa = boolFlag(cfg, "requiresBa");
        boolean requiresBaForUserReview = boolFlag(cfg, "requiresBaForUserReview");
        boolean maxBaOneYear = boolFlag(cfg, "maxBaOneYear");

        if (requiresTargetRole && (targetRoleName == null || targetRoleName.isBlank())) {
            throw ApiException.badRequest(
                "Role tujuan wajib diisi untuk tindak lanjut '" + lov.variableLabel() + "' pada " + label + ".",
                "targetRoleName"
            );
        }
        if (requiresNde && (campaignNdeNumber == null || campaignNdeNumber.isBlank())) {
            throw ApiException.badRequest(
                "Nomor NDE campaign wajib diisi untuk tindak lanjut '" + lov.variableLabel() + "' pada " + label + ".",
                "ndeNumber"
            );
        }
        boolean needsBa = requiresBa || (requiresBaForUserReview && "USER_REVIEW".equals(userCategory));
        if (needsBa) {
            if (supportingDocRef == null || supportingDocRef.isBlank()) {
                throw ApiException.badRequest(
                    "Referensi Berita Acara (BA) wajib diisi untuk '" + lov.variableLabel() + "' pada " + label + ".",
                    "supportingDocRef"
                );
            }
            if (maxBaOneYear) {
                if (supportingDocValidUntil == null) {
                    throw ApiException.badRequest(
                        "Tanggal masa berlaku BA (maks. 1 tahun) wajib diisi untuk '" + lov.variableLabel() + "' pada " + label + ".",
                        "supportingDocValidUntil"
                    );
                }
                if (supportingDocValidUntil.isAfter(today.plusYears(1))) {
                    throw ApiException.badRequest(
                        "Masa berlaku BA tidak boleh melebihi 1 tahun dari tanggal hari ini untuk " + label + ".",
                        "supportingDocValidUntil"
                    );
                }
            }
        }
    }

    /** Priority aggregation matching frontend uar/model.ts#requestStatus: Returned > Pending > Draft > Approved. */
    public static String aggregateCampaignStatus(Collection<String> itemStatuses) {
        if (itemStatuses == null || itemStatuses.isEmpty()) {
            return "Draft";
        }
        if (itemStatuses.contains("Returned")) {
            return "Returned";
        }
        if (itemStatuses.contains("Pending")) {
            return "Pending";
        }
        if (itemStatuses.contains("Draft")) {
            return "Draft";
        }
        return "Approved";
    }

    private UarCampaignItemsResponse toCampaignItemsResponse(LoadedCampaignItems loaded, String actorUserId) {
        List<UarReviewItemDto> enriched = new ArrayList<>(loaded.items().size());
        boolean anyEditable = false;
        for (UarReviewItemDto item : loaded.items()) {
            boolean editable = canEditItem(
                item.status(),
                item.currentBpoStep(),
                loaded.campaign().drafterUserId(),
                loaded.bpoSteps(),
                actorUserId
            );
            if (editable) {
                anyEditable = true;
            }
            List<String> actions = allowedItemActions(
                item.status(),
                item.currentBpoStep(),
                loaded.campaign().drafterUserId(),
                loaded.bpoSteps(),
                actorUserId
            );
            enriched.add(new UarReviewItemDto(
                item.id(), item.targetUserId(), item.nik(), item.user(), item.email(), item.unit(),
                item.positionCode(), item.position(), item.previousPosition(), item.roleId(), item.role(),
                item.appAccessStatus(), item.userCategory(), item.followUpActionCode(), item.actionType(),
                item.effectiveDate(), item.targetRoleName(), item.supportingDocRef(), item.supportingDocValidUntil(),
                item.accountCreatedDate(), item.lastLoginAt(), item.criteria(), item.exceptionName(),
                item.recommendation(), item.justification(), item.reviewerComment(), item.status(),
                item.currentBpoStep(), item.returnedFromStep(), item.returnedToStep(), editable, actions
            ));
        }
        return new UarCampaignItemsResponse(
            loaded.campaign(),
            anyEditable,
            loaded.bpoSteps(),
            loaded.total(),
            loaded.page(),
            loaded.limit(),
            enriched,
            loaded.history()
        );
    }

    private static void validateUpdateInputs(List<UarItemUpdateInput> updates) {
        for (int i = 0; i < updates.size(); i++) {
            UarItemUpdateInput u = updates.get(i);
            if (u == null || u.getItemId() == null || u.getItemId().isBlank()) {
                throw ApiException.badRequest("updates[" + i + "].itemId wajib diisi.", "updates[" + i + "].itemId");
            }
            parseUuid(u.getItemId(), "updates[" + i + "].itemId");
            if (u.getSupportingDocValidUntil() != null && !u.getSupportingDocValidUntil().isBlank()) {
                parseDate(u.getSupportingDocValidUntil(), "updates[" + i + "].supportingDocValidUntil");
            }
            if (u.getEffectiveDate() != null && !u.getEffectiveDate().isBlank()) {
                parseDate(u.getEffectiveDate(), "updates[" + i + "].effectiveDate");
            }
        }
    }

    private static boolean boolFlag(Map<String, Object> map, String key) {
        return Boolean.TRUE.equals(map.get(key));
    }

    private static String csvRow(String... cells) {
        List<String> escaped = new ArrayList<>(cells.length);
        for (String c : cells) {
            escaped.add(UamService.sanitizeCsvCell(c));
        }
        return String.join(",", escaped) + "\r\n";
    }

    private static String requireNonBlank(String value, String message, String field) {
        if (value == null || value.isBlank()) {
            throw ApiException.badRequest(message, field);
        }
        return value.trim();
    }

    private static UUID parseUuid(String raw, String field) {
        try {
            return UUID.fromString(requireNonBlank(raw, field + " wajib berformat UUID.", field));
        } catch (IllegalArgumentException ex) {
            throw ApiException.badRequest(field + " tidak valid (harus UUID).", field);
        }
    }

    private static LocalDate parseDate(String raw, String field) {
        try {
            return LocalDate.parse(raw.trim());
        } catch (DateTimeParseException ex) {
            throw ApiException.badRequest(field + " harus berformat YYYY-MM-DD.", field);
        }
    }
}
