package id.telin.iam.uamuar.resource;

import id.telin.iam.uamuar.dto.DashboardAndAuditDtos.DashboardApplicationsResponse;
import id.telin.iam.uamuar.dto.DashboardAndAuditDtos.DashboardSummaryResponse;
import id.telin.iam.uamuar.security.ActorContext;
import id.telin.iam.uamuar.security.ActorContextResolver;
import id.telin.iam.uamuar.service.DashboardAndAuditService;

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

@Path("/dashboard")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class DashboardResource {

    private final DashboardAndAuditService service = new DashboardAndAuditService();

    @GET
    @Path("/summary")
    public Response getSummary(
        @QueryParam("year") String year,
        @QueryParam("period") String period,
        @QueryParam("process") @DefaultValue("All") String process,
        @QueryParam("applicationId") String applicationId,
        @QueryParam("status") String status,
        @QueryParam("overdueOnly") @DefaultValue("false") boolean overdueOnly,
        @Context HttpServletRequest request
    ) {
        ActorContext actor = ActorContextResolver.requireActor(request);
        DashboardSummaryResponse response = service.getSummary(
            year, period, process, applicationId, status, overdueOnly, actor
        );
        return Response.ok(response).build();
    }

    @GET
    @Path("/applications")
    public Response getApplications(@Context HttpServletRequest request) {
        ActorContext actor = ActorContextResolver.requireActor(request);
        DashboardApplicationsResponse response = service.getApplications(actor);
        return Response.ok(response).build();
    }
}
