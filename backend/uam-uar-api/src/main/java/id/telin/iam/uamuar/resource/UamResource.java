package id.telin.iam.uamuar.resource;

import id.telin.iam.uamuar.dto.UamDtos.CreateUamRequestBody;
import id.telin.iam.uamuar.dto.UamDtos.PatchUamMatrixBody;
import id.telin.iam.uamuar.dto.UamDtos.PositionsResponse;
import id.telin.iam.uamuar.dto.UamDtos.UamActionBody;
import id.telin.iam.uamuar.dto.UamDtos.UamActionResponse;
import id.telin.iam.uamuar.dto.UamDtos.UamRequestDetailDto;
import id.telin.iam.uamuar.dto.UamDtos.UamRequestListResponse;
import id.telin.iam.uamuar.security.ActorContext;
import id.telin.iam.uamuar.security.ActorContextResolver;
import id.telin.iam.uamuar.service.UamService;
import id.telin.iam.uamuar.service.UamService.ExportedCsv;

import javax.servlet.http.HttpServletRequest;
import javax.ws.rs.Consumes;
import javax.ws.rs.DefaultValue;
import javax.ws.rs.GET;
import javax.ws.rs.PATCH;
import javax.ws.rs.POST;
import javax.ws.rs.Path;
import javax.ws.rs.PathParam;
import javax.ws.rs.Produces;
import javax.ws.rs.QueryParam;
import javax.ws.rs.core.Context;
import javax.ws.rs.core.MediaType;
import javax.ws.rs.core.Response;

@Path("/uam")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class UamResource {

    private final UamService service = new UamService();

    @GET
    @Path("/positions")
    public Response listPositions(
        @QueryParam("search") String search,
        @QueryParam("limit") Integer limit,
        @Context HttpServletRequest request
    ) {
        ActorContextResolver.requireActor(request);
        PositionsResponse response = service.listPositions(search, limit);
        return Response.ok(response).build();
    }

    @GET
    @Path("/requests")
    public Response listRequests(
        @QueryParam("applicationId") String applicationId,
        @QueryParam("status") String status,
        @QueryParam("requestType") String requestType,
        @QueryParam("mineOnly") @DefaultValue("false") boolean mineOnly,
        @QueryParam("search") String search,
        @QueryParam("page") @DefaultValue("0") int page,
        @QueryParam("limit") @DefaultValue("20") int limit,
        @Context HttpServletRequest request
    ) {
        ActorContext actor = ActorContextResolver.requireActor(request);
        UamRequestListResponse response = service.listRequests(
            applicationId, status, requestType, mineOnly, search, page, limit, actor
        );
        return Response.ok(response).build();
    }

    @POST
    @Path("/requests")
    public Response createRequest(CreateUamRequestBody body, @Context HttpServletRequest request) {
        ActorContext actor = ActorContextResolver.requireActor(request);
        UamRequestDetailDto created = service.createRequest(body, actor);
        return Response.status(Response.Status.CREATED).entity(created).build();
    }

    @GET
    @Path("/requests/{requestId}")
    public Response getRequestDetail(
        @PathParam("requestId") String requestId,
        @Context HttpServletRequest request
    ) {
        ActorContext actor = ActorContextResolver.requireActor(request);
        UamRequestDetailDto detail = service.getRequestDetail(requestId, actor);
        return Response.ok(detail).build();
    }

    @PATCH
    @Path("/requests/{requestId}")
    public Response patchRequestMatrix(
        @PathParam("requestId") String requestId,
        PatchUamMatrixBody body,
        @Context HttpServletRequest request
    ) {
        ActorContext actor = ActorContextResolver.requireActor(request);
        UamRequestDetailDto updated = service.patchMatrix(requestId, body, actor);
        return Response.ok(updated).build();
    }

    @POST
    @Path("/requests/{requestId}/actions")
    public Response performAction(
        @PathParam("requestId") String requestId,
        UamActionBody body,
        @Context HttpServletRequest request
    ) {
        ActorContext actor = ActorContextResolver.requireActor(request);
        UamActionResponse response = service.performAction(requestId, body, actor);
        return Response.ok(response).build();
    }

    @GET
    @Path("/requests/{requestId}/export")
    @Produces("text/csv; charset=UTF-8")
    public Response exportCsv(
        @PathParam("requestId") String requestId,
        @Context HttpServletRequest request
    ) {
        ActorContext actor = ActorContextResolver.requireActor(request);
        ExportedCsv csv = service.exportCsv(requestId, actor);
        return Response.ok(csv.content(), "text/csv; charset=UTF-8")
            .header("Content-Disposition", "attachment; filename=\"" + csv.fileName() + "\"")
            .build();
    }
}
