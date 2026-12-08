package id.telin.iam.uamuar.resource;

import id.telin.iam.uamuar.dto.UamDtos.UamMatrixResponse;
import id.telin.iam.uamuar.security.ActorContext;
import id.telin.iam.uamuar.security.ActorContextResolver;
import id.telin.iam.uamuar.service.UamService;

import javax.servlet.http.HttpServletRequest;
import javax.ws.rs.GET;
import javax.ws.rs.Path;
import javax.ws.rs.PathParam;
import javax.ws.rs.Produces;
import javax.ws.rs.QueryParam;
import javax.ws.rs.core.Context;
import javax.ws.rs.core.MediaType;
import javax.ws.rs.core.Response;

@Path("/applications/{applicationId}/uam")
@Produces(MediaType.APPLICATION_JSON)
public class ApplicationUamResource {

    private final UamService service = new UamService();

    @GET
    @Path("/matrix")
    public Response getMatrix(
        @PathParam("applicationId") String applicationId,
        @QueryParam("search") String search,
        @Context HttpServletRequest request
    ) {
        ActorContext actor = ActorContextResolver.requireActor(request);
        UamMatrixResponse response = service.getMatrix(applicationId, search, actor);
        return Response.ok(response).build();
    }
}
