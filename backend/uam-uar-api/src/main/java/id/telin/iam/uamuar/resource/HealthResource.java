package id.telin.iam.uamuar.resource;

import id.telin.iam.uamuar.config.DataSourceProvider;
import id.telin.iam.uamuar.exception.ApiException;
import id.telin.iam.uamuar.security.ActorContext;
import id.telin.iam.uamuar.security.ActorContextResolver;

import javax.servlet.http.HttpServletRequest;
import javax.ws.rs.GET;
import javax.ws.rs.Path;
import javax.ws.rs.Produces;
import javax.ws.rs.core.Context;
import javax.ws.rs.core.MediaType;
import javax.ws.rs.core.Response;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.util.LinkedHashMap;
import java.util.Map;

@Path("/health")
@Produces(MediaType.APPLICATION_JSON)
public class HealthResource {

    @GET
    public Response health(@Context HttpServletRequest request) {
        ActorContext actor = ActorContextResolver.requireActor(request);
        try (Connection conn = DataSourceProvider.getConnection();
             PreparedStatement ps = conn.prepareStatement("SELECT 1");
             ResultSet rs = ps.executeQuery()) {
            boolean dbUp = rs.next() && rs.getInt(1) == 1;
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("status", dbUp ? "UP" : "DOWN");
            body.put("db", dbUp ? "UP" : "DOWN");
            body.put("service", "iam-telin-uam-uar-api");
            body.put("actor", Map.of(
                "userId", actor.userId(),
                "username", actor.username(),
                "tenantDomain", actor.tenantDomain()
            ));
            return Response.ok(body).build();
        } catch (Exception ex) {
            throw ApiException.internal("Database health check gagal: " + ex.getMessage());
        }
    }
}
