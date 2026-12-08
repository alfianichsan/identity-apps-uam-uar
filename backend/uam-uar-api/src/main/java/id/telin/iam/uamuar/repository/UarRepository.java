package id.telin.iam.uamuar.repository;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import id.telin.iam.uamuar.config.DataSourceProvider;
import id.telin.iam.uamuar.dto.UarDtos.AppUserAccessDto;
import id.telin.iam.uamuar.dto.UarDtos.AppUserListResponse;
import id.telin.iam.uamuar.dto.UarDtos.PopulateItemInput;
import id.telin.iam.uamuar.dto.UarDtos.UarActionResponse;
import id.telin.iam.uamuar.dto.UarDtos.UarApprovalLogDto;
import id.telin.iam.uamuar.dto.UarDtos.UarCampaignListResponse;
import id.telin.iam.uamuar.dto.UarDtos.UarCampaignSummaryDto;
import id.telin.iam.uamuar.dto.UarDtos.UarCreateCampaignResponse;
import id.telin.iam.uamuar.dto.UarDtos.UarItemCountsDto;
import id.telin.iam.uamuar.dto.UarDtos.UarItemUpdateInput;
import id.telin.iam.uamuar.dto.UarDtos.UarPatchItemsResponse;
import id.telin.iam.uamuar.dto.UarDtos.UarReviewItemDto;
import id.telin.iam.uamuar.exception.ApiException;
import id.telin.iam.uamuar.service.UarService;

import java.sql.Connection;
import java.sql.Date;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.sql.Types;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

public class UarRepository {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final TypeReference<Map<String, Object>> MAP_TYPE = new TypeReference<>() { };
    private static final TypeReference<List<String>> LIST_STRING_TYPE = new TypeReference<>() { };
    private static final String DEFAULT_FOLLOW_UP_CODE = "OK_ACCORDING_TO_ASSIGNMENT";
    private static final String DEFAULT_FOLLOW_UP_LABEL = "OK according to assignment";

    public record FollowUpLoV(String variableCode, String variableLabel, Map<String, Object> extraConfig) {
    }

    public record LoadedCampaignItems(
        UarCampaignSummaryDto campaign,
        Map<Integer, String> bpoSteps,
        int total,
        int page,
        int limit,
        List<UarReviewItemDto> items,
        List<UarApprovalLogDto> history
    ) {
    }

    @FunctionalInterface
    public interface ItemEditableEvaluator {
        boolean canEdit(String status, int currentBpoStep, String drafterUserId, Map<Integer, String> bpoSteps, String actorUserId);
    }

    @FunctionalInterface
    public interface ItemTransitionValidator {
        void validate(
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
        );
    }

    public AppUserListResponse findAppUsers(
        String tenantDomain,
        String applicationId,
        String clientId,
        String status,
        String search,
        int page,
        int limit
    ) {
        String effectiveClientId = (clientId != null && !clientId.isBlank()) ? clientId.trim() : applicationId;
        StringBuilder where = new StringBuilder(" WHERE a.client_id = ? ");
        List<Object> params = new ArrayList<>();
        params.add(effectiveClientId);

        if ("ACTIVE".equalsIgnoreCase(status)) {
            where.append("AND a.is_enabled = TRUE ");
        } else if ("INACTIVE".equalsIgnoreCase(status)) {
            where.append("AND a.is_enabled = FALSE ");
        }
        if (search != null && !search.isBlank()) {
            where.append("AND (a.user_id ILIKE ? OR COALESCE(u.um_user_name, '') ILIKE ? "
                + "OR COALESCE(h.employee_name, '') ILIKE ? OR COALESCE(h.email, '') ILIKE ? "
                + "OR COALESCE(h.position_short_name, '') ILIKE ?) ");
            String pattern = "%" + search.trim() + "%";
            for (int i = 0; i < 5; i++) {
                params.add(pattern);
            }
        }

        String fromJoin = "FROM public.iam_user_application_access a "
            + "LEFT JOIN public.um_user u ON u.um_user_id = a.user_id "
            + "LEFT JOIN public.hr_user h ON h.nik = u.um_user_name ";

        try (Connection conn = DataSourceProvider.getConnection()) {
            Map<String, List<String>> rolesByPosition = loadActiveRolesByPosition(conn, tenantDomain, applicationId);

            int total;
            try (PreparedStatement countPs = conn.prepareStatement("SELECT COUNT(*) " + fromJoin + where)) {
                bindParams(countPs, params);
                try (ResultSet rs = countPs.executeQuery()) {
                    total = rs.next() ? rs.getInt(1) : 0;
                }
            }

            String dataSql = "SELECT a.user_id, a.client_id, a.is_enabled, a.remarks, a.updated_at, "
                + "u.um_user_name, h.nik, h.employee_name, h.email, h.unit_short_name, "
                + "h.position_code, h.position_short_name "
                + fromJoin + where
                + "ORDER BY a.updated_at DESC, a.user_id ASC LIMIT ? OFFSET ?";
            List<AppUserAccessDto> items = new ArrayList<>();
            try (PreparedStatement ps = conn.prepareStatement(dataSql)) {
                int idx = bindParams(ps, params);
                ps.setInt(idx++, limit);
                ps.setInt(idx, page * limit);
                try (ResultSet rs = ps.executeQuery()) {
                    while (rs.next()) {
                        String userId = rs.getString("user_id");
                        String username = rs.getString("um_user_name");
                        String empName = rs.getString("employee_name");
                        String posName = rs.getString("position_short_name");
                        boolean enabled = rs.getBoolean("is_enabled");
                        List<String> roles = posName != null
                            ? rolesByPosition.getOrDefault(posName.trim(), Collections.emptyList())
                            : Collections.emptyList();

                        items.add(new AppUserAccessDto(
                            userId,
                            rs.getString("client_id"),
                            rs.getString("nik"),
                            firstNonBlank(empName, username, userId),
                            firstNonBlank(rs.getString("email"), ""),
                            rs.getString("unit_short_name"),
                            rs.getString("position_code"),
                            posName,
                            roles,
                            enabled ? "ACTIVE" : "INACTIVE",
                            enabled,
                            rs.getString("remarks"),
                            toIso(rs.getTimestamp("updated_at"))
                        ));
                    }
                }
            }
            return new AppUserListResponse(applicationId, effectiveClientId, total, page, limit, items);
        } catch (SQLException ex) {
            throw ApiException.internal("Gagal membaca daftar akses user aplikasi: " + ex.getMessage());
        }
    }

    public UarCampaignListResponse findCampaigns(
        String tenantDomain,
        String applicationId,
        String year,
        String period,
        String status,
        String search,
        int page,
        int limit
    ) {
        StringBuilder where = new StringBuilder(" WHERE c.tenant_domain = ? ");
        List<Object> params = new ArrayList<>();
        params.add(tenantDomain);

        if (applicationId != null && !applicationId.isBlank()) {
            where.append("AND c.application_id = ? ");
            params.add(applicationId.trim());
        }
        if (year != null && !year.isBlank()) {
            where.append("AND c.review_year = ? ");
            params.add(year.trim());
        }
        if (period != null && !period.isBlank()) {
            where.append("AND c.review_period = ? ");
            params.add(period.trim().toUpperCase());
        }
        if (status != null && !status.isBlank() && !"All".equalsIgnoreCase(status)) {
            where.append("AND c.status = ? ");
            params.add(status.trim());
        }
        if (search != null && !search.isBlank()) {
            where.append("AND (c.campaign_code ILIKE ? OR c.name ILIKE ? OR COALESCE(c.nde_number, '') ILIKE ?) ");
            String p = "%" + search.trim() + "%";
            params.add(p);
            params.add(p);
            params.add(p);
        }

        try (Connection conn = DataSourceProvider.getConnection()) {
            int total;
            try (PreparedStatement countPs = conn.prepareStatement("SELECT COUNT(*) FROM uar_campaign c" + where)) {
                bindParams(countPs, params);
                try (ResultSet rs = countPs.executeQuery()) {
                    total = rs.next() ? rs.getInt(1) : 0;
                }
            }

            String sql = "SELECT c.id, c.campaign_code, c.application_id, c.name, c.review_year, c.review_period, "
                + "c.due_date, c.sla_due_date, c.nde_number, c.status, c.total_bpo_steps, c.drafter_user_id, "
                + "c.return_count, c.created_at, c.updated_at, c.approved_at, "
                + "COUNT(i.id) AS total_items, "
                + "COUNT(i.id) FILTER (WHERE i.status = 'Draft') AS draft_items, "
                + "COUNT(i.id) FILTER (WHERE i.status = 'Pending') AS pending_items, "
                + "COUNT(i.id) FILTER (WHERE i.status = 'Returned') AS returned_items, "
                + "COUNT(i.id) FILTER (WHERE i.status = 'Approved') AS approved_items "
                + "FROM uar_campaign c "
                + "LEFT JOIN uar_review_item i ON i.uar_campaign_id = c.id "
                + where
                + "GROUP BY c.id "
                + "ORDER BY c.created_at DESC LIMIT ? OFFSET ?";

            List<UarCampaignSummaryDto> items = new ArrayList<>();
            try (PreparedStatement ps = conn.prepareStatement(sql)) {
                int idx = bindParams(ps, params);
                ps.setInt(idx++, limit);
                ps.setInt(idx, page * limit);
                try (ResultSet rs = ps.executeQuery()) {
                    while (rs.next()) {
                        items.add(mapCampaignSummary(rs));
                    }
                }
            }
            return new UarCampaignListResponse(total, page, limit, items);
        } catch (SQLException ex) {
            throw ApiException.internal("Gagal membaca daftar campaign UAR: " + ex.getMessage());
        }
    }

    public UarCreateCampaignResponse createCampaignTx(
        String tenantDomain,
        String applicationId,
        String clientId,
        String name,
        String reviewYear,
        String reviewPeriod,
        LocalDate dueDate,
        LocalDate slaDueDate,
        String ndeNumber,
        List<PopulateItemInput> explicitItems,
        String actorUserId
    ) {
        try (Connection conn = DataSourceProvider.getConnection()) {
            boolean prev = conn.getAutoCommit();
            conn.setAutoCommit(false);
            try {
                UarPicContext pic = loadUarPicContext(conn, tenantDomain, applicationId);
                if (!actorUserId.equals(pic.drafterUarUserId())) {
                    throw ApiException.forbidden("Hanya Drafter UAR aplikasi ini yang dapat membuat campaign UAR.");
                }

                UUID baselineUamId = findLatestApprovedUamRequestId(conn, tenantDomain, applicationId);
                String campaignCode = nextCampaignCode(conn, reviewYear, reviewPeriod);

                String insertCampaign = "INSERT INTO uar_campaign "
                    + "(campaign_code, tenant_domain, application_id, pic_config_id, baseline_uam_request_id, "
                    + "name, review_year, review_period, due_date, sla_due_date, nde_number, status, "
                    + "total_bpo_steps, drafter_user_id, created_by, updated_by) "
                    + "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Draft', ?, ?, ?, ?) RETURNING id";

                UUID campaignId;
                try (PreparedStatement ps = conn.prepareStatement(insertCampaign)) {
                    ps.setString(1, campaignCode);
                    ps.setString(2, tenantDomain);
                    ps.setString(3, applicationId);
                    ps.setObject(4, pic.picConfigId());
                    if (baselineUamId != null) {
                        ps.setObject(5, baselineUamId);
                    } else {
                        ps.setNull(5, Types.OTHER);
                    }
                    ps.setString(6, name);
                    ps.setString(7, reviewYear);
                    ps.setString(8, reviewPeriod);
                    ps.setDate(9, Date.valueOf(dueDate));
                    ps.setDate(10, Date.valueOf(slaDueDate));
                    if (ndeNumber != null && !ndeNumber.isBlank()) {
                        ps.setString(11, ndeNumber.trim());
                    } else {
                        ps.setNull(11, Types.VARCHAR);
                    }
                    ps.setInt(12, pic.bpoSteps().size());
                    ps.setString(13, actorUserId);
                    ps.setString(14, actorUserId);
                    ps.setString(15, actorUserId);
                    try (ResultSet rs = ps.executeQuery()) {
                        if (!rs.next()) {
                            throw ApiException.internal("Gagal menyimpan uar_campaign.");
                        }
                        campaignId = (UUID) rs.getObject("id");
                    }
                }

                List<PopulateItemInput> toPopulate = (explicitItems != null && !explicitItems.isEmpty())
                    ? explicitItems
                    : derivePopulateItemsFromDb(conn, tenantDomain, applicationId, clientId);

                List<String> insertedItemIds = insertReviewItems(conn, campaignId, toPopulate, actorUserId);

                insertUarLog(
                    conn, campaignId, null, 0, null, null,
                    actorUserId, "DRAFTER_UAR", "POPULATE",
                    "Campaign UAR dibuat dengan " + insertedItemIds.size() + " baris User x Role.",
                    insertedItemIds
                );

                conn.commit();
                return new UarCreateCampaignResponse(
                    campaignId.toString(),
                    campaignCode,
                    applicationId,
                    name,
                    reviewYear,
                    reviewPeriod,
                    slaDueDate.toString(),
                    "Draft",
                    insertedItemIds.size(),
                    pic.bpoSteps().size()
                );
            } catch (RuntimeException | SQLException ex) {
                rollbackQuietly(conn);
                if (ex instanceof ApiException apiEx) {
                    throw apiEx;
                }
                throw ApiException.internal("Gagal membuat campaign UAR: " + ex.getMessage());
            } finally {
                restoreAutoCommit(conn, prev);
            }
        } catch (SQLException ex) {
            throw ApiException.internal("Gagal membuka transaksi database: " + ex.getMessage());
        }
    }

    public LoadedCampaignItems findCampaignItems(
        String tenantDomain,
        UUID campaignId,
        String search,
        String status,
        int page,
        int limit
    ) {
        try (Connection conn = DataSourceProvider.getConnection()) {
            CampaignHeader header = loadCampaignHeader(conn, tenantDomain, campaignId);
            Map<Integer, String> bpoSteps = loadBpoSteps(conn, header.picConfigId());

            StringBuilder where = new StringBuilder(" WHERE uar_campaign_id = ? ");
            List<Object> params = new ArrayList<>();
            params.add(campaignId);

            if (status != null && !status.isBlank() && !"All".equalsIgnoreCase(status)) {
                where.append("AND status = ? ");
                params.add(status.trim());
            }
            if (search != null && !search.isBlank()) {
                where.append("AND (user_name_snapshot ILIKE ? OR email_snapshot ILIKE ? "
                    + "OR role_name_snapshot ILIKE ? OR COALESCE(unit_snapshot, '') ILIKE ? "
                    + "OR COALESCE(nik_snapshot, '') ILIKE ? OR COALESCE(position_snapshot, '') ILIKE ?) ");
                String p = "%" + search.trim() + "%";
                for (int i = 0; i < 6; i++) {
                    params.add(p);
                }
            }

            int total;
            try (PreparedStatement countPs = conn.prepareStatement("SELECT COUNT(*) FROM uar_review_item" + where)) {
                bindParams(countPs, params);
                try (ResultSet rs = countPs.executeQuery()) {
                    total = rs.next() ? rs.getInt(1) : 0;
                }
            }

            String itemSql = "SELECT id, target_user_id, nik_snapshot, user_name_snapshot, email_snapshot, "
                + "unit_snapshot, position_code_snapshot, position_snapshot, previous_position_snapshot, "
                + "role_id, role_name_snapshot, app_access_status, user_category, follow_up_action_code, "
                + "action_type, effective_date, target_role_name, supporting_doc_ref, supporting_doc_valid_until, "
                + "account_created_date, last_login_at, criteria, exception_name, recommendation, justification, "
                + "reviewer_comment, status, current_bpo_step, returned_from_step, returned_to_step "
                + "FROM uar_review_item" + where
                + "ORDER BY user_name_snapshot ASC, role_name_snapshot ASC LIMIT ? OFFSET ?";
            List<UarReviewItemDto> items = new ArrayList<>();
            try (PreparedStatement ps = conn.prepareStatement(itemSql)) {
                int idx = bindParams(ps, params);
                ps.setInt(idx++, limit);
                ps.setInt(idx, page * limit);
                try (ResultSet rs = ps.executeQuery()) {
                    while (rs.next()) {
                        items.add(mapReviewItem(rs));
                    }
                }
            }

            List<UarApprovalLogDto> history = loadUarHistory(conn, campaignId);
            return new LoadedCampaignItems(header.summary(), bpoSteps, total, page, limit, items, history);
        } catch (SQLException ex) {
            throw ApiException.internal("Gagal membaca item campaign UAR: " + ex.getMessage());
        }
    }

    public UarPatchItemsResponse patchItemsTx(
        String tenantDomain,
        UUID campaignId,
        String name,
        String ndeNumber,
        String remarks,
        List<UarItemUpdateInput> updates,
        String actorUserId,
        ItemEditableEvaluator evaluator
    ) {
        try (Connection conn = DataSourceProvider.getConnection()) {
            boolean prev = conn.getAutoCommit();
            conn.setAutoCommit(false);
            try {
                LockedCampaign locked = lockCampaign(conn, tenantDomain, campaignId);
                Map<Integer, String> bpoSteps = loadBpoSteps(conn, locked.picConfigId());
                Map<String, FollowUpLoV> lovMap = loadActiveFollowUpLoV(conn);

                String effectiveNde = locked.ndeNumber();
                if ((name != null && !name.isBlank()) || ndeNumber != null) {
                    if (!actorUserId.equals(locked.drafterUserId()) || !allItemsAtStepZero(conn, campaignId)) {
                        throw ApiException.forbidden(
                            "Metadata campaign (nama/NDE) hanya dapat diubah oleh Drafter UAR saat seluruh item berada di step 0."
                        );
                    }
                    String nextName = (name != null && !name.isBlank()) ? name.trim() : locked.name();
                    effectiveNde = ndeNumber != null ? (ndeNumber.isBlank() ? null : ndeNumber.trim()) : locked.ndeNumber();
                    try (PreparedStatement ps = conn.prepareStatement(
                        "UPDATE uar_campaign SET name = ?, nde_number = ?, updated_by = ?, updated_at = NOW() WHERE id = ?"
                    )) {
                        ps.setString(1, nextName);
                        if (effectiveNde != null) {
                            ps.setString(2, effectiveNde);
                        } else {
                            ps.setNull(2, Types.VARCHAR);
                        }
                        ps.setString(3, actorUserId);
                        ps.setObject(4, campaignId);
                        ps.executeUpdate();
                    }
                }

                List<String> affectedIds = new ArrayList<>();
                int revisionStep = 0;
                if (updates != null && !updates.isEmpty()) {
                    revisionStep = applyItemUpdates(
                        conn, campaignId, locked, bpoSteps, lovMap, updates, actorUserId, evaluator, affectedIds
                    );
                    String actorRole = revisionStep == 0 ? "DRAFTER_UAR" : "BPO";
                    String logRemarks = (remarks != null && !remarks.isBlank())
                        ? remarks.trim()
                        : "Revisi evaluasi pada " + affectedIds.size() + " item UAR.";
                    insertUarLog(
                        conn, campaignId, null, revisionStep, null, null,
                        actorUserId, actorRole, "REVISE", logRemarks, affectedIds
                    );
                }

                conn.commit();
                return new UarPatchItemsResponse(affectedIds.size(), effectiveNde, OffsetDateTime.now().toString());
            } catch (RuntimeException | SQLException ex) {
                rollbackQuietly(conn);
                if (ex instanceof ApiException apiEx) {
                    throw apiEx;
                }
                throw ApiException.internal("Gagal menyimpan revisi item UAR: " + ex.getMessage());
            } finally {
                restoreAutoCommit(conn, prev);
            }
        } catch (SQLException ex) {
            throw ApiException.internal("Gagal membuka transaksi database: " + ex.getMessage());
        }
    }

    public UarActionResponse applyActionTx(
        String tenantDomain,
        UUID campaignId,
        String action,
        String clientId,
        List<UUID> itemIds,
        String remarks,
        List<UarItemUpdateInput> itemUpdates,
        String actorUserId,
        ItemEditableEvaluator evaluator,
        ItemTransitionValidator validator
    ) {
        try (Connection conn = DataSourceProvider.getConnection()) {
            boolean prev = conn.getAutoCommit();
            conn.setAutoCommit(false);
            try {
                LockedCampaign locked = lockCampaign(conn, tenantDomain, campaignId);
                Map<Integer, String> bpoSteps = loadBpoSteps(conn, locked.picConfigId());
                Map<String, FollowUpLoV> lovMap = loadActiveFollowUpLoV(conn);

                if (itemUpdates != null && !itemUpdates.isEmpty()) {
                    List<String> revisedIds = new ArrayList<>();
                    int revStep = applyItemUpdates(
                        conn, campaignId, locked, bpoSteps, lovMap, itemUpdates, actorUserId, evaluator, revisedIds
                    );
                    insertUarLog(
                        conn, campaignId, null, revStep, null, null,
                        actorUserId, revStep == 0 ? "DRAFTER_UAR" : "BPO", "REVISE",
                        "Revisi item UAR sebelum " + action + " (" + revisedIds.size() + " item).",
                        revisedIds
                    );
                }

                if ("RETURN".equals(action) && (remarks == null || remarks.isBlank())) {
                    throw ApiException.badRequest("Catatan alasan (remarks) wajib diisi saat Return.", "remarks");
                }
                if (!Set.of("SUBMIT", "RESUBMIT", "APPROVE", "RETURN").contains(action)) {
                    throw ApiException.badRequest("Aksi tidak valid. Gunakan SUBMIT, RESUBMIT, APPROVE, atau RETURN.", "action");
                }

                LocalDate today = LocalDate.now();
                List<String> processedIds = new ArrayList<>(itemIds.size());
                Integer returnedFrom = null;
                Integer returnedTo = null;
                String actorRole = "BPO";
                int actedStep = 0;
                int statusLogsCount = 0;

                for (UUID itemId : itemIds) {
                    LockedItem item = lockItem(conn, campaignId, itemId);
                    if (!evaluator.canEdit(item.status(), item.currentBpoStep(), locked.drafterUserId(), bpoSteps, actorUserId)) {
                        throw ApiException.forbidden(
                            "Anda tidak berhak memproses item '" + item.userName() + " — " + item.roleName()
                                + "' pada status/step saat ini."
                        );
                    }

                    String nextStatus;
                    int nextStep;
                    Integer itemRetFrom = null;
                    Integer itemRetTo = null;

                    if ("SUBMIT".equals(action) || "RESUBMIT".equals(action)) {
                        if (item.currentBpoStep() != 0) {
                            throw ApiException.forbidden("Aksi " + action + " hanya dapat dilakukan pada step 0 oleh Drafter UAR.");
                        }
                        validator.validate(
                            item.userName(), item.roleName(), item.userCategory(),
                            lovMap.get(item.followUpActionCode()),
                            item.targetRoleName(), item.supportingDocRef(), item.supportingDocValidUntil(),
                            item.justification(), locked.ndeNumber(), today
                        );
                        actorRole = "DRAFTER_UAR";
                        actedStep = 0;
                        nextStatus = "Pending";
                        nextStep = 1;
                    } else if ("APPROVE".equals(action)) {
                        if (item.currentBpoStep() < 1) {
                            throw ApiException.forbidden("Aksi APPROVE hanya dapat dilakukan oleh BPO pada step >= 1.");
                        }
                        validator.validate(
                            item.userName(), item.roleName(), item.userCategory(),
                            lovMap.get(item.followUpActionCode()),
                            item.targetRoleName(), item.supportingDocRef(), item.supportingDocValidUntil(),
                            item.justification(), locked.ndeNumber(), today
                        );
                        actorRole = "BPO";
                        actedStep = item.currentBpoStep();
                        boolean isFinal = item.currentBpoStep() >= locked.totalBpoSteps();
                        nextStatus = isFinal ? "Approved" : "Pending";
                        nextStep = isFinal ? locked.totalBpoSteps() : item.currentBpoStep() + 1;

                        if (isFinal && ("DEACTIVATE_APP_USER".equals(item.actionType()) || "ACTIVATE_APP_USER".equals(item.actionType()))) {
                            String targetStatus = "DEACTIVATE_APP_USER".equals(item.actionType()) ? "INACTIVE" : "ACTIVE";
                            if (!targetStatus.equals(item.appAccessStatus())) {
                                String effectiveClient = (clientId != null && !clientId.isBlank())
                                    ? clientId.trim() : locked.applicationId();
                                insertStatusLog(
                                    conn, tenantDomain, locked.applicationId(), effectiveClient,
                                    item.targetUserId(), campaignId, item.appAccessStatus(), targetStatus,
                                    item.effectiveDate() != null ? item.effectiveDate() : today,
                                    item.justification(), actorUserId
                                );
                                statusLogsCount++;
                            }
                        }
                    } else { // RETURN
                        if (item.currentBpoStep() < 1) {
                            throw ApiException.forbidden("Aksi RETURN hanya dapat dilakukan oleh BPO pada step >= 1.");
                        }
                        actorRole = "BPO";
                        actedStep = item.currentBpoStep();
                        nextStatus = "Returned";
                        itemRetFrom = item.currentBpoStep();
                        itemRetTo = item.currentBpoStep() - 1;
                        nextStep = itemRetTo;
                        returnedFrom = itemRetFrom;
                        returnedTo = itemRetTo;
                    }

                    try (PreparedStatement upd = conn.prepareStatement(
                        "UPDATE uar_review_item SET status = ?, current_bpo_step = ?, "
                            + "returned_from_step = ?, returned_to_step = ?, reviewer_comment = COALESCE(?, reviewer_comment), "
                            + "updated_by = ?, updated_at = NOW() WHERE id = ?"
                    )) {
                        upd.setString(1, nextStatus);
                        upd.setInt(2, nextStep);
                        if (itemRetFrom != null) {
                            upd.setInt(3, itemRetFrom);
                            upd.setInt(4, itemRetTo);
                        } else {
                            upd.setNull(3, Types.INTEGER);
                            upd.setNull(4, Types.INTEGER);
                        }
                        if (remarks != null && !remarks.isBlank()) {
                            upd.setString(5, remarks.trim());
                        } else {
                            upd.setNull(5, Types.VARCHAR);
                        }
                        upd.setString(6, actorUserId);
                        upd.setObject(7, itemId);
                        upd.executeUpdate();
                    }
                    processedIds.add(itemId.toString());
                }

                List<String> allStatuses = loadAllItemStatuses(conn, campaignId);
                String nextCampaignStatus = UarService.aggregateCampaignStatus(allStatuses);
                int nextReturnCount = "RETURN".equals(action) ? locked.returnCount() + 1 : locked.returnCount();

                try (PreparedStatement updCamp = conn.prepareStatement(
                    "UPDATE uar_campaign SET status = ?, return_count = ?, "
                        + "approved_at = CASE WHEN ? = 'Approved' THEN COALESCE(approved_at, NOW()) ELSE NULL END, "
                        + "updated_by = ?, updated_at = NOW() WHERE id = ?"
                )) {
                    updCamp.setString(1, nextCampaignStatus);
                    updCamp.setInt(2, nextReturnCount);
                    updCamp.setString(3, nextCampaignStatus);
                    updCamp.setString(4, actorUserId);
                    updCamp.setObject(5, campaignId);
                    updCamp.executeUpdate();
                }

                insertUarLog(
                    conn, campaignId, null, actedStep, returnedFrom, returnedTo,
                    actorUserId, actorRole, action,
                    (remarks != null && !remarks.isBlank()) ? remarks.trim() : null,
                    processedIds
                );

                conn.commit();
                String targetRole = returnedTo != null
                    ? (returnedTo == 0 ? "DRAFTER_UAR" : "BPO")
                    : ("Approved".equals(nextCampaignStatus) ? "NONE" : "BPO");

                return new UarActionResponse(
                    campaignId.toString(),
                    locked.campaignCode(),
                    nextCampaignStatus,
                    processedIds.size(),
                    returnedFrom,
                    returnedTo,
                    targetRole,
                    statusLogsCount
                );
            } catch (RuntimeException | SQLException ex) {
                rollbackQuietly(conn);
                if (ex instanceof ApiException apiEx) {
                    throw apiEx;
                }
                throw ApiException.internal("Gagal memproses aksi campaign UAR: " + ex.getMessage());
            } finally {
                restoreAutoCommit(conn, prev);
            }
        } catch (SQLException ex) {
            throw ApiException.internal("Gagal membuka transaksi database: " + ex.getMessage());
        }
    }

    private int applyItemUpdates(
        Connection conn,
        UUID campaignId,
        LockedCampaign locked,
        Map<Integer, String> bpoSteps,
        Map<String, FollowUpLoV> lovMap,
        List<UarItemUpdateInput> updates,
        String actorUserId,
        ItemEditableEvaluator evaluator,
        List<String> affectedIds
    ) throws SQLException {
        int stepOrder = 0;
        for (UarItemUpdateInput u : updates) {
            UUID itemId = UUID.fromString(u.getItemId().trim());
            LockedItem existing = lockItem(conn, campaignId, itemId);
            if (!evaluator.canEdit(existing.status(), existing.currentBpoStep(), locked.drafterUserId(), bpoSteps, actorUserId)) {
                throw ApiException.forbidden(
                    "Anda tidak memiliki hak edit pada item '" + existing.userName() + " — " + existing.roleName() + "'."
                );
            }
            stepOrder = existing.currentBpoStep();

            String nextCode = (u.getFollowUpActionCode() != null && !u.getFollowUpActionCode().isBlank())
                ? u.getFollowUpActionCode().trim().toUpperCase()
                : existing.followUpActionCode();
            FollowUpLoV lov = lovMap.get(nextCode);
            if (lov == null) {
                throw ApiException.badRequest(
                    "Kode tindak lanjut '" + nextCode + "' tidak terdaftar/aktif pada m_general_variable (UAR_FOLLOW_UP_ACTION).",
                    "followUpActionCode"
                );
            }

            boolean directRemoval = Boolean.TRUE.equals(lov.extraConfig().get("directAppUserRemoval"));
            String nextActionType = (u.getActionType() != null && !u.getActionType().isBlank())
                ? u.getActionType().trim().toUpperCase()
                : (directRemoval ? "DEACTIVATE_APP_USER" : "CERTIFY");
            if (!Set.of("CERTIFY", "DEACTIVATE_APP_USER", "ACTIVATE_APP_USER").contains(nextActionType)) {
                throw ApiException.badRequest("actionType harus CERTIFY, DEACTIVATE_APP_USER, atau ACTIVATE_APP_USER.", "actionType");
            }

            String nextCategory = (u.getUserCategory() != null && !u.getUserCategory().isBlank())
                ? u.getUserCategory().trim().toUpperCase()
                : existing.userCategory();
            if (!Set.of("USER_ACTIVE", "USER_REVIEW").contains(nextCategory)) {
                throw ApiException.badRequest("userCategory harus USER_ACTIVE atau USER_REVIEW.", "userCategory");
            }

            String nextTargetRole = u.getTargetRoleName() != null ? emptyToNull(u.getTargetRoleName()) : existing.targetRoleName();
            String nextDocRef = u.getSupportingDocRef() != null ? emptyToNull(u.getSupportingDocRef()) : existing.supportingDocRef();
            LocalDate nextDocValid = u.getSupportingDocValidUntil() != null
                ? (u.getSupportingDocValidUntil().isBlank() ? null : LocalDate.parse(u.getSupportingDocValidUntil().trim()))
                : existing.supportingDocValidUntil();
            LocalDate nextEffDate = u.getEffectiveDate() != null
                ? (u.getEffectiveDate().isBlank() ? null : LocalDate.parse(u.getEffectiveDate().trim()))
                : existing.effectiveDate();
            String nextJust = u.getJustification() != null ? u.getJustification().trim() : existing.justification();
            String nextComment = u.getReviewerComment() != null ? emptyToNull(u.getReviewerComment()) : existing.reviewerComment();

            try (PreparedStatement upd = conn.prepareStatement(
                "UPDATE uar_review_item SET user_category = ?, follow_up_action_code = ?, action_type = ?, "
                    + "recommendation = ?, target_role_name = ?, supporting_doc_ref = ?, supporting_doc_valid_until = ?, "
                    + "effective_date = ?, justification = ?, reviewer_comment = ?, updated_by = ?, updated_at = NOW() "
                    + "WHERE id = ?"
            )) {
                upd.setString(1, nextCategory);
                upd.setString(2, lov.variableCode());
                upd.setString(3, nextActionType);
                upd.setString(4, lov.variableLabel());
                setNullableString(upd, 5, nextTargetRole);
                setNullableString(upd, 6, nextDocRef);
                setNullableDate(upd, 7, nextDocValid);
                setNullableDate(upd, 8, nextEffDate);
                setNullableString(upd, 9, nextJust);
                setNullableString(upd, 10, nextComment);
                upd.setString(11, actorUserId);
                upd.setObject(12, itemId);
                upd.executeUpdate();
            }
            affectedIds.add(itemId.toString());
        }
        return stepOrder;
    }

    private List<PopulateItemInput> derivePopulateItemsFromDb(
        Connection conn,
        String tenantDomain,
        String applicationId,
        String clientId
    ) throws SQLException {
        String effectiveClient = (clientId != null && !clientId.isBlank()) ? clientId.trim() : applicationId;
        Map<String, List<RolePair>> rolesByPosition = loadActiveRolePairsByPosition(conn, tenantDomain, applicationId);

        String sql = "SELECT a.user_id, a.is_enabled, u.um_user_name, "
            + "h.nik, h.employee_name, h.email, h.unit_short_name, h.position_code, h.position_short_name "
            + "FROM public.iam_user_application_access a "
            + "LEFT JOIN public.um_user u ON u.um_user_id = a.user_id "
            + "LEFT JOIN public.hr_user h ON h.nik = u.um_user_name "
            + "WHERE a.client_id = ? ORDER BY a.user_id ASC";

        List<PopulateItemInput> derived = new ArrayList<>();
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, effectiveClient);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    String userId = rs.getString("user_id");
                    String posName = rs.getString("position_short_name");
                    boolean enabled = rs.getBoolean("is_enabled");
                    List<RolePair> roles = posName != null
                        ? rolesByPosition.getOrDefault(posName.trim(), Collections.emptyList())
                        : Collections.emptyList();
                    if (roles.isEmpty()) {
                        roles = List.of(new RolePair("unassigned", "Unassigned Role"));
                    }
                    for (RolePair role : roles) {
                        PopulateItemInput item = new PopulateItemInput();
                        item.setTargetUserId(userId);
                        item.setNik(rs.getString("nik"));
                        item.setUserName(firstNonBlank(rs.getString("employee_name"), rs.getString("um_user_name"), userId));
                        item.setEmail(firstNonBlank(rs.getString("email"), userId + "@telin.local"));
                        item.setUnit(rs.getString("unit_short_name"));
                        item.setPositionCode(rs.getString("position_code"));
                        item.setPositionName(posName);
                        item.setRoleId(role.id());
                        item.setRoleName(role.name());
                        item.setAppAccessStatus(enabled ? "ACTIVE" : "INACTIVE");
                        item.setUserCategory(enabled ? "USER_ACTIVE" : "USER_REVIEW");
                        derived.add(item);
                    }
                }
            }
        }
        return derived;
    }

    private List<String> insertReviewItems(
        Connection conn,
        UUID campaignId,
        List<PopulateItemInput> inputs,
        String actorUserId
    ) throws SQLException {
        List<String> ids = new ArrayList<>();
        if (inputs == null || inputs.isEmpty()) {
            return ids;
        }
        String sql = "INSERT INTO uar_review_item "
            + "(uar_campaign_id, target_user_id, nik_snapshot, user_name_snapshot, email_snapshot, "
            + "unit_snapshot, position_code_snapshot, position_snapshot, previous_position_snapshot, "
            + "role_id, role_name_snapshot, app_access_status, user_category, follow_up_action_code, "
            + "action_type, criteria, recommendation, status, current_bpo_step, created_by, updated_by) "
            + "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'CERTIFY', ?, ?, 'Draft', 0, ?, ?) "
            + "ON CONFLICT (uar_campaign_id, target_user_id, role_id) DO NOTHING RETURNING id";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            for (PopulateItemInput in : inputs) {
                if (in == null || isBlank(in.getTargetUserId()) || isBlank(in.getRoleId())) {
                    continue;
                }
                String appStatus = "INACTIVE".equalsIgnoreCase(in.getAppAccessStatus()) ? "INACTIVE" : "ACTIVE";
                String category = "USER_REVIEW".equalsIgnoreCase(in.getUserCategory()) || "INACTIVE".equals(appStatus)
                    ? "USER_REVIEW" : "USER_ACTIVE";
                ps.setObject(1, campaignId);
                ps.setString(2, in.getTargetUserId().trim());
                setNullableString(ps, 3, in.getNik());
                ps.setString(4, firstNonBlank(in.getUserName(), in.getTargetUserId()));
                ps.setString(5, firstNonBlank(in.getEmail(), in.getTargetUserId() + "@telin.local"));
                setNullableString(ps, 6, in.getUnit());
                setNullableString(ps, 7, in.getPositionCode());
                setNullableString(ps, 8, in.getPositionName());
                setNullableString(ps, 9, in.getPreviousPositionName());
                ps.setString(10, in.getRoleId().trim());
                ps.setString(11, firstNonBlank(in.getRoleName(), in.getRoleId()));
                ps.setString(12, appStatus);
                ps.setString(13, category);
                ps.setString(14, DEFAULT_FOLLOW_UP_CODE);
                setNullableString(ps, 15, in.getCriteria());
                ps.setString(16, DEFAULT_FOLLOW_UP_LABEL);
                ps.setString(17, actorUserId);
                ps.setString(18, actorUserId);
                try (ResultSet rs = ps.executeQuery()) {
                    if (rs.next()) {
                        ids.add(rs.getObject("id").toString());
                    }
                }
            }
        }
        return ids;
    }

    private void insertStatusLog(
        Connection conn,
        String tenantDomain,
        String applicationId,
        String clientId,
        String targetUserId,
        UUID campaignId,
        String previousStatus,
        String newStatus,
        LocalDate effectiveDate,
        String reason,
        String actorUserId
    ) throws SQLException {
        String sql = "INSERT INTO user_application_status_logs "
            + "(tenant_domain, application_id, client_id, target_user_id, uar_campaign_id, "
            + "previous_status, new_status, effective_date, reason, changed_by_user_id, created_by, updated_by) "
            + "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, tenantDomain);
            ps.setString(2, applicationId);
            ps.setString(3, clientId);
            ps.setString(4, targetUserId);
            ps.setObject(5, campaignId);
            ps.setString(6, previousStatus);
            ps.setString(7, newStatus);
            ps.setDate(8, Date.valueOf(effectiveDate));
            ps.setString(9, firstNonBlank(reason, "Disetujui pada UAR campaign"));
            ps.setString(10, actorUserId);
            ps.setString(11, actorUserId);
            ps.setString(12, actorUserId);
            ps.executeUpdate();
        }
    }

    private void insertUarLog(
        Connection conn,
        UUID campaignId,
        UUID itemId,
        int stepOrder,
        Integer returnedFrom,
        Integer returnedTo,
        String actorUserId,
        String actorRole,
        String action,
        String remarks,
        List<String> affectedItemIds
    ) throws SQLException {
        String jsonIds;
        try {
            jsonIds = MAPPER.writeValueAsString(affectedItemIds != null ? affectedItemIds : Collections.emptyList());
        } catch (Exception ex) {
            jsonIds = "[]";
        }
        String sql = "INSERT INTO uar_approval_logs "
            + "(uar_campaign_id, uar_review_item_id, step_order, returned_from_step, returned_to_step, "
            + "actor_user_id, actor_role, action, remarks, affected_item_ids, created_by, updated_by) "
            + "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?::jsonb, ?, ?)";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setObject(1, campaignId);
            if (itemId != null) {
                ps.setObject(2, itemId);
            } else {
                ps.setNull(2, Types.OTHER);
            }
            ps.setInt(3, stepOrder);
            if (returnedFrom != null) {
                ps.setInt(4, returnedFrom);
                ps.setInt(5, returnedTo);
            } else {
                ps.setNull(4, Types.INTEGER);
                ps.setNull(5, Types.INTEGER);
            }
            ps.setString(6, actorUserId);
            ps.setString(7, actorRole);
            ps.setString(8, action);
            setNullableString(ps, 9, remarks);
            ps.setString(10, jsonIds);
            ps.setString(11, actorUserId);
            ps.setString(12, actorUserId);
            ps.executeUpdate();
        }
    }

    private Map<String, FollowUpLoV> loadActiveFollowUpLoV(Connection conn) throws SQLException {
        Map<String, FollowUpLoV> map = new LinkedHashMap<>();
        String sql = "SELECT variable_code, variable_label, extra_config::text "
            + "FROM m_general_variable "
            + "WHERE entity_group = 'UAR_FOLLOW_UP_ACTION' AND is_active = TRUE "
            + "ORDER BY sort_order ASC";
        try (PreparedStatement ps = conn.prepareStatement(sql); ResultSet rs = ps.executeQuery()) {
            while (rs.next()) {
                String code = rs.getString(1);
                String label = rs.getString(2);
                String json = rs.getString(3);
                Map<String, Object> extra = Collections.emptyMap();
                if (json != null && !json.isBlank()) {
                    try {
                        extra = MAPPER.readValue(json, MAP_TYPE);
                    } catch (Exception ignored) {
                        extra = Collections.emptyMap();
                    }
                }
                map.put(code, new FollowUpLoV(code, label, extra));
            }
        }
        return map;
    }

    private Map<String, List<String>> loadActiveRolesByPosition(Connection conn, String tenantDomain, String appId) throws SQLException {
        Map<String, List<String>> map = new LinkedHashMap<>();
        String sql = "SELECT position_short_name, COALESCE(NULLIF(TRIM(role_name_snapshot), ''), role_id) AS role_label "
            + "FROM position_role_matrix "
            + "WHERE tenant_domain = ? AND application_id = ? AND is_active = TRUE "
            + "ORDER BY position_short_name ASC, role_label ASC";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, tenantDomain);
            ps.setString(2, appId);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    map.computeIfAbsent(rs.getString(1), k -> new ArrayList<>()).add(rs.getString(2));
                }
            }
        }
        return map;
    }

    private Map<String, List<RolePair>> loadActiveRolePairsByPosition(Connection conn, String tenantDomain, String appId) throws SQLException {
        Map<String, List<RolePair>> map = new LinkedHashMap<>();
        String sql = "SELECT position_short_name, role_id, COALESCE(NULLIF(TRIM(role_name_snapshot), ''), role_id) AS role_label "
            + "FROM position_role_matrix "
            + "WHERE tenant_domain = ? AND application_id = ? AND is_active = TRUE "
            + "ORDER BY position_short_name ASC, role_label ASC";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, tenantDomain);
            ps.setString(2, appId);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    map.computeIfAbsent(rs.getString(1), k -> new ArrayList<>())
                        .add(new RolePair(rs.getString(2), rs.getString(3)));
                }
            }
        }
        return map;
    }

    private UarPicContext loadUarPicContext(Connection conn, String tenantDomain, String appId) throws SQLException {
        String sql = "SELECT id, drafter_uar_user_id FROM application_pic_config "
            + "WHERE tenant_domain = ? AND application_id = ?";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, tenantDomain);
            ps.setString(2, appId);
            try (ResultSet rs = ps.executeQuery()) {
                if (!rs.next()) {
                    throw ApiException.badRequest("Konfigurasi PIC UAR belum diatur pada Tab UAM UAR aplikasi ini.", "applicationId");
                }
                UUID picId = (UUID) rs.getObject("id");
                String drafter = rs.getString("drafter_uar_user_id");
                Map<Integer, String> bpoSteps = loadBpoSteps(conn, picId);
                if (isBlank(drafter) || bpoSteps.isEmpty()) {
                    throw ApiException.badRequest("Konfigurasi Drafter UAR dan minimal 1 BPO wajib dilengkapi pada Tab UAM UAR.", "applicationId");
                }
                return new UarPicContext(picId, drafter, bpoSteps);
            }
        }
    }

    private Map<Integer, String> loadBpoSteps(Connection conn, UUID picConfigId) throws SQLException {
        Map<Integer, String> steps = new LinkedHashMap<>();
        String sql = "SELECT step_order, approver_user_id FROM pic_approval_steps "
            + "WHERE pic_config_id = ? AND workflow_type = 'BPO' ORDER BY step_order ASC";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setObject(1, picConfigId);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    steps.put(rs.getInt("step_order"), rs.getString("approver_user_id"));
                }
            }
        }
        return steps;
    }

    private UUID findLatestApprovedUamRequestId(Connection conn, String tenantDomain, String appId) throws SQLException {
        String sql = "SELECT id FROM uam_request "
            + "WHERE tenant_domain = ? AND application_id = ? AND status = 'Approved' "
            + "ORDER BY approved_at DESC NULLS LAST, updated_at DESC LIMIT 1";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, tenantDomain);
            ps.setString(2, appId);
            try (ResultSet rs = ps.executeQuery()) {
                return rs.next() ? (UUID) rs.getObject("id") : null;
            }
        }
    }

    private String nextCampaignCode(Connection conn, String year, String period) throws SQLException {
        String sql = "SELECT COUNT(*) FROM uar_campaign WHERE review_year = ? AND review_period = ?";
        int count = 0;
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, year);
            ps.setString(2, period);
            try (ResultSet rs = ps.executeQuery()) {
                if (rs.next()) {
                    count = rs.getInt(1);
                }
            }
        }
        String suffix = UUID.randomUUID().toString().substring(0, 4).toUpperCase();
        return String.format("UAR-%s-%s-%03d-%s", year, period, count + 1, suffix);
    }

    private CampaignHeader loadCampaignHeader(Connection conn, String tenantDomain, UUID campaignId) throws SQLException {
        String sql = "SELECT c.id, c.campaign_code, c.application_id, c.pic_config_id, c.name, c.review_year, "
            + "c.review_period, c.due_date, c.sla_due_date, c.nde_number, c.status, c.total_bpo_steps, "
            + "c.drafter_user_id, c.return_count, c.created_at, c.updated_at, c.approved_at, "
            + "COUNT(i.id) AS total_items, "
            + "COUNT(i.id) FILTER (WHERE i.status = 'Draft') AS draft_items, "
            + "COUNT(i.id) FILTER (WHERE i.status = 'Pending') AS pending_items, "
            + "COUNT(i.id) FILTER (WHERE i.status = 'Returned') AS returned_items, "
            + "COUNT(i.id) FILTER (WHERE i.status = 'Approved') AS approved_items "
            + "FROM uar_campaign c LEFT JOIN uar_review_item i ON i.uar_campaign_id = c.id "
            + "WHERE c.tenant_domain = ? AND c.id = ? GROUP BY c.id";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, tenantDomain);
            ps.setObject(2, campaignId);
            try (ResultSet rs = ps.executeQuery()) {
                if (!rs.next()) {
                    throw ApiException.notFound("Campaign UAR tidak ditemukan.");
                }
                return new CampaignHeader((UUID) rs.getObject("pic_config_id"), mapCampaignSummary(rs));
            }
        }
    }

    private LockedCampaign lockCampaign(Connection conn, String tenantDomain, UUID campaignId) throws SQLException {
        String sql = "SELECT id, campaign_code, application_id, pic_config_id, name, nde_number, status, "
            + "total_bpo_steps, drafter_user_id, return_count "
            + "FROM uar_campaign WHERE tenant_domain = ? AND id = ? FOR UPDATE";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, tenantDomain);
            ps.setObject(2, campaignId);
            try (ResultSet rs = ps.executeQuery()) {
                if (!rs.next()) {
                    throw ApiException.notFound("Campaign UAR tidak ditemukan.");
                }
                return new LockedCampaign(
                    (UUID) rs.getObject("id"),
                    rs.getString("campaign_code"),
                    rs.getString("application_id"),
                    (UUID) rs.getObject("pic_config_id"),
                    rs.getString("name"),
                    rs.getString("nde_number"),
                    rs.getString("status"),
                    rs.getInt("total_bpo_steps"),
                    rs.getString("drafter_user_id"),
                    rs.getInt("return_count")
                );
            }
        }
    }

    private LockedItem lockItem(Connection conn, UUID campaignId, UUID itemId) throws SQLException {
        String sql = "SELECT id, target_user_id, user_name_snapshot, role_name_snapshot, app_access_status, "
            + "user_category, follow_up_action_code, action_type, effective_date, target_role_name, "
            + "supporting_doc_ref, supporting_doc_valid_until, justification, reviewer_comment, "
            + "status, current_bpo_step "
            + "FROM uar_review_item WHERE uar_campaign_id = ? AND id = ? FOR UPDATE";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setObject(1, campaignId);
            ps.setObject(2, itemId);
            try (ResultSet rs = ps.executeQuery()) {
                if (!rs.next()) {
                    throw ApiException.notFound("Item UAR (" + itemId + ") tidak ditemukan pada campaign ini.");
                }
                Date eff = rs.getDate("effective_date");
                Date validUntil = rs.getDate("supporting_doc_valid_until");
                return new LockedItem(
                    (UUID) rs.getObject("id"),
                    rs.getString("target_user_id"),
                    rs.getString("user_name_snapshot"),
                    rs.getString("role_name_snapshot"),
                    rs.getString("app_access_status"),
                    rs.getString("user_category"),
                    rs.getString("follow_up_action_code"),
                    rs.getString("action_type"),
                    eff != null ? eff.toLocalDate() : null,
                    rs.getString("target_role_name"),
                    rs.getString("supporting_doc_ref"),
                    validUntil != null ? validUntil.toLocalDate() : null,
                    rs.getString("justification"),
                    rs.getString("reviewer_comment"),
                    rs.getString("status"),
                    rs.getInt("current_bpo_step")
                );
            }
        }
    }

    private boolean allItemsAtStepZero(Connection conn, UUID campaignId) throws SQLException {
        try (PreparedStatement ps = conn.prepareStatement(
            "SELECT COUNT(*) FROM uar_review_item WHERE uar_campaign_id = ? AND current_bpo_step > 0"
        )) {
            ps.setObject(1, campaignId);
            try (ResultSet rs = ps.executeQuery()) {
                return !rs.next() || rs.getInt(1) == 0;
            }
        }
    }

    private List<String> loadAllItemStatuses(Connection conn, UUID campaignId) throws SQLException {
        List<String> statuses = new ArrayList<>();
        try (PreparedStatement ps = conn.prepareStatement(
            "SELECT status FROM uar_review_item WHERE uar_campaign_id = ?"
        )) {
            ps.setObject(1, campaignId);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    statuses.add(rs.getString(1));
                }
            }
        }
        return statuses;
    }

    private List<UarApprovalLogDto> loadUarHistory(Connection conn, UUID campaignId) throws SQLException {
        List<UarApprovalLogDto> logs = new ArrayList<>();
        String sql = "SELECT id, uar_review_item_id, step_order, returned_from_step, returned_to_step, "
            + "actor_user_id, actor_role, action, remarks, affected_item_ids::text, acted_at "
            + "FROM uar_approval_logs WHERE uar_campaign_id = ? ORDER BY acted_at ASC";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setObject(1, campaignId);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    Object itemObj = rs.getObject("uar_review_item_id");
                    List<String> affected = Collections.emptyList();
                    String json = rs.getString("affected_item_ids");
                    if (json != null && !json.isBlank()) {
                        try {
                            affected = MAPPER.readValue(json, LIST_STRING_TYPE);
                        } catch (Exception ignored) {
                            affected = Collections.emptyList();
                        }
                    }
                    logs.add(new UarApprovalLogDto(
                        rs.getObject("id").toString(),
                        itemObj != null ? itemObj.toString() : null,
                        rs.getInt("step_order"),
                        (Integer) rs.getObject("returned_from_step"),
                        (Integer) rs.getObject("returned_to_step"),
                        rs.getString("actor_user_id"),
                        rs.getString("actor_role"),
                        rs.getString("action"),
                        rs.getString("remarks"),
                        affected,
                        toIso(rs.getTimestamp("acted_at"))
                    ));
                }
            }
        }
        return logs;
    }

    private static UarCampaignSummaryDto mapCampaignSummary(ResultSet rs) throws SQLException {
        Date due = rs.getDate("due_date");
        Date sla = rs.getDate("sla_due_date");
        return new UarCampaignSummaryDto(
            rs.getObject("id").toString(),
            rs.getString("campaign_code"),
            rs.getString("application_id"),
            rs.getString("name"),
            rs.getString("review_year"),
            rs.getString("review_period"),
            due != null ? due.toLocalDate().toString() : null,
            sla != null ? sla.toLocalDate().toString() : null,
            rs.getString("nde_number"),
            rs.getString("status"),
            rs.getInt("total_bpo_steps"),
            rs.getString("drafter_user_id"),
            rs.getInt("return_count"),
            new UarItemCountsDto(
                rs.getInt("total_items"),
                rs.getInt("draft_items"),
                rs.getInt("pending_items"),
                rs.getInt("returned_items"),
                rs.getInt("approved_items")
            ),
            toIso(rs.getTimestamp("created_at")),
            toIso(rs.getTimestamp("updated_at")),
            toIso(rs.getTimestamp("approved_at"))
        );
    }

    private static UarReviewItemDto mapReviewItem(ResultSet rs) throws SQLException {
        Date eff = rs.getDate("effective_date");
        Date validUntil = rs.getDate("supporting_doc_valid_until");
        Date acctCreated = rs.getDate("account_created_date");
        return new UarReviewItemDto(
            rs.getObject("id").toString(),
            rs.getString("target_user_id"),
            rs.getString("nik_snapshot"),
            rs.getString("user_name_snapshot"),
            rs.getString("email_snapshot"),
            rs.getString("unit_snapshot"),
            rs.getString("position_code_snapshot"),
            rs.getString("position_snapshot"),
            rs.getString("previous_position_snapshot"),
            rs.getString("role_id"),
            rs.getString("role_name_snapshot"),
            rs.getString("app_access_status"),
            rs.getString("user_category"),
            rs.getString("follow_up_action_code"),
            rs.getString("action_type"),
            eff != null ? eff.toLocalDate().toString() : null,
            rs.getString("target_role_name"),
            rs.getString("supporting_doc_ref"),
            validUntil != null ? validUntil.toLocalDate().toString() : null,
            acctCreated != null ? acctCreated.toLocalDate().toString() : null,
            toIso(rs.getTimestamp("last_login_at")),
            rs.getString("criteria"),
            rs.getString("exception_name"),
            rs.getString("recommendation"),
            rs.getString("justification"),
            rs.getString("reviewer_comment"),
            rs.getString("status"),
            rs.getInt("current_bpo_step"),
            (Integer) rs.getObject("returned_from_step"),
            (Integer) rs.getObject("returned_to_step"),
            false,
            Collections.emptyList()
        );
    }

    private static int bindParams(PreparedStatement ps, List<Object> params) throws SQLException {
        int idx = 1;
        for (Object p : params) {
            ps.setObject(idx++, p);
        }
        return idx;
    }

    private static void setNullableString(PreparedStatement ps, int index, String val) throws SQLException {
        if (val != null && !val.isBlank()) {
            ps.setString(index, val.trim());
        } else {
            ps.setNull(index, Types.VARCHAR);
        }
    }

    private static void setNullableDate(PreparedStatement ps, int index, LocalDate val) throws SQLException {
        if (val != null) {
            ps.setDate(index, Date.valueOf(val));
        } else {
            ps.setNull(index, Types.DATE);
        }
    }

    private static String emptyToNull(String value) {
        return (value == null || value.isBlank()) ? null : value.trim();
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private static String firstNonBlank(String... values) {
        for (String v : values) {
            if (v != null && !v.isBlank()) {
                return v.trim();
            }
        }
        return "";
    }

    private static String toIso(Timestamp ts) {
        return ts != null ? ts.toInstant().toString() : null;
    }

    private static void rollbackQuietly(Connection conn) {
        try {
            conn.rollback();
        } catch (SQLException ignored) {
            // Preserve original exception
        }
    }

    private static void restoreAutoCommit(Connection conn, boolean prev) {
        try {
            conn.setAutoCommit(prev);
        } catch (SQLException ignored) {
            // Connection closing
        }
    }

    private record RolePair(String id, String name) {
    }

    private record UarPicContext(UUID picConfigId, String drafterUarUserId, Map<Integer, String> bpoSteps) {
    }

    private record CampaignHeader(UUID picConfigId, UarCampaignSummaryDto summary) {
    }

    private record LockedCampaign(
        UUID id,
        String campaignCode,
        String applicationId,
        UUID picConfigId,
        String name,
        String ndeNumber,
        String status,
        int totalBpoSteps,
        String drafterUserId,
        int returnCount
    ) {
    }

    private record LockedItem(
        UUID id,
        String targetUserId,
        String userName,
        String roleName,
        String appAccessStatus,
        String userCategory,
        String followUpActionCode,
        String actionType,
        LocalDate effectiveDate,
        String targetRoleName,
        String supportingDocRef,
        LocalDate supportingDocValidUntil,
        String justification,
        String reviewerComment,
        String status,
        int currentBpoStep
    ) {
    }
}
