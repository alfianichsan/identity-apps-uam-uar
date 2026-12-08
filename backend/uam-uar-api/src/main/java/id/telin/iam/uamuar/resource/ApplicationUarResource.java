package id.telin.iam.uamuar.resource;

import id.telin.iam.uamuar.dto.UarDtos.AppUserListResponse;
import id.telin.iam.uamuar.security.ActorContext;
import id.telin.iam.uamuar.security.ActorContextResolver;
import id.telin.iam.uamuar.service.UarService;

import javax.servlet.http.HttpServletRequest;
import javax.ws.rs.Consumes;
import javax.ws.rs.DefaultValue;
import javax.ws.rs.GET;
import javax.ws.rs.Path;
import javax.ws.rs.PathParam;
import javax.ws.rs.Produces;
import javax.ws.rs.QueryParam;
import javax.ws.rs.core.Context;
import javax.ws.rs.core.MediaType;
import javax.ws.rs.core.Response;

@Path("/applications/{applicationId}/users")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class ApplicationUarResource {

    private final UarService service = new UarService();

    @GET
    public Response listAppUsers(
        @PathParam("applicationId") String applicationId,
        @QueryParam("clientId") String clientId,
        @QueryParam("status") @DefaultValue("ALL") String status,
        @QueryParam("search") String search,
        @QueryParam("page") @DefaultValue("0") int page,
        @QueryParam("limit") @DefaultValue("20") int limit,
        @Context HttpServletRequest request
    ) {
        ActorContext actor = ActorContextResolver.requireActor(request);
        AppUserListResponse response = service.listAppUsers(applicationId, clientId, status, search, page, limit, actor);
        return Response.ok(response).build();
    }
}
