package id.telin.iam.uamuar.resource;

import id.telin.iam.uamuar.dto.ApplicationPicDto;
import id.telin.iam.uamuar.dto.ApplicationPicDto.ApplicationPicListResponse;
import id.telin.iam.uamuar.dto.ApplicationPicRequest;
import id.telin.iam.uamuar.dto.PicHistoryResponse;
import id.telin.iam.uamuar.security.ActorContext;
import id.telin.iam.uamuar.security.ActorContextResolver;
import id.telin.iam.uamuar.service.ApplicationPicService;

import javax.servlet.http.HttpServletRequest;
import javax.ws.rs.Consumes;
import javax.ws.rs.DefaultValue;
import javax.ws.rs.GET;
import javax.ws.rs.PUT;
import javax.ws.rs.Path;
import javax.ws.rs.PathParam;
import javax.ws.rs.Produces;
import javax.ws.rs.QueryParam;
import javax.ws.rs.core.Context;
import javax.ws.rs.core.MediaType;
import javax.ws.rs.core.Response;

@Path("/applications")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class ApplicationPicResource {

    private final ApplicationPicService service = new ApplicationPicService();

    @GET
    @Path("/pic")
    public Response listPics(
        @QueryParam("module") String module,
        @Context HttpServletRequest request
    ) {
        ActorContext actor = ActorContextResolver.requireActor(request);
        ApplicationPicListResponse response = service.listPics(module, actor);
        return Response.ok(response).build();
    }

    @GET
    @Path("/{applicationId}/pic")
    public Response getPic(
        @PathParam("applicationId") String applicationId,
        @Context HttpServletRequest request
    ) {
        ActorContext actor = ActorContextResolver.requireActor(request);
        ApplicationPicDto dto = service.getPic(applicationId, actor);
        return Response.ok(dto).build();
    }

    @PUT
    @Path("/{applicationId}/pic")
    public Response putPic(
        @PathParam("applicationId") String applicationId,
        ApplicationPicRequest body,
        @Context HttpServletRequest request
    ) {
        ActorContext actor = ActorContextResolver.requireActor(request);
        ApplicationPicDto saved = service.savePic(applicationId, body, actor);
        return Response.ok(saved).build();
    }

    @GET
    @Path("/{applicationId}/pic/history")
    public Response getHistory(
        @PathParam("applicationId") String applicationId,
        @QueryParam("page") @DefaultValue("0") int page,
        @QueryParam("limit") @DefaultValue("20") int limit,
        @Context HttpServletRequest request
    ) {
        ActorContext actor = ActorContextResolver.requireActor(request);
        PicHistoryResponse history = service.getHistory(applicationId, page, limit, actor);
        return Response.ok(history).build();
    }
}
