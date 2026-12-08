package id.telin.iam.uamuar.exception;

import com.fasterxml.jackson.core.JsonProcessingException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import javax.ws.rs.WebApplicationException;
import javax.ws.rs.core.MediaType;
import javax.ws.rs.core.Response;
import javax.ws.rs.ext.ExceptionMapper;
import javax.ws.rs.ext.Provider;
import java.util.LinkedHashMap;
import java.util.Map;

@Provider
public class ApiExceptionMapper implements ExceptionMapper<Throwable> {

    private static final Logger LOG = LoggerFactory.getLogger(ApiExceptionMapper.class);

    @Override
    public Response toResponse(Throwable ex) {
        MappedError mapped = map(ex);
        return Response.status(mapped.status())
            .type(MediaType.APPLICATION_JSON_TYPE)
            .entity(mapped.body())
            .build();
    }

    public MappedError map(Throwable ex) {
        if (ex instanceof ApiException apiEx) {
            return buildError(apiEx.getStatus(), apiEx.getErrorCode(), apiEx.getMessage(), apiEx.getField());
        }
        if (ex instanceof JsonProcessingException) {
            return buildError(400, "INVALID_JSON", "Format JSON request tidak valid.", null);
        }
        if (ex instanceof WebApplicationException webEx) {
            int status = webEx.getResponse() != null ? webEx.getResponse().getStatus() : 500;
            return buildError(status, "HTTP_" + status, webEx.getMessage(), null);
        }
        LOG.error("Unhandled exception in UAM/UAR API", ex);
        return buildError(500, "INTERNAL_ERROR", "Terjadi kesalahan internal pada server.", null);
    }

    private MappedError buildError(int status, String error, String message, String field) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("error", error);
        body.put("message", message != null ? message : error);
        if (field != null && !field.isBlank()) {
            body.put("field", field);
        }
        return new MappedError(status, body);
    }

    public record MappedError(int status, Map<String, Object> body) {
    }
}
