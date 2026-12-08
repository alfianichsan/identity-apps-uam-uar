package id.telin.iam.uamuar.resource;

import id.telin.iam.uamuar.dto.GeneralVariableDto;
import id.telin.iam.uamuar.dto.GeneralVariableListResponse;
import id.telin.iam.uamuar.dto.GeneralVariableRequest;
import id.telin.iam.uamuar.security.ActorContext;
import id.telin.iam.uamuar.security.ActorContextResolver;
import id.telin.iam.uamuar.service.GeneralVariableService;

import javax.servlet.http.HttpServletRequest;
import javax.ws.rs.Consumes;
import javax.ws.rs.DefaultValue;
import javax.ws.rs.GET;
import javax.ws.rs.POST;
import javax.ws.rs.PUT;
import javax.ws.rs.Path;
import javax.ws.rs.PathParam;
import javax.ws.rs.Produces;
import javax.ws.rs.QueryParam;
import javax.ws.rs.core.Context;
import javax.ws.rs.core.MediaType;
import javax.ws.rs.core.Response;

@Path("/variables")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class VariablesResource {

    private final GeneralVariableService service = new GeneralVariableService();

    @GET
    public Response listVariables(
        @QueryParam("entityGroup") String entityGroup,
        @QueryParam("activeOnly") @DefaultValue("true") boolean activeOnly,
        @Context HttpServletRequest request
    ) {
        ActorContextResolver.requireActor(request);
        GeneralVariableListResponse response = service.list(entityGroup, activeOnly);
        return Response.ok(response).build();
    }

    @POST
    public Response createVariable(GeneralVariableRequest body, @Context HttpServletRequest request) {
        ActorContext actor = ActorContextResolver.requireActor(request);
        GeneralVariableDto created = service.create(body, actor);
        return Response.status(Response.Status.CREATED).entity(created).build();
    }

    @PUT
    @Path("/{id}")
    public Response updateVariable(
        @PathParam("id") String id,
        GeneralVariableRequest body,
        @Context HttpServletRequest request
    ) {
        ActorContext actor = ActorContextResolver.requireActor(request);
        GeneralVariableDto updated = service.update(id, body, actor);
        return Response.ok(updated).build();
    }
}
