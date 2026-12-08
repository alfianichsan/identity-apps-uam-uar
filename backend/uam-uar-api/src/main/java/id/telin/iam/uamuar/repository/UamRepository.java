package id.telin.iam.uamuar.repository;

import id.telin.iam.uamuar.config.DataSourceProvider;
import id.telin.iam.uamuar.dto.UamDtos.MatrixRowDto;
import id.telin.iam.uamuar.dto.UamDtos.MatrixUpdateInput;
import id.telin.iam.uamuar.dto.UamDtos.PositionItemDto;
import id.telin.iam.uamuar.dto.UamDtos.PositionsResponse;
import id.telin.iam.uamuar.dto.UamDtos.RoleItemDto;
import id.telin.iam.uamuar.dto.UamDtos.UamActionResponse;
import id.telin.iam.uamuar.dto.UamDtos.UamApprovalLogDto;
import id.telin.iam.uamuar.dto.UamDtos.UamMatrixResponse;
import id.telin.iam.uamuar.dto.UamDtos.UamRequestItemDto;
import id.telin.iam.uamuar.dto.UamDtos.UamRequestListResponse;
import id.telin.iam.uamuar.dto.UamDtos.UamRequestSummaryDto;
import id.telin.iam.uamuar.exception.ApiException;

import java.sql.Connection;
import java.sql.Date;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.sql.Types;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

public class UamRepository {

    public PositionsResponse findDistinctPositions(String search, Integer limit) {
        StringBuilder sql = new StringBuilder(
            "SELECT DISTINCT TRIM(position_short_name) AS position_short_name "
                + "FROM public.hr_user "
                + "WHERE position_short_name IS NOT NULL AND TRIM(position_short_name) <> '' "
        );
        boolean hasSearch = search != null && !search.isBlank();
        if (hasSearch) {
            sql.append("AND TRIM(position_short_name) ILIKE ? ");
        }
        sql.append("ORDER BY position_short_name ASC");
        if (limit != null && limit > 0) {
            sql.append(" LIMIT ?");
        }

        List<PositionItemDto> items = new ArrayList<>();
        try (Connection conn = DataSourceProvider.getConnection();
             PreparedStatement ps = conn.prepareStatement(sql.toString())) {
            int idx = 1;
            if (hasSearch) {
                ps.setString(idx++, "%" + search.trim() + "%");
            }
            if (limit != null && limit > 0) {
                ps.setInt(idx, Math.min(limit, 2000));
            }
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    String name = rs.getString("position_short_name");
                    items.add(new PositionItemDto(name, name));
                }
            }
            return new PositionsResponse(items.size(), items);
        } catch (SQLException ex) {
            throw ApiException.internal("Gagal membaca daftar position dari hr_user: " + ex.getMessage());
        }
    }

    public UamMatrixResponse findActiveMatrix(String tenantDomain, String applicationId, String search) {
        List<PositionItemDto> positions = findDistinctPositions(search, null).items();
        Map<String, String> roleMap = new LinkedHashMap<>();
        Map<String, Map<String, Boolean>> grantsByPosition = new LinkedHashMap<>();

        String sql = "SELECT position_short_name, role_id, role_name_snapshot, is_active "
            + "FROM position_role_matrix "
            + "WHERE tenant_domain = ? AND application_id = ? "
            + "ORDER BY position_short_name ASC, role_name_snapshot ASC";

        try (Connection conn = DataSourceProvider.getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, tenantDomain);
            ps.setString(2, applicationId);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    String pos = rs.getString("position_short_name");
                    String roleId = rs.getString("role_id");
                    String roleName = rs.getString("role_name_snapshot");
                    boolean active = rs.getBoolean("is_active");
                    roleMap.putIfAbsent(roleId, roleName != null && !roleName.isBlank() ? roleName : roleId);
                    grantsByPosition.computeIfAbsent(pos, k -> new LinkedHashMap<>()).put(roleId, active);
                }
            }
        } catch (SQLException ex) {
            throw ApiException.internal("Gagal membaca position_role_matrix: " + ex.getMessage());
        }

        List<RoleItemDto> roles = roleMap.entrySet().stream()
            .map(e -> new RoleItemDto(e.getKey(), e.getValue()))
            .toList();

        List<MatrixRowDto> rows = new ArrayList<>(positions.size());
        for (PositionItemDto position : positions) {
            Map<String, Boolean> rowGrants = new LinkedHashMap<>();
            Map<String, Boolean> existing = grantsByPosition.getOrDefault(position.positionShortName(), Map.of());
            for (RoleItemDto role : roles) {
                rowGrants.put(role.id(), existing.getOrDefault(role.id(), false));
            }
            rows.add(new MatrixRowDto(position, rowGrants));
        }

        return new UamMatrixResponse(applicationId, roles, rows);
    }

    public UamRequestListResponse findRequests(
        String tenantDomain,
        String applicationId,
        String status,
        String requestType,
        boolean mineOnly,
        String actorUserId,
        String search,
        int page,
        int limit
    ) {
        StringBuilder where = new StringBuilder(" WHERE r.tenant_domain = ? ");
        List<Object> params = new ArrayList<>();
        params.add(tenantDomain);

        if (applicationId != null && !applicationId.isBlank()) {
            where.append("AND r.application_id = ? ");
            params.add(applicationId.trim());
        }
        if (status != null && !status.isBlank()) {
            where.append("AND r.status = ? ");
            params.add(status.trim());
        }
        if (requestType != null && !requestType.isBlank()) {
            where.append("AND r.request_type = ? ");
            params.add(requestType.trim());
        }
        if (mineOnly) {
            where.append("AND (r.drafter_user_id = ? OR EXISTS ("
                + "SELECT 1 FROM pic_approval_steps s "
                + "WHERE s.pic_config_id = r.pic_config_id AND s.workflow_type = 'AO' "
                + "AND s.approver_user_id = ?)) ");
            params.add(actorUserId);
            params.add(actorUserId);
        }
        if (search != null && !search.isBlank()) {
            where.append("AND (r.request_code ILIKE ? OR r.name ILIKE ?) ");
            String pattern = "%" + search.trim() + "%";
            params.add(pattern);
            params.add(pattern);
        }

        String countSql = "SELECT COUNT(*) FROM uam_request r" + where;
        String listSql = "SELECT r.id, r.request_code, r.application_id, r.name, r.request_type, "
            + "r.review_year, r.review_period, r.sla_due_date, r.status, r.current_step_order, "
            + "r.total_steps, r.returned_from_step, r.returned_to_step, r.drafter_user_id, "
            + "r.return_count, r.created_at, r.updated_at, r.approved_at "
            + "FROM uam_request r" + where + "ORDER BY r.created_at DESC LIMIT ? OFFSET ?";

        try (Connection conn = DataSourceProvider.getConnection()) {
            int total = 0;
            try (PreparedStatement ps = conn.prepareStatement(countSql)) {
                bindParams(ps, params);
                try (ResultSet rs = ps.executeQuery()) {
                    if (rs.next()) {
                        total = rs.getInt(1);
                    }
                }
            }

            List<UamRequestSummaryDto> items = new ArrayList<>();
            if (total > 0) {
                try (PreparedStatement ps = conn.prepareStatement(listSql)) {
                    int next = bindParams(ps, params);
                    ps.setInt(next, limit);
                    ps.setInt(next + 1, page * limit);
                    try (ResultSet rs = ps.executeQuery()) {
                        while (rs.next()) {
                            items.add(mapSummary(rs));
                        }
                    }
                }
            }

            return new UamRequestListResponse(total, page, limit, items);
        } catch (SQLException ex) {
            throw ApiException.internal("Gagal membaca daftar uam_request: " + ex.getMessage());
        }
    }

    public Optional<LoadedUamRequest> findRequestDetail(String tenantDomain, UUID requestId) {
        String sql = "SELECT id, request_code, tenant_domain, application_id, pic_config_id, name, "
            + "request_type, review_year, review_period, sla_due_date, status, current_step_order, "
            + "total_steps, returned_from_step, returned_to_step, drafter_user_id, return_count, "
            + "created_at, updated_at, approved_at "
            + "FROM uam_request WHERE tenant_domain = ? AND id = ?";

        try (Connection conn = DataSourceProvider.getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, tenantDomain);
            ps.setObject(2, requestId);
            try (ResultSet rs = ps.executeQuery()) {
                if (!rs.next()) {
                    return Optional.empty();
                }
                UamRequestSummaryDto summary = mapSummary(rs);
                UUID picConfigId = (UUID) rs.getObject("pic_config_id");
                Map<Integer, String> aoSteps = loadAoSteps(conn, picConfigId);
                List<UamRequestItemDto> items = loadItems(conn, requestId);
                List<UamApprovalLogDto> history = loadHistory(conn, requestId);
                return Optional.of(new LoadedUamRequest(summary, tenantDomain, picConfigId, aoSteps, items, history));
            }
        } catch (SQLException ex) {
            throw ApiException.internal("Gagal membaca detail uam_request: " + ex.getMessage());
        }
    }

    public LoadedUamRequest createRequestTx(
        String tenantDomain,
        String applicationId,
        String name,
        String requestType,
        String reviewYear,
        String reviewPeriod,
        LocalDate slaDueDate,
        boolean submitImmediately,
        List<MatrixUpdateInput> items,
        String actorUserId
    ) {
        try (Connection conn = DataSourceProvider.getConnection()) {
            boolean prev = conn.getAutoCommit();
            conn.setAutoCommit(false);
            try {
                PicContext pic = loadPicContext(conn, tenantDomain, applicationId);
                if (!actorUserId.equals(pic.drafterUamUserId())) {
                    throw ApiException.forbidden("Hanya Drafter UAM aplikasi ini yang dapat membuat request UAM.");
                }

                String status = submitImmediately ? "Pending" : "Draft";
                int currentStep = submitImmediately ? 1 : 0;
                String requestCode = nextRequestCode(conn, reviewYear, reviewPeriod);

                String insertReq = "INSERT INTO uam_request "
                    + "(request_code, tenant_domain, application_id, pic_config_id, name, request_type, "
                    + "review_year, review_period, sla_due_date, due_date, status, current_step_order, "
                    + "total_steps, drafter_user_id, submitted_at, created_by, updated_by) "
                    + "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id";

                UUID requestId;
                try (PreparedStatement ps = conn.prepareStatement(insertReq)) {
                    ps.setString(1, requestCode);
                    ps.setString(2, tenantDomain);
                    ps.setString(3, applicationId);
                    ps.setObject(4, pic.picConfigId());
                    ps.setString(5, name);
                    ps.setString(6, requestType);
                    ps.setString(7, reviewYear);
                    ps.setString(8, reviewPeriod);
                    ps.setDate(9, Date.valueOf(slaDueDate));
                    ps.setDate(10, Date.valueOf(slaDueDate));
                    ps.setString(11, status);
                    ps.setInt(12, currentStep);
                    ps.setInt(13, pic.aoSteps().size());
                    ps.setString(14, actorUserId);
                    if (submitImmediately) {
                        ps.setTimestamp(15, new Timestamp(System.currentTimeMillis()));
                    } else {
                        ps.setNull(15, Types.TIMESTAMP);
                    }
                    ps.setString(16, actorUserId);
                    ps.setString(17, actorUserId);
                    try (ResultSet rs = ps.executeQuery()) {
                        if (!rs.next()) {
                            throw ApiException.internal("Gagal membuat uam_request.");
                        }
                        requestId = (UUID) rs.getObject("id");
                    }
                }

                upsertMatrixItems(conn, requestId, items, actorUserId);

                insertLog(
                    conn, requestId, 0, null, null, actorUserId, "DRAFTER_UAM",
                    submitImmediately ? "SUBMIT" : "SAVE_DRAFT",
                    null, status,
                    submitImmediately ? "Pengajuan UAM dikirim ke AO 1." : "Draft request UAM disimpan."
                );

                conn.commit();
                return findRequestDetail(tenantDomain, requestId)
                    .orElseThrow(() -> ApiException.internal("Request UAM baru tidak ditemukan setelah commit."));
            } catch (RuntimeException | SQLException ex) {
                rollbackQuietly(conn);
                if (ex instanceof ApiException apiEx) {
                    throw apiEx;
                }
                throw ApiException.internal("Gagal membuat uam_request: " + ex.getMessage());
            } finally {
                restoreAutoCommit(conn, prev);
            }
        } catch (SQLException ex) {
            throw ApiException.internal("Gagal membuka koneksi transaksi: " + ex.getMessage());
        }
    }

    public LoadedUamRequest reviseMatrixTx(
        String tenantDomain,
        UUID requestId,
        List<MatrixUpdateInput> updates,
        String remarks,
        String actorUserId,
        ActiveHolderEvaluator evaluator
    ) {
        try (Connection conn = DataSourceProvider.getConnection()) {
            boolean prev = conn.getAutoCommit();
            conn.setAutoCommit(false);
            try {
                LockedRequest locked = lockRequest(conn, tenantDomain, requestId);
                Map<Integer, String> aoSteps = loadAoSteps(conn, locked.picConfigId());
                if (!evaluator.canEdit(locked.status(), locked.currentStepOrder(), locked.drafterUserId(), aoSteps, actorUserId)) {
                    throw ApiException.forbidden("Hanya pemegang step aktif yang dapat mengedit matriks UAM ini.");
                }

                String summary = upsertMatrixItems(conn, requestId, updates, actorUserId);
                String actorRole = locked.currentStepOrder() == 0 ? "DRAFTER_UAM" : "AO";
                String logRemarks = (remarks != null && !remarks.isBlank()) ? remarks.trim() : summary;

                try (PreparedStatement upd = conn.prepareStatement(
                    "UPDATE uam_request SET request_type = 'ACCESS_CHANGE', updated_by = ?, updated_at = NOW() WHERE id = ?"
                )) {
                    upd.setString(1, actorUserId);
                    upd.setObject(2, requestId);
                    upd.executeUpdate();
                }

                insertLog(
                    conn, requestId, locked.currentStepOrder(), null, null,
                    actorUserId, actorRole, "REVISE",
                    locked.status(), locked.status(), logRemarks
                );

                conn.commit();
                return findRequestDetail(tenantDomain, requestId)
                    .orElseThrow(() -> ApiException.notFound("Request UAM tidak ditemukan."));
            } catch (RuntimeException | SQLException ex) {
                rollbackQuietly(conn);
                if (ex instanceof ApiException apiEx) {
                    throw apiEx;
                }
                throw ApiException.internal("Gagal menyimpan revisi matriks UAM: " + ex.getMessage());
            } finally {
                restoreAutoCommit(conn, prev);
            }
        } catch (SQLException ex) {
            throw ApiException.internal("Gagal membuka transaksi database: " + ex.getMessage());
        }
    }

    public UamActionResponse applyActionTx(
        String tenantDomain,
        UUID requestId,
        String action,
        String remarks,
        List<MatrixUpdateInput> matrixUpdates,
        String actorUserId,
        ActiveHolderEvaluator evaluator
    ) {
        try (Connection conn = DataSourceProvider.getConnection()) {
            boolean prev = conn.getAutoCommit();
            conn.setAutoCommit(false);
            try {
                LockedRequest locked = lockRequest(conn, tenantDomain, requestId);
                Map<Integer, String> aoSteps = loadAoSteps(conn, locked.picConfigId());
                if ("Approved".equals(locked.status())) {
                    throw ApiException.forbidden("Request UAM yang sudah Approved tidak dapat diproses lagi.");
                }

                boolean isDrafterTurn = locked.currentStepOrder() == 0
                    && ("Draft".equals(locked.status()) || "Returned".equals(locked.status()));
                boolean isAoTurn = locked.currentStepOrder() >= 1
                    && ("Pending".equals(locked.status()) || "Returned".equals(locked.status()));

                String actorRole;
                String nextStatus;
                int nextStep;
                Integer returnedFrom = null;
                Integer returnedTo = null;
                int nextReturnCount = locked.returnCount();
                boolean baselinePromoted = false;

                if ("SUBMIT".equals(action) || "RESUBMIT".equals(action)) {
                    if (!isDrafterTurn || !actorUserId.equals(locked.drafterUserId())) {
                        throw ApiException.forbidden("Hanya Drafter UAM pada step 0 yang dapat melakukan " + action + ".");
                    }
                    actorRole = "DRAFTER_UAM";
                    nextStatus = "Pending";
                    nextStep = 1;
                } else if ("APPROVE".equals(action)) {
                    String expectedAo = aoSteps.get(locked.currentStepOrder());
                    if (!isAoTurn || expectedAo == null || !actorUserId.equals(expectedAo)) {
                        throw ApiException.forbidden("Hanya Application Owner (AO " + locked.currentStepOrder() + ") yang dapat Approve.");
                    }
                    actorRole = "AO";
                    boolean isFinal = locked.currentStepOrder() >= locked.totalSteps();
                    nextStatus = isFinal ? "Approved" : "Pending";
                    nextStep = isFinal ? locked.totalSteps() : locked.currentStepOrder() + 1;
                    baselinePromoted = isFinal;
                } else if ("RETURN".equals(action)) {
                    String expectedAo = aoSteps.get(locked.currentStepOrder());
                    if (!isAoTurn || expectedAo == null || !actorUserId.equals(expectedAo)) {
                        throw ApiException.forbidden("Hanya Application Owner (AO " + locked.currentStepOrder() + ") yang dapat Return.");
                    }
                    if (remarks == null || remarks.isBlank()) {
                        throw ApiException.badRequest("Catatan alasan (remarks) wajib diisi saat Return.", "remarks");
                    }
                    actorRole = "AO";
                    nextStatus = "Returned";
                    returnedFrom = locked.currentStepOrder();
                    returnedTo = locked.currentStepOrder() - 1;
                    nextStep = returnedTo;
                    nextReturnCount = locked.returnCount() + 1;
                } else {
                    throw ApiException.badRequest("Aksi tidak valid. Gunakan SUBMIT, RESUBMIT, APPROVE, atau RETURN.", "action");
                }

                if (matrixUpdates != null && !matrixUpdates.isEmpty()) {
                    if (!evaluator.canEdit(locked.status(), locked.currentStepOrder(), locked.drafterUserId(), aoSteps, actorUserId)) {
                        throw ApiException.forbidden("Aktor tidak memiliki hak edit matriks pada step ini.");
                    }
                    String revisionSummary = upsertMatrixItems(conn, requestId, matrixUpdates, actorUserId);
                    insertLog(
                        conn, requestId, locked.currentStepOrder(), null, null,
                        actorUserId, actorRole, "REVISE",
                        locked.status(), locked.status(), revisionSummary
                    );
                }

                String updSql = "UPDATE uam_request SET status = ?, current_step_order = ?, "
                    + "returned_from_step = ?, returned_to_step = ?, return_count = ?, "
                    + "submitted_at = COALESCE(submitted_at, CASE WHEN ? IN ('SUBMIT','RESUBMIT') THEN NOW() ELSE NULL END), "
                    + "approved_at = CASE WHEN ? = 'Approved' THEN NOW() ELSE approved_at END, "
                    + "updated_by = ?, updated_at = NOW() WHERE id = ?";
                try (PreparedStatement ps = conn.prepareStatement(updSql)) {
                    ps.setString(1, nextStatus);
                    ps.setInt(2, nextStep);
                    if (returnedFrom != null) {
                        ps.setInt(3, returnedFrom);
                        ps.setInt(4, returnedTo);
                    } else {
                        ps.setNull(3, Types.INTEGER);
                        ps.setNull(4, Types.INTEGER);
                    }
                    ps.setInt(5, nextReturnCount);
                    ps.setString(6, action);
                    ps.setString(7, nextStatus);
                    ps.setString(8, actorUserId);
                    ps.setObject(9, requestId);
                    ps.executeUpdate();
                }

                insertLog(
                    conn, requestId, locked.currentStepOrder(), returnedFrom, returnedTo,
                    actorUserId, actorRole, action,
                    locked.status(), nextStatus,
                    remarks != null ? remarks.trim() : null
                );

                if (baselinePromoted) {
                    promoteItemsToBaseline(conn, tenantDomain, locked.applicationId(), requestId, actorUserId);
                }

                conn.commit();
                return new UamActionResponse(
                    requestId.toString(),
                    locked.requestCode(),
                    nextStatus,
                    nextStep,
                    locked.totalSteps(),
                    returnedFrom,
                    returnedTo,
                    nextReturnCount,
                    baselinePromoted
                );
            } catch (RuntimeException | SQLException ex) {
                rollbackQuietly(conn);
                if (ex instanceof ApiException apiEx) {
                    throw apiEx;
                }
                throw ApiException.internal("Gagal memproses aksi workflow UAM: " + ex.getMessage());
            } finally {
                restoreAutoCommit(conn, prev);
            }
        } catch (SQLException ex) {
            throw ApiException.internal("Gagal membuka transaksi database: " + ex.getMessage());
        }
    }

    private PicContext loadPicContext(Connection conn, String tenantDomain, String applicationId) throws SQLException {
        String sql = "SELECT id, drafter_uam_user_id FROM application_pic_config "
            + "WHERE tenant_domain = ? AND application_id = ?";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, tenantDomain);
            ps.setString(2, applicationId);
            try (ResultSet rs = ps.executeQuery()) {
                if (!rs.next()) {
                    throw ApiException.badRequest(
                        "Konfigurasi PIC UAM untuk aplikasi '" + applicationId + "' belum diatur pada Tab UAM UAR.",
                        "applicationId"
                    );
                }
                UUID picConfigId = (UUID) rs.getObject("id");
                String drafterUam = rs.getString("drafter_uam_user_id");
                Map<Integer, String> aoSteps = loadAoSteps(conn, picConfigId);
                if (drafterUam == null || drafterUam.isBlank() || aoSteps.isEmpty()) {
                    throw ApiException.badRequest(
                        "Konfigurasi Drafter UAM dan minimal 1 AO wajib dilengkapi sebelum membuat request UAM.",
                        "applicationId"
                    );
                }
                return new PicContext(picConfigId, drafterUam, aoSteps);
            }
        }
    }

    private Map<Integer, String> loadAoSteps(Connection conn, UUID picConfigId) throws SQLException {
        Map<Integer, String> steps = new LinkedHashMap<>();
        String sql = "SELECT step_order, approver_user_id FROM pic_approval_steps "
            + "WHERE pic_config_id = ? AND workflow_type = 'AO' ORDER BY step_order ASC";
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

    private List<UamRequestItemDto> loadItems(Connection conn, UUID requestId) throws SQLException {
        List<UamRequestItemDto> items = new ArrayList<>();
        String sql = "SELECT id, item_type, position_short_name, role_id, role_name_snapshot, change_action, reason "
            + "FROM uam_request_items WHERE uam_request_id = ? "
            + "ORDER BY position_short_name ASC, role_name_snapshot ASC";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setObject(1, requestId);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    items.add(new UamRequestItemDto(
                        rs.getString("id"),
                        rs.getString("item_type"),
                        rs.getString("position_short_name"),
                        rs.getString("role_id"),
                        rs.getString("role_name_snapshot"),
                        rs.getString("change_action"),
                        rs.getString("reason")
                    ));
                }
            }
        }
        return items;
    }

    private List<UamApprovalLogDto> loadHistory(Connection conn, UUID requestId) throws SQLException {
        List<UamApprovalLogDto> logs = new ArrayList<>();
        String sql = "SELECT id, step_order, returned_from_step, returned_to_step, actor_user_id, actor_role, "
            + "action, from_status, to_status, remarks, acted_at "
            + "FROM uam_approval_logs WHERE uam_request_id = ? ORDER BY acted_at ASC, id ASC";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setObject(1, requestId);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    logs.add(new UamApprovalLogDto(
                        rs.getString("id"),
                        rs.getInt("step_order"),
                        getNullableInt(rs, "returned_from_step"),
                        getNullableInt(rs, "returned_to_step"),
                        rs.getString("actor_user_id"),
                        rs.getString("actor_role"),
                        rs.getString("action"),
                        rs.getString("from_status"),
                        rs.getString("to_status"),
                        rs.getString("remarks"),
                        formatTimestamp(rs.getTimestamp("acted_at"))
                    ));
                }
            }
        }
        return logs;
    }

    private String upsertMatrixItems(
        Connection conn,
        UUID requestId,
        List<MatrixUpdateInput> updates,
        String actorUserId
    ) throws SQLException {
        if (updates == null || updates.isEmpty()) {
            return "Matriks diperbarui.";
        }
        String upsertSql = "INSERT INTO uam_request_items "
            + "(uam_request_id, item_type, position_short_name, role_id, role_name_snapshot, change_action, reason, created_by, updated_by) "
            + "VALUES (?, 'MATRIX_CELL', ?, ?, ?, ?, ?, ?, ?) "
            + "ON CONFLICT (uam_request_id, position_short_name, role_id) WHERE item_type = 'MATRIX_CELL' "
            + "DO UPDATE SET role_name_snapshot = EXCLUDED.role_name_snapshot, "
            + "change_action = EXCLUDED.change_action, reason = EXCLUDED.reason, "
            + "updated_by = EXCLUDED.updated_by, updated_at = NOW()";

        List<String> summaryParts = new ArrayList<>();
        try (PreparedStatement ps = conn.prepareStatement(upsertSql)) {
            for (MatrixUpdateInput item : updates) {
                String pos = item.getPositionShortName().trim();
                String roleId = item.getRoleId().trim();
                String roleName = (item.getRoleNameSnapshot() != null && !item.getRoleNameSnapshot().isBlank())
                    ? item.getRoleNameSnapshot().trim() : roleId;
                String action = Boolean.TRUE.equals(item.getGranted()) ? "GRANT" : "REVOKE";

                ps.setObject(1, requestId);
                ps.setString(2, pos);
                ps.setString(3, roleId);
                ps.setString(4, roleName);
                ps.setString(5, action);
                ps.setString(6, item.getReason());
                ps.setString(7, actorUserId);
                ps.setString(8, actorUserId);
                ps.addBatch();
                summaryParts.add(("GRANT".equals(action) ? "+ " : "- ") + pos + " -> " + roleName);
            }
            ps.executeBatch();
        }
        return String.join("; ", summaryParts);
    }

    private void promoteItemsToBaseline(
        Connection conn,
        String tenantDomain,
        String applicationId,
        UUID requestId,
        String actorUserId
    ) throws SQLException {
        String sql = "INSERT INTO position_role_matrix "
            + "(tenant_domain, application_id, position_short_name, role_id, role_name_snapshot, is_active, created_by, updated_by) "
            + "SELECT ?, ?, position_short_name, role_id, COALESCE(role_name_snapshot, role_id), "
            + "CASE WHEN change_action = 'REVOKE' THEN FALSE ELSE TRUE END, ?, ? "
            + "FROM uam_request_items "
            + "WHERE uam_request_id = ? AND item_type = 'MATRIX_CELL' AND change_action IN ('GRANT', 'REVOKE') "
            + "ON CONFLICT (tenant_domain, application_id, position_short_name, role_id) "
            + "DO UPDATE SET role_name_snapshot = EXCLUDED.role_name_snapshot, "
            + "is_active = EXCLUDED.is_active, updated_by = EXCLUDED.updated_by, updated_at = NOW()";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, tenantDomain);
            ps.setString(2, applicationId);
            ps.setString(3, actorUserId);
            ps.setString(4, actorUserId);
            ps.setObject(5, requestId);
            ps.executeUpdate();
        }
    }

    private void insertLog(
        Connection conn,
        UUID requestId,
        int stepOrder,
        Integer returnedFrom,
        Integer returnedTo,
        String actorUserId,
        String actorRole,
        String action,
        String fromStatus,
        String toStatus,
        String remarks
    ) throws SQLException {
        String sql = "INSERT INTO uam_approval_logs "
            + "(uam_request_id, step_order, returned_from_step, returned_to_step, actor_user_id, actor_role, "
            + "action, from_status, to_status, remarks, created_by, updated_by) "
            + "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setObject(1, requestId);
            ps.setInt(2, stepOrder);
            if (returnedFrom != null) {
                ps.setInt(3, returnedFrom);
                ps.setInt(4, returnedTo);
            } else {
                ps.setNull(3, Types.INTEGER);
                ps.setNull(4, Types.INTEGER);
            }
            ps.setString(5, actorUserId);
            ps.setString(6, actorRole);
            ps.setString(7, action);
            ps.setString(8, fromStatus);
            ps.setString(9, toStatus);
            ps.setString(10, remarks);
            ps.setString(11, actorUserId);
            ps.setString(12, actorUserId);
            ps.executeUpdate();
        }
    }

    private LockedRequest lockRequest(Connection conn, String tenantDomain, UUID requestId) throws SQLException {
        String sql = "SELECT request_code, application_id, pic_config_id, status, current_step_order, "
            + "total_steps, drafter_user_id, return_count "
            + "FROM uam_request WHERE tenant_domain = ? AND id = ? FOR UPDATE";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, tenantDomain);
            ps.setObject(2, requestId);
            try (ResultSet rs = ps.executeQuery()) {
                if (!rs.next()) {
                    throw ApiException.notFound("Request UAM tidak ditemukan.");
                }
                return new LockedRequest(
                    rs.getString("request_code"),
                    rs.getString("application_id"),
                    (UUID) rs.getObject("pic_config_id"),
                    rs.getString("status"),
                    rs.getInt("current_step_order"),
                    rs.getInt("total_steps"),
                    rs.getString("drafter_user_id"),
                    rs.getInt("return_count")
                );
            }
        }
    }

    private String nextRequestCode(Connection conn, String year, String period) throws SQLException {
        String prefix = "UAM-" + year + "-" + period.toUpperCase() + "-";
        try (PreparedStatement ps = conn.prepareStatement(
            "SELECT COUNT(*) FROM uam_request WHERE request_code LIKE ?"
        )) {
            ps.setString(1, prefix + "%");
            try (ResultSet rs = ps.executeQuery()) {
                int seq = (rs.next() ? rs.getInt(1) : 0) + 1;
                return prefix + String.format("%03d", seq) + "-" + UUID.randomUUID().toString().substring(0, 4).toUpperCase();
            }
        }
    }

    private static UamRequestSummaryDto mapSummary(ResultSet rs) throws SQLException {
        Date sla = rs.getDate("sla_due_date");
        return new UamRequestSummaryDto(
            rs.getString("id"),
            rs.getString("request_code"),
            rs.getString("application_id"),
            rs.getString("name"),
            rs.getString("request_type"),
            rs.getString("review_year"),
            rs.getString("review_period"),
            sla != null ? sla.toLocalDate().toString() : null,
            rs.getString("status"),
            rs.getInt("current_step_order"),
            rs.getInt("total_steps"),
            getNullableInt(rs, "returned_from_step"),
            getNullableInt(rs, "returned_to_step"),
            rs.getString("drafter_user_id"),
            rs.getInt("return_count"),
            formatTimestamp(rs.getTimestamp("created_at")),
            formatTimestamp(rs.getTimestamp("updated_at")),
            formatTimestamp(rs.getTimestamp("approved_at"))
        );
    }

    private static int bindParams(PreparedStatement ps, List<Object> params) throws SQLException {
        int idx = 1;
        for (Object p : params) {
            ps.setObject(idx++, p);
        }
        return idx;
    }

    private static Integer getNullableInt(ResultSet rs, String col) throws SQLException {
        int val = rs.getInt(col);
        return rs.wasNull() ? null : val;
    }

    private static String formatTimestamp(Timestamp ts) {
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

    @FunctionalInterface
    public interface ActiveHolderEvaluator {
        boolean canEdit(String status, int currentStep, String drafterUserId, Map<Integer, String> aoSteps, String actorUserId);
    }

    private record PicContext(UUID picConfigId, String drafterUamUserId, Map<Integer, String> aoSteps) {
    }

    private record LockedRequest(
        String requestCode, String applicationId, UUID picConfigId,
        String status, int currentStepOrder, int totalSteps,
        String drafterUserId, int returnCount
    ) {
    }

    public record LoadedUamRequest(
        UamRequestSummaryDto summary,
        String tenantDomain,
        UUID picConfigId,
        Map<Integer, String> aoSteps,
        List<UamRequestItemDto> items,
        List<UamApprovalLogDto> history
    ) {
    }
}
