package id.telin.iam.uamuar.repository;

import id.telin.iam.uamuar.config.DataSourceProvider;
import id.telin.iam.uamuar.dto.DashboardAndAuditDtos.AuditLogItemDto;
import id.telin.iam.uamuar.dto.DashboardAndAuditDtos.AuditLogListResponse;
import id.telin.iam.uamuar.dto.DashboardAndAuditDtos.DashboardApplicationDto;
import id.telin.iam.uamuar.dto.DashboardAndAuditDtos.DashboardApplicationsResponse;
import id.telin.iam.uamuar.dto.DashboardAndAuditDtos.DashboardRequestItemDto;
import id.telin.iam.uamuar.exception.ApiException;
import id.telin.iam.uamuar.service.DashboardAndAuditService;

import java.sql.Connection;
import java.sql.Date;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public class DashboardAndAuditRepository {

    public List<DashboardRequestItemDto> findDashboardRequests(
        String tenantDomain,
        String actorUserId,
        String year,
        String period,
        String process,
        String applicationId,
        String status,
        boolean overdueOnly,
        LocalDate today
    ) {
        List<DashboardRequestItemDto> rows = new ArrayList<>();
        boolean includeUam = process == null || process.isBlank() || "ALL".equalsIgnoreCase(process) || "UAM".equalsIgnoreCase(process);
        boolean includeUar = process == null || process.isBlank() || "ALL".equalsIgnoreCase(process) || "UAR".equalsIgnoreCase(process);

        try (Connection conn = DataSourceProvider.getConnection()) {
            if (includeUam) {
                loadUamRows(conn, tenantDomain, actorUserId, year, period, applicationId, status, today, rows);
            }
            if (includeUar) {
                loadUarRows(conn, tenantDomain, actorUserId, year, period, applicationId, status, today, rows);
            }
        } catch (SQLException ex) {
            throw ApiException.internal("Gagal membaca ringkasan dashboard: " + ex.getMessage());
        }

        if (overdueOnly) {
            rows.removeIf(item -> !item.overdue());
        }
        rows.sort((a, b) -> {
            String ta = a.updatedAt() != null ? a.updatedAt() : "";
            String tb = b.updatedAt() != null ? b.updatedAt() : "";
            return tb.compareTo(ta);
        });
        return rows;
    }

    public DashboardApplicationsResponse findDashboardApplications(String tenantDomain, String actorUserId, LocalDate today) {
        try (Connection conn = DataSourceProvider.getConnection()) {
            Map<UUID, List<String>> actorStepRoles = new LinkedHashMap<>();
            String stepSql = "SELECT s.pic_config_id, s.workflow_type, s.step_order "
                + "FROM pic_approval_steps s "
                + "JOIN application_pic_config c ON c.id = s.pic_config_id "
                + "WHERE c.tenant_domain = ? AND s.approver_user_id = ? "
                + "ORDER BY s.workflow_type ASC, s.step_order ASC";
            try (PreparedStatement ps = conn.prepareStatement(stepSql)) {
                ps.setString(1, tenantDomain);
                ps.setString(2, actorUserId);
                try (ResultSet rs = ps.executeQuery()) {
                    while (rs.next()) {
                        UUID cfgId = (UUID) rs.getObject("pic_config_id");
                        String roleTag = rs.getString("workflow_type") + "_STEP_" + rs.getInt("step_order");
                        actorStepRoles.computeIfAbsent(cfgId, k -> new ArrayList<>()).add(roleTag);
                    }
                }
            }

            List<DashboardRequestItemDto> allRequests = findDashboardRequests(
                tenantDomain, actorUserId, null, null, "ALL", null, null, false, today
            );
            Map<String, List<DashboardRequestItemDto>> reqByApp = new LinkedHashMap<>();
            for (DashboardRequestItemDto r : allRequests) {
                reqByApp.computeIfAbsent(r.applicationId(), k -> new ArrayList<>()).add(r);
            }

            List<DashboardApplicationDto> apps = new ArrayList<>();
            String cfgSql = "SELECT id, application_id, drafter_uam_user_id, drafter_uar_user_id, "
                + "uam_period_type, uar_period_type "
                + "FROM application_pic_config WHERE tenant_domain = ? ORDER BY application_id ASC";
            try (PreparedStatement ps = conn.prepareStatement(cfgSql)) {
                ps.setString(1, tenantDomain);
                try (ResultSet rs = ps.executeQuery()) {
                    while (rs.next()) {
                        UUID cfgId = (UUID) rs.getObject("id");
                        String appId = rs.getString("application_id");
                        List<String> roles = new ArrayList<>();
                        if (actorUserId.equals(rs.getString("drafter_uam_user_id"))) {
                            roles.add("DRAFTER_UAM");
                        }
                        if (actorUserId.equals(rs.getString("drafter_uar_user_id"))) {
                            roles.add("DRAFTER_UAR");
                        }
                        roles.addAll(actorStepRoles.getOrDefault(cfgId, List.of()));

                        List<DashboardRequestItemDto> appReqs = reqByApp.getOrDefault(appId, List.of());
                        int uamTotal = 0;
                        int uarTotal = 0;
                        int pendingApprovals = 0;
                        int overdueCount = 0;
                        for (DashboardRequestItemDto req : appReqs) {
                            if ("UAM".equals(req.process())) {
                                uamTotal++;
                            } else {
                                uarTotal++;
                            }
                            if (req.pendingMyApproval()) {
                                pendingApprovals++;
                            }
                            if (req.overdue()) {
                                overdueCount++;
                            }
                        }

                        apps.add(new DashboardApplicationDto(
                            appId,
                            rs.getString("uam_period_type"),
                            rs.getString("uar_period_type"),
                            uamTotal,
                            uarTotal,
                            pendingApprovals,
                            overdueCount,
                            roles
                        ));
                    }
                }
            }
            return new DashboardApplicationsResponse(apps.size(), apps);
        } catch (SQLException ex) {
            throw ApiException.internal("Gagal membaca ringkasan aplikasi dashboard: " + ex.getMessage());
        }
    }

    public AuditLogListResponse findAuditLogs(
        String tenantDomain,
        String domain,
        String applicationId,
        String actorUserId,
        String action,
        LocalDate dateFrom,
        LocalDate dateTo,
        int page,
        int limit
    ) {
        String unionSql = "("
            + "SELECT l.id::text AS id, 'PIC' AS domain, c.application_id AS reference_code, "
            + "c.application_id AS application_id, l.changed_by_user_id AS actor_user_id, 'ADMIN' AS actor_role, "
            + "'UPDATE_PIC' AS action, 'Pembaruan konfigurasi PIC' AS remarks, "
            + "l.changed_at AS acted_at "
            + "FROM pic_config_audit_logs l "
            + "JOIN application_pic_config c ON c.id = l.pic_config_id "
            + "WHERE c.tenant_domain = ? "
            + "UNION ALL "
            + "SELECT l.id::text AS id, 'UAM' AS domain, r.request_code AS reference_code, "
            + "r.application_id AS application_id, l.actor_user_id AS actor_user_id, l.actor_role AS actor_role, "
            + "l.action AS action, l.remarks AS remarks, l.acted_at AS acted_at "
            + "FROM uam_approval_logs l "
            + "JOIN uam_request r ON r.id = l.uam_request_id "
            + "WHERE r.tenant_domain = ? "
            + "UNION ALL "
            + "SELECT l.id::text AS id, 'UAR' AS domain, c.campaign_code AS reference_code, "
            + "c.application_id AS application_id, l.actor_user_id AS actor_user_id, l.actor_role AS actor_role, "
            + "l.action AS action, l.remarks AS remarks, l.acted_at AS acted_at "
            + "FROM uar_approval_logs l "
            + "JOIN uar_campaign c ON c.id = l.uar_campaign_id "
            + "WHERE c.tenant_domain = ? "
            + "UNION ALL "
            + "SELECT s.id::text AS id, 'USER_APP_STATUS' AS domain, s.target_user_id AS reference_code, "
            + "s.application_id AS application_id, s.changed_by_user_id AS actor_user_id, 'BPO' AS actor_role, "
            + "(s.previous_status || '_TO_' || s.new_status) AS action, s.reason AS remarks, s.changed_at AS acted_at "
            + "FROM user_application_status_logs s "
            + "WHERE s.tenant_domain = ? "
            + ") logs";

        List<Object> params = new ArrayList<>();
        params.add(tenantDomain);
        params.add(tenantDomain);
        params.add(tenantDomain);
        params.add(tenantDomain);

        StringBuilder where = new StringBuilder(" WHERE 1=1 ");
        if (domain != null && !domain.isBlank() && !"ALL".equalsIgnoreCase(domain)) {
            where.append("AND logs.domain = ? ");
            params.add(domain.trim().toUpperCase());
        }
        if (applicationId != null && !applicationId.isBlank()) {
            where.append("AND logs.application_id = ? ");
            params.add(applicationId.trim());
        }
        if (actorUserId != null && !actorUserId.isBlank()) {
            where.append("AND logs.actor_user_id = ? ");
            params.add(actorUserId.trim());
        }
        if (action != null && !action.isBlank()) {
            where.append("AND logs.action ILIKE ? ");
            params.add("%" + action.trim() + "%");
        }
        if (dateFrom != null) {
            where.append("AND logs.acted_at >= ? ");
            params.add(Timestamp.valueOf(dateFrom.atStartOfDay()));
        }
        if (dateTo != null) {
            where.append("AND logs.acted_at < ? ");
            params.add(Timestamp.valueOf(dateTo.plusDays(1).atStartOfDay()));
        }

        try (Connection conn = DataSourceProvider.getConnection()) {
            int total;
            try (PreparedStatement countPs = conn.prepareStatement("SELECT COUNT(*) FROM " + unionSql + where)) {
                bindParams(countPs, params);
                try (ResultSet rs = countPs.executeQuery()) {
                    total = rs.next() ? rs.getInt(1) : 0;
                }
            }

            String dataSql = "SELECT id, domain, reference_code, application_id, actor_user_id, actor_role, "
                + "action, remarks, acted_at FROM " + unionSql + where
                + "ORDER BY logs.acted_at DESC LIMIT ? OFFSET ?";
            List<AuditLogItemDto> items = new ArrayList<>();
            try (PreparedStatement ps = conn.prepareStatement(dataSql)) {
                int idx = bindParams(ps, params);
                ps.setInt(idx++, limit);
                ps.setInt(idx, page * limit);
                try (ResultSet rs = ps.executeQuery()) {
                    while (rs.next()) {
                        items.add(new AuditLogItemDto(
                            rs.getString("id"),
                            rs.getString("domain"),
                            rs.getString("reference_code"),
                            rs.getString("application_id"),
                            rs.getString("actor_user_id"),
                            rs.getString("actor_role"),
                            rs.getString("action"),
                            rs.getString("remarks"),
                            toIso(rs.getTimestamp("acted_at"))
                        ));
                    }
                }
            }
            return new AuditLogListResponse(total, page, limit, items);
        } catch (SQLException ex) {
            throw ApiException.internal("Gagal membaca audit logs terpadu: " + ex.getMessage());
        }
    }

    private void loadUamRows(
        Connection conn,
        String tenantDomain,
        String actorUserId,
        String year,
        String period,
        String applicationId,
        String status,
        LocalDate today,
        List<DashboardRequestItemDto> out
    ) throws SQLException {
        StringBuilder sql = new StringBuilder(
            "SELECT r.id, r.request_code, r.name, r.application_id, r.review_year, r.review_period, "
                + "r.status, r.due_date, r.sla_due_date, r.current_step_order, r.total_steps, "
                + "r.drafter_user_id, r.updated_at, "
                + "EXISTS (SELECT 1 FROM pic_approval_steps s "
                + "        WHERE s.pic_config_id = r.pic_config_id AND s.workflow_type = 'AO' "
                + "          AND s.step_order = r.current_step_order AND s.approver_user_id = ? "
                + "          AND r.status IN ('Pending', 'Returned') AND r.current_step_order >= 1) AS pending_my_approval "
                + "FROM uam_request r WHERE r.tenant_domain = ? "
        );
        List<Object> params = new ArrayList<>();
        params.add(actorUserId);
        params.add(tenantDomain);
        appendCommonFilters(sql, params, "r", year, period, applicationId, status);

        try (PreparedStatement ps = conn.prepareStatement(sql.toString())) {
            bindParams(ps, params);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    Date due = rs.getDate("due_date");
                    Date sla = rs.getDate("sla_due_date");
                    LocalDate effectiveDue = due != null ? due.toLocalDate() : (sla != null ? sla.toLocalDate() : null);
                    String st = rs.getString("status");
                    out.add(new DashboardRequestItemDto(
                        rs.getObject("id").toString(),
                        rs.getString("request_code"),
                        rs.getString("name"),
                        rs.getString("application_id"),
                        "UAM",
                        rs.getString("review_year"),
                        rs.getString("review_period"),
                        st,
                        effectiveDue != null ? effectiveDue.toString() : null,
                        sla != null ? sla.toLocalDate().toString() : null,
                        DashboardAndAuditService.isOverdue(st, effectiveDue, today),
                        rs.getInt("current_step_order"),
                        rs.getInt("total_steps"),
                        rs.getString("drafter_user_id"),
                        rs.getBoolean("pending_my_approval"),
                        toIso(rs.getTimestamp("updated_at"))
                    ));
                }
            }
        }
    }

    private void loadUarRows(
        Connection conn,
        String tenantDomain,
        String actorUserId,
        String year,
        String period,
        String applicationId,
        String status,
        LocalDate today,
        List<DashboardRequestItemDto> out
    ) throws SQLException {
        StringBuilder sql = new StringBuilder(
            "SELECT c.id, c.campaign_code, c.name, c.application_id, c.review_year, c.review_period, "
                + "c.status, c.due_date, c.sla_due_date, c.total_bpo_steps, c.drafter_user_id, c.updated_at, "
                + "EXISTS (SELECT 1 FROM uar_review_item i "
                + "        JOIN pic_approval_steps s ON s.pic_config_id = c.pic_config_id "
                + "          AND s.workflow_type = 'BPO' AND s.step_order = i.current_bpo_step "
                + "        WHERE i.uar_campaign_id = c.id AND i.status IN ('Pending', 'Returned') "
                + "          AND i.current_bpo_step >= 1 AND s.approver_user_id = ?) AS pending_my_approval "
                + "FROM uar_campaign c WHERE c.tenant_domain = ? "
        );
        List<Object> params = new ArrayList<>();
        params.add(actorUserId);
        params.add(tenantDomain);
        appendCommonFilters(sql, params, "c", year, period, applicationId, status);

        try (PreparedStatement ps = conn.prepareStatement(sql.toString())) {
            bindParams(ps, params);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    Date due = rs.getDate("due_date");
                    Date sla = rs.getDate("sla_due_date");
                    LocalDate effectiveDue = due != null ? due.toLocalDate() : (sla != null ? sla.toLocalDate() : null);
                    String st = rs.getString("status");
                    int stepDisplay = "Approved".equals(st) ? rs.getInt("total_bpo_steps")
                        : ("Draft".equals(st) ? 0 : 1);
                    out.add(new DashboardRequestItemDto(
                        rs.getObject("id").toString(),
                        rs.getString("campaign_code"),
                        rs.getString("name"),
                        rs.getString("application_id"),
                        "UAR",
                        rs.getString("review_year"),
                        rs.getString("review_period"),
                        st,
                        effectiveDue != null ? effectiveDue.toString() : null,
                        sla != null ? sla.toLocalDate().toString() : null,
                        DashboardAndAuditService.isOverdue(st, effectiveDue, today),
                        stepDisplay,
                        rs.getInt("total_bpo_steps"),
                        rs.getString("drafter_user_id"),
                        rs.getBoolean("pending_my_approval"),
                        toIso(rs.getTimestamp("updated_at"))
                    ));
                }
            }
        }
    }

    private static void appendCommonFilters(
        StringBuilder sql,
        List<Object> params,
        String alias,
        String year,
        String period,
        String applicationId,
        String status
    ) {
        if (year != null && !year.isBlank()) {
            sql.append("AND ").append(alias).append(".review_year = ? ");
            params.add(year.trim());
        }
        if (period != null && !period.isBlank()) {
            sql.append("AND ").append(alias).append(".review_period = ? ");
            params.add(period.trim().toUpperCase());
        }
        if (applicationId != null && !applicationId.isBlank()) {
            sql.append("AND ").append(alias).append(".application_id = ? ");
            params.add(applicationId.trim());
        }
        if (status != null && !status.isBlank() && !"All".equalsIgnoreCase(status)) {
            sql.append("AND ").append(alias).append(".status = ? ");
            params.add(status.trim());
        }
    }

    private static int bindParams(PreparedStatement ps, List<Object> params) throws SQLException {
        int idx = 1;
        for (Object p : params) {
            ps.setObject(idx++, p);
        }
        return idx;
    }

    private static String toIso(Timestamp ts) {
        return ts != null ? ts.toInstant().toString() : null;
    }
}
