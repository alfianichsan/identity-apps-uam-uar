package id.telin.iam.uamuar.resource;

import id.telin.iam.uamuar.dto.UarDtos.CreateUarCampaignBody;
import id.telin.iam.uamuar.dto.UarDtos.PatchUarItemsBody;
import id.telin.iam.uamuar.dto.UarDtos.UarActionBody;
import id.telin.iam.uamuar.dto.UarDtos.UarActionResponse;
import id.telin.iam.uamuar.dto.UarDtos.UarCampaignItemsResponse;
import id.telin.iam.uamuar.dto.UarDtos.UarCampaignListResponse;
import id.telin.iam.uamuar.dto.UarDtos.UarCreateCampaignResponse;
import id.telin.iam.uamuar.dto.UarDtos.UarPatchItemsResponse;
import id.telin.iam.uamuar.security.ActorContext;
import id.telin.iam.uamuar.security.ActorContextResolver;
import id.telin.iam.uamuar.service.UamService.ExportedCsv;
import id.telin.iam.uamuar.service.UarService;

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

@Path("/uar")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class UarResource {

    private final UarService service = new UarService();

    @GET
    @Path("/campaigns")
    public Response listCampaigns(
        @QueryParam("applicationId") String applicationId,
        @QueryParam("year") String year,
        @QueryParam("period") String period,
        @QueryParam("status") String status,
        @QueryParam("search") String search,
        @QueryParam("page") @DefaultValue("0") int page,
        @QueryParam("limit") @DefaultValue("20") int limit,
        @Context HttpServletRequest request
    ) {
        ActorContext actor = ActorContextResolver.requireActor(request);
        UarCampaignListResponse response = service.listCampaigns(
            applicationId, year, period, status, search, page, limit, actor
        );
        return Response.ok(response).build();
    }

    @POST
    @Path("/campaigns")
    public Response createCampaign(CreateUarCampaignBody body, @Context HttpServletRequest request) {
        ActorContext actor = ActorContextResolver.requireActor(request);
        UarCreateCampaignResponse created = service.createCampaign(body, actor);
        return Response.status(Response.Status.CREATED).entity(created).build();
    }

    @GET
    @Path("/campaigns/{campaignId}/items")
    public Response getCampaignItems(
        @PathParam("campaignId") String campaignId,
        @QueryParam("search") String search,
        @QueryParam("status") @DefaultValue("All") String status,
        @QueryParam("page") @DefaultValue("0") int page,
        @QueryParam("limit") @DefaultValue("20") int limit,
        @QueryParam("format") @DefaultValue("json") String format,
        @Context HttpServletRequest request
    ) {
        ActorContext actor = ActorContextResolver.requireActor(request);
        if ("csv".equalsIgnoreCase(format)) {
            ExportedCsv csv = service.exportCampaignCsv(campaignId, search, status, actor);
            return Response.ok(csv.content(), "text/csv; charset=UTF-8")
                .header("Content-Disposition", "attachment; filename=\"" + csv.fileName() + "\"")
                .build();
        }
        UarCampaignItemsResponse response = service.getCampaignItems(
            campaignId, search, status, page, limit, actor
        );
        return Response.ok(response).build();
    }

    @PATCH
    @Path("/campaigns/{campaignId}/items")
    public Response patchItems(
        @PathParam("campaignId") String campaignId,
        PatchUarItemsBody body,
        @Context HttpServletRequest request
    ) {
        ActorContext actor = ActorContextResolver.requireActor(request);
        UarPatchItemsResponse response = service.patchItems(campaignId, body, actor);
        return Response.ok(response).build();
    }

    @POST
    @Path("/campaigns/{campaignId}/actions")
    public Response performAction(
        @PathParam("campaignId") String campaignId,
        UarActionBody body,
        @Context HttpServletRequest request
    ) {
        ActorContext actor = ActorContextResolver.requireActor(request);
        UarActionResponse response = service.performAction(campaignId, body, actor);
        return Response.ok(response).build();
    }
}
