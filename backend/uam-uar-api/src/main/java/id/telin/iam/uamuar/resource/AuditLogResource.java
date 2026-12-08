package id.telin.iam.uamuar.resource;

import id.telin.iam.uamuar.dto.DashboardAndAuditDtos.AuditLogListResponse;
import id.telin.iam.uamuar.security.ActorContext;
import id.telin.iam.uamuar.security.ActorContextResolver;
import id.telin.iam.uamuar.service.DashboardAndAuditService;
import id.telin.iam.uamuar.service.UamService.ExportedCsv;

import javax.servlet.http.HttpServletRequest;
import javax.ws.rs.Consumes;
import javax.ws.rs.DefaultValue;
import javax.ws.rs.GET;
import javax.ws.rs.Path;
import javax.ws.rs.Produces;
import javax.ws.rs.QueryParam;
import javax.ws.rs.core.Context;
import javax.ws.rs.core.MediaType;
import javax.ws.rs.core.Response;

@Path("/audit-logs")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class AuditLogResource {

    private final DashboardAndAuditService service = new DashboardAndAuditService();

    @GET
    public Response listAuditLogs(
        @QueryParam("domain") @DefaultValue("ALL") String domain,
        @QueryParam("applicationId") String applicationId,
        @QueryParam("actorUserId") String actorUserId,
        @QueryParam("action") String action,
        @QueryParam("dateFrom") String dateFrom,
        @QueryParam("dateTo") String dateTo,
        @QueryParam("page") @DefaultValue("0") int page,
        @QueryParam("limit") @DefaultValue("20") int limit,
        @QueryParam("format") @DefaultValue("json") String format,
        @Context HttpServletRequest request
    ) {
        ActorContext actor = ActorContextResolver.requireActor(request);
        if ("csv".equalsIgnoreCase(format)) {
            ExportedCsv csv = service.exportAuditLogsCsv(
                domain, applicationId, actorUserId, action, dateFrom, dateTo, actor
            );
            return Response.ok(csv.content(), "text/csv; charset=UTF-8")
                .header("Content-Disposition", "attachment; filename=\"" + csv.fileName() + "\"")
                .build();
        }
        AuditLogListResponse response = service.listAuditLogs(
            domain, applicationId, actorUserId, action, dateFrom, dateTo, page, limit, actor
        );
        return Response.ok(response).build();
    }
}
