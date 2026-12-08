package id.telin.iam.uamuar.repository;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import id.telin.iam.uamuar.config.DataSourceProvider;
import id.telin.iam.uamuar.dto.ApplicationPicDto;
import id.telin.iam.uamuar.dto.ApplicationPicDto.ApprovalStepDto;
import id.telin.iam.uamuar.dto.ApplicationPicDto.PermissionsDto;
import id.telin.iam.uamuar.dto.PicHistoryResponse;
import id.telin.iam.uamuar.dto.PicHistoryResponse.ChangedByDto;
import id.telin.iam.uamuar.dto.PicHistoryResponse.PicHistoryItemDto;
import id.telin.iam.uamuar.exception.ApiException;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

public class ApplicationPicRepository {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final TypeReference<Map<String, Object>> MAP_TYPE = new TypeReference<>() { };

    public List<ApplicationPicDto> findAllByTenant(String tenantDomain) {
        String configSql = "SELECT id, application_id, tenant_domain, drafter_uam_user_id, drafter_uar_user_id, "
            + "uam_period_type, uar_period_type, version "
            + "FROM application_pic_config "
            + "WHERE tenant_domain = ? "
            + "ORDER BY updated_at DESC, application_id ASC";
        String stepsSql = "SELECT s.pic_config_id, s.id, s.workflow_type, s.step_order, s.approver_user_id "
            + "FROM pic_approval_steps s "
            + "JOIN application_pic_config c ON c.id = s.pic_config_id "
            + "WHERE c.tenant_domain = ? "
            + "ORDER BY s.pic_config_id, s.workflow_type, s.step_order ASC";

        try (Connection conn = DataSourceProvider.getConnection()) {
            Map<UUID, List<ApprovalStepDto>> aoByConfig = new LinkedHashMap<>();
            Map<UUID, List<ApprovalStepDto>> bpoByConfig = new LinkedHashMap<>();

            try (PreparedStatement ps = conn.prepareStatement(stepsSql)) {
                ps.setString(1, tenantDomain);
                try (ResultSet rs = ps.executeQuery()) {
                    while (rs.next()) {
                        UUID cfgId = (UUID) rs.getObject("pic_config_id");
                        ApprovalStepDto step = new ApprovalStepDto(
                            rs.getObject("id").toString(),
                            rs.getInt("step_order"),
                            rs.getString("approver_user_id")
                        );
                        String workflowType = rs.getString("workflow_type");
                        if ("AO".equals(workflowType)) {
                            aoByConfig.computeIfAbsent(cfgId, k -> new ArrayList<>()).add(step);
                        } else if ("BPO".equals(workflowType)) {
                            bpoByConfig.computeIfAbsent(cfgId, k -> new ArrayList<>()).add(step);
                        }
                    }
                }
            }

            List<ApplicationPicDto> result = new ArrayList<>();
            try (PreparedStatement ps = conn.prepareStatement(configSql)) {
                ps.setString(1, tenantDomain);
                try (ResultSet rs = ps.executeQuery()) {
                    while (rs.next()) {
                        UUID cfgId = (UUID) rs.getObject("id");
                        result.add(new ApplicationPicDto(
                            rs.getString("application_id"),
                            rs.getString("tenant_domain"),
                            rs.getInt("version"),
                            new PermissionsDto(true, true),
                            rs.getString("drafter_uam_user_id"),
                            rs.getString("drafter_uar_user_id"),
                            rs.getString("uam_period_type"),
                            rs.getString("uar_period_type"),
                            aoByConfig.getOrDefault(cfgId, Collections.emptyList()),
                            bpoByConfig.getOrDefault(cfgId, Collections.emptyList())
                        ));
                    }
                }
            }
            return result;
        } catch (SQLException ex) {
            throw ApiException.internal("Gagal membaca daftar konfigurasi PIC aplikasi: " + ex.getMessage());
        }
    }

    public Optional<ApplicationPicDto> findByApplicationId(String tenantDomain, String applicationId) {
        String configSql = "SELECT id, application_id, tenant_domain, drafter_uam_user_id, drafter_uar_user_id, "
            + "uam_period_type, uar_period_type, version "
            + "FROM application_pic_config "
            + "WHERE tenant_domain = ? AND application_id = ?";

        try (Connection conn = DataSourceProvider.getConnection();
             PreparedStatement ps = conn.prepareStatement(configSql)) {
            ps.setString(1, tenantDomain);
            ps.setString(2, applicationId);
            try (ResultSet rs = ps.executeQuery()) {
                if (!rs.next()) {
                    return Optional.empty();
                }
                UUID configId = (UUID) rs.getObject("id");
                List<ApprovalStepDto> aoSteps = new ArrayList<>();
                List<ApprovalStepDto> bpoSteps = new ArrayList<>();
                loadSteps(conn, configId, aoSteps, bpoSteps);

                return Optional.of(new ApplicationPicDto(
                    rs.getString("application_id"),
                    rs.getString("tenant_domain"),
                    rs.getInt("version"),
                    new PermissionsDto(true, true),
                    rs.getString("drafter_uam_user_id"),
                    rs.getString("drafter_uar_user_id"),
                    rs.getString("uam_period_type"),
                    rs.getString("uar_period_type"),
                    aoSteps,
                    bpoSteps
                ));
            }
        } catch (SQLException ex) {
            throw ApiException.internal("Gagal membaca konfigurasi PIC aplikasi: " + ex.getMessage());
        }
    }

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
        try (Connection conn = DataSourceProvider.getConnection()) {
            boolean previousAutoCommit = conn.getAutoCommit();
            conn.setAutoCommit(false);
            try {
                ApplicationPicDto saved = executeSaveTx(
                    conn, tenantDomain, applicationId, expectedVersion,
                    drafterUam, drafterUar, uamPeriodType, uarPeriodType,
                    aoUserIds, bpoUserIds, actorUserId
                );
                conn.commit();
                return saved;
            } catch (RuntimeException | SQLException ex) {
                try {
                    conn.rollback();
                } catch (SQLException ignored) {
                    // Preserve original cause
                }
                if (ex instanceof ApiException apiEx) {
                    throw apiEx;
                }
                if (ex instanceof SQLException sqlEx && "23505".equals(sqlEx.getSQLState())) {
                    throw ApiException.conflict("CONFLICT", "Terjadi konflik data konfigurasi PIC.", null);
                }
                throw ApiException.internal("Gagal menyimpan konfigurasi PIC aplikasi: " + ex.getMessage());
            } finally {
                try {
                    conn.setAutoCommit(previousAutoCommit);
                } catch (SQLException ignored) {
                    // Connection closing
                }
            }
        } catch (SQLException ex) {
            throw ApiException.internal("Gagal membuka transaksi database: " + ex.getMessage());
        }
    }

    public PicHistoryResponse findHistory(String tenantDomain, String applicationId, int page, int limit) {
        String countSql = "SELECT COUNT(*) FROM pic_config_audit_logs l "
            + "JOIN application_pic_config c ON c.id = l.pic_config_id "
            + "WHERE c.tenant_domain = ? AND c.application_id = ?";
        String listSql = "SELECT l.id, l.changed_at, l.changed_by_user_id, l.old_snapshot, l.new_snapshot "
            + "FROM pic_config_audit_logs l "
            + "JOIN application_pic_config c ON c.id = l.pic_config_id "
            + "WHERE c.tenant_domain = ? AND c.application_id = ? "
            + "ORDER BY l.changed_at DESC, l.id DESC LIMIT ? OFFSET ?";

        try (Connection conn = DataSourceProvider.getConnection()) {
            int total = 0;
            try (PreparedStatement countPs = conn.prepareStatement(countSql)) {
                countPs.setString(1, tenantDomain);
                countPs.setString(2, applicationId);
                try (ResultSet rs = countPs.executeQuery()) {
                    if (rs.next()) {
                        total = rs.getInt(1);
                    }
                }
            }

            List<PicHistoryItemDto> items = new ArrayList<>();
            if (total > 0) {
                try (PreparedStatement listPs = conn.prepareStatement(listSql)) {
                    listPs.setString(1, tenantDomain);
                    listPs.setString(2, applicationId);
                    listPs.setInt(3, limit);
                    listPs.setInt(4, page * limit);
                    try (ResultSet rs = listPs.executeQuery()) {
                        while (rs.next()) {
                            String changedBy = rs.getString("changed_by_user_id");
                            Timestamp ts = rs.getTimestamp("changed_at");
                            items.add(new PicHistoryItemDto(
                                rs.getString("id"),
                                ts != null ? ts.toInstant().toString() : null,
                                new ChangedByDto(changedBy, changedBy),
                                parseJson(rs.getString("old_snapshot")),
                                parseJson(rs.getString("new_snapshot"))
                            ));
                        }
                    }
                }
            }

            return new PicHistoryResponse(total, page, limit, items);
        } catch (SQLException ex) {
            throw ApiException.internal("Gagal membaca riwayat perubahan PIC: " + ex.getMessage());
        }
    }

    private ApplicationPicDto executeSaveTx(
        Connection conn,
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
    ) throws SQLException {
        String lockSql = "SELECT id, drafter_uam_user_id, drafter_uar_user_id, uam_period_type, uar_period_type, version "
            + "FROM application_pic_config "
            + "WHERE tenant_domain = ? AND application_id = ? FOR UPDATE";

        UUID configId = null;
        int newVersion;
        Map<String, Object> oldSnapshot = Collections.emptyMap();

        try (PreparedStatement lockPs = conn.prepareStatement(lockSql)) {
            lockPs.setString(1, tenantDomain);
            lockPs.setString(2, applicationId);
            try (ResultSet rs = lockPs.executeQuery()) {
                if (rs.next()) {
                    configId = (UUID) rs.getObject("id");
                    int currentVersion = rs.getInt("version");
                    if (expectedVersion == null || expectedVersion != currentVersion) {
                        throw ApiException.conflict(
                            "VERSION_CONFLICT",
                            "Konfigurasi PIC telah diubah oleh pengguna lain (versi saat ini: " + currentVersion + ").",
                            "version"
                        );
                    }
                    List<ApprovalStepDto> oldAo = new ArrayList<>();
                    List<ApprovalStepDto> oldBpo = new ArrayList<>();
                    loadSteps(conn, configId, oldAo, oldBpo);
                    oldSnapshot = buildSnapshot(
                        rs.getString("drafter_uam_user_id"),
                        rs.getString("drafter_uar_user_id"),
                        rs.getString("uam_period_type"),
                        rs.getString("uar_period_type"),
                        oldAo,
                        oldBpo
                    );
                    newVersion = currentVersion + 1;
                } else {
                    if (expectedVersion != null && expectedVersion != 0) {
                        throw ApiException.conflict(
                            "VERSION_CONFLICT",
                            "Konfigurasi PIC belum ada; gunakan version 0 untuk inisialisasi pertama.",
                            "version"
                        );
                    }
                    newVersion = 1;
                }
            }
        }

        if (configId == null) {
            String insertSql = "INSERT INTO application_pic_config "
                + "(tenant_domain, application_id, drafter_uam_user_id, drafter_uar_user_id, "
                + "uam_period_type, uar_period_type, version, created_by, updated_by) "
                + "VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?) RETURNING id";
            try (PreparedStatement insPs = conn.prepareStatement(insertSql)) {
                insPs.setString(1, tenantDomain);
                insPs.setString(2, applicationId);
                insPs.setString(3, drafterUam);
                insPs.setString(4, drafterUar);
                insPs.setString(5, uamPeriodType);
                insPs.setString(6, uarPeriodType);
                insPs.setString(7, actorUserId);
                insPs.setString(8, actorUserId);
                try (ResultSet rs = insPs.executeQuery()) {
                    if (rs.next()) {
                        configId = (UUID) rs.getObject("id");
                    }
                }
            }
        } else {
            String updateSql = "UPDATE application_pic_config "
                + "SET drafter_uam_user_id = ?, drafter_uar_user_id = ?, "
                + "uam_period_type = ?, uar_period_type = ?, version = ?, "
                + "updated_by = ?, updated_at = NOW() "
                + "WHERE id = ? AND version = ?";
            try (PreparedStatement updPs = conn.prepareStatement(updateSql)) {
                updPs.setString(1, drafterUam);
                updPs.setString(2, drafterUar);
                updPs.setString(3, uamPeriodType);
                updPs.setString(4, uarPeriodType);
                updPs.setInt(5, newVersion);
                updPs.setString(6, actorUserId);
                updPs.setObject(7, configId);
                updPs.setInt(8, newVersion - 1);
                if (updPs.executeUpdate() != 1) {
                    throw ApiException.conflict("VERSION_CONFLICT", "Versi konfigurasi PIC usang.", "version");
                }
            }
            try (PreparedStatement delPs = conn.prepareStatement(
                "DELETE FROM pic_approval_steps WHERE pic_config_id = ?"
            )) {
                delPs.setObject(1, configId);
                delPs.executeUpdate();
            }
        }

        List<ApprovalStepDto> savedAo = insertSteps(conn, configId, "AO", aoUserIds, actorUserId);
        List<ApprovalStepDto> savedBpo = insertSteps(conn, configId, "BPO", bpoUserIds, actorUserId);

        Map<String, Object> newSnapshot = buildSnapshot(
            drafterUam, drafterUar, uamPeriodType, uarPeriodType, savedAo, savedBpo
        );

        String auditSql = "INSERT INTO pic_config_audit_logs "
            + "(pic_config_id, changed_by_user_id, old_snapshot, new_snapshot, created_by, updated_by) "
            + "VALUES (?, ?, ?::jsonb, ?::jsonb, ?, ?)";
        try (PreparedStatement auditPs = conn.prepareStatement(auditSql)) {
            auditPs.setObject(1, configId);
            auditPs.setString(2, actorUserId);
            auditPs.setString(3, toJson(oldSnapshot));
            auditPs.setString(4, toJson(newSnapshot));
            auditPs.setString(5, actorUserId);
            auditPs.setString(6, actorUserId);
            auditPs.executeUpdate();
        }

        return new ApplicationPicDto(
            applicationId,
            tenantDomain,
            newVersion,
            new PermissionsDto(true, true),
            drafterUam,
            drafterUar,
            uamPeriodType,
            uarPeriodType,
            savedAo,
            savedBpo
        );
    }

    private void loadSteps(
        Connection conn,
        UUID configId,
        List<ApprovalStepDto> aoSteps,
        List<ApprovalStepDto> bpoSteps
    ) throws SQLException {
        String stepSql = "SELECT id, workflow_type, step_order, approver_user_id "
            + "FROM pic_approval_steps WHERE pic_config_id = ? "
            + "ORDER BY workflow_type ASC, step_order ASC";
        try (PreparedStatement ps = conn.prepareStatement(stepSql)) {
            ps.setObject(1, configId);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    ApprovalStepDto dto = new ApprovalStepDto(
                        rs.getString("id"),
                        rs.getInt("step_order"),
                        rs.getString("approver_user_id")
                    );
                    if ("AO".equals(rs.getString("workflow_type"))) {
                        aoSteps.add(dto);
                    } else {
                        bpoSteps.add(dto);
                    }
                }
            }
        }
    }

    private List<ApprovalStepDto> insertSteps(
        Connection conn,
        UUID configId,
        String workflowType,
        List<String> userIds,
        String actorUserId
    ) throws SQLException {
        List<ApprovalStepDto> inserted = new ArrayList<>();
        String sql = "INSERT INTO pic_approval_steps "
            + "(pic_config_id, workflow_type, step_order, approver_user_id, created_by, updated_by) "
            + "VALUES (?, ?, ?, ?, ?, ?) RETURNING id";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            for (int i = 0; i < userIds.size(); i++) {
                int stepOrder = i + 1;
                String userId = userIds.get(i);
                ps.setObject(1, configId);
                ps.setString(2, workflowType);
                ps.setInt(3, stepOrder);
                ps.setString(4, userId);
                ps.setString(5, actorUserId);
                ps.setString(6, actorUserId);
                try (ResultSet rs = ps.executeQuery()) {
                    if (rs.next()) {
                        inserted.add(new ApprovalStepDto(rs.getString("id"), stepOrder, userId));
                    }
                }
            }
        }
        return inserted;
    }

    private static Map<String, Object> buildSnapshot(
        String drafterUam,
        String drafterUar,
        String uamPeriodType,
        String uarPeriodType,
        List<ApprovalStepDto> aoSteps,
        List<ApprovalStepDto> bpoSteps
    ) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("drafterUAM", drafterUam);
        map.put("drafterUAR", drafterUar);
        map.put("uamPeriodType", uamPeriodType);
        map.put("uarPeriodType", uarPeriodType);
        map.put("aoSteps", aoSteps.stream()
            .map(s -> Map.of("stepOrder", s.stepOrder(), "userId", s.userId()))
            .toList());
        map.put("bpoSteps", bpoSteps.stream()
            .map(s -> Map.of("stepOrder", s.stepOrder(), "userId", s.userId()))
            .toList());
        return map;
    }

    private static String toJson(Map<String, Object> value) {
        try {
            return MAPPER.writeValueAsString(value != null ? value : Collections.emptyMap());
        } catch (Exception ex) {
            throw ApiException.internal("Gagal serialisasi audit snapshot JSON.");
        }
    }

    private static Map<String, Object> parseJson(String raw) {
        if (raw == null || raw.isBlank()) {
            return Collections.emptyMap();
        }
        try {
            return MAPPER.readValue(raw, MAP_TYPE);
        } catch (Exception ex) {
            return Collections.emptyMap();
        }
    }
}
