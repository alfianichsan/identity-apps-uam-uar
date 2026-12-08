package id.telin.iam.uamuar.service;

import id.telin.iam.uamuar.dto.DashboardAndAuditDtos.AuditLogItemDto;
import id.telin.iam.uamuar.dto.DashboardAndAuditDtos.AuditLogListResponse;
import id.telin.iam.uamuar.dto.DashboardAndAuditDtos.DashboardApplicationsResponse;
import id.telin.iam.uamuar.dto.DashboardAndAuditDtos.DashboardRequestItemDto;
import id.telin.iam.uamuar.dto.DashboardAndAuditDtos.DashboardSummaryResponse;
import id.telin.iam.uamuar.dto.DashboardAndAuditDtos.DashboardWidgetsDto;
import id.telin.iam.uamuar.exception.ApiException;
import id.telin.iam.uamuar.repository.DashboardAndAuditRepository;
import id.telin.iam.uamuar.security.ActorContext;
import id.telin.iam.uamuar.service.UamService.ExportedCsv;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

public class DashboardAndAuditService {

    private static final Set<String> VALID_DOMAINS = Set.of("ALL", "PIC", "UAM", "UAR", "USER_APP_STATUS");
    private final DashboardAndAuditRepository repository;

    public DashboardAndAuditService() {
        this(new DashboardAndAuditRepository());
    }

    public DashboardAndAuditService(DashboardAndAuditRepository repository) {
        this.repository = repository;
    }

    public DashboardSummaryResponse getSummary(
        String year,
        String period,
        String process,
        String applicationId,
        String status,
        boolean overdueOnly,
        ActorContext actor
    ) {
        List<DashboardRequestItemDto> requests = repository.findDashboardRequests(
            actor.tenantDomain(),
            actor.userId(),
            year,
            period,
            process,
            applicationId,
            status,
            overdueOnly,
            LocalDate.now()
        );
        return buildSummary(requests, actor.userId());
    }

    public DashboardApplicationsResponse getApplications(ActorContext actor) {
        return repository.findDashboardApplications(actor.tenantDomain(), actor.userId(), LocalDate.now());
    }

    public AuditLogListResponse listAuditLogs(
        String domain,
        String applicationId,
        String actorUserId,
        String action,
        String dateFromRaw,
        String dateToRaw,
        int page,
        int limit,
        ActorContext actor
    ) {
        String normalizedDomain = (domain == null || domain.isBlank()) ? "ALL" : domain.trim().toUpperCase();
        if (!VALID_DOMAINS.contains(normalizedDomain)) {
            throw ApiException.badRequest(
                "Parameter 'domain' harus salah satu dari ALL, PIC, UAM, UAR, atau USER_APP_STATUS.",
                "domain"
            );
        }
        LocalDate dateFrom = parseOptionalDate(dateFromRaw, "dateFrom");
        LocalDate dateTo = parseOptionalDate(dateToRaw, "dateTo");
        return repository.findAuditLogs(
            actor.tenantDomain(),
            normalizedDomain,
            applicationId,
            actorUserId,
            action,
            dateFrom,
            dateTo,
            Math.max(0, page),
            Math.max(1, Math.min(100, limit))
        );
    }

    public ExportedCsv exportAuditLogsCsv(
        String domain,
        String applicationId,
        String actorUserId,
        String action,
        String dateFromRaw,
        String dateToRaw,
        ActorContext actor
    ) {
        AuditLogListResponse resp = listAuditLogs(
            domain, applicationId, actorUserId, action, dateFromRaw, dateToRaw, 0, 5000, actor
        );
        StringBuilder sb = new StringBuilder("\uFEFF");
        sb.append(csvRow("Waktu", "Domain", "Referensi", "Aplikasi", "Actor User ID", "Actor Role", "Aksi", "Catatan"));
        for (AuditLogItemDto item : resp.items()) {
            sb.append(csvRow(
                item.actedAt(),
                item.domain(),
                item.referenceCode(),
                item.applicationId(),
                item.actorUserId(),
                item.actorRole(),
                item.action(),
                item.remarks()
            ));
        }
        return new ExportedCsv("iam-uam-uar-audit-logs.csv", sb.toString());
    }

    public static boolean isOverdue(String status, LocalDate dueDate, LocalDate today) {
        return dueDate != null && !"Approved".equals(status) && dueDate.isBefore(today);
    }

    public static DashboardSummaryResponse buildSummary(List<DashboardRequestItemDto> requests, String actorUserId) {
        int myUam = 0;
        int uamPending = 0;
        int myUar = 0;
        int uarPending = 0;
        int draft = 0;
        int returned = 0;
        int approved = 0;
        int overdue = 0;

        for (DashboardRequestItemDto r : requests) {
            boolean isMine = actorUserId != null && actorUserId.equals(r.drafterUserId());
            if ("UAM".equals(r.process())) {
                if (isMine) {
                    myUam++;
                }
                if (r.pendingMyApproval()) {
                    uamPending++;
                }
            } else {
                if (isMine) {
                    myUar++;
                }
                if (r.pendingMyApproval()) {
                    uarPending++;
                }
            }

            if ("Draft".equals(r.status())) {
                draft++;
            } else if ("Returned".equals(r.status())) {
                returned++;
            } else if ("Approved".equals(r.status())) {
                approved++;
            }
            if (r.overdue()) {
                overdue++;
            }
        }

        int total = requests.size();
        int completionPercent = total == 0 ? 0 : (int) Math.round((approved * 100.0) / total);
        DashboardWidgetsDto widgets = new DashboardWidgetsDto(
            myUam, uamPending, myUar, uarPending, draft, returned, approved, overdue
        );
        return new DashboardSummaryResponse(widgets, completionPercent, total, requests);
    }

    private static LocalDate parseOptionalDate(String raw, String field) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        try {
            return LocalDate.parse(raw.trim());
        } catch (DateTimeParseException ex) {
            throw ApiException.badRequest(field + " harus berformat YYYY-MM-DD.", field);
        }
    }

    private static String csvRow(String... cells) {
        List<String> escaped = new ArrayList<>(cells.length);
        for (String c : cells) {
            escaped.add(UamService.sanitizeCsvCell(c));
        }
        return String.join(",", escaped) + "\r\n";
    }
}
