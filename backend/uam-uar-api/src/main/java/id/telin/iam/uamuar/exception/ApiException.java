package id.telin.iam.uamuar.exception;

import javax.ws.rs.core.Response.Status;

public class ApiException extends RuntimeException {

    private final int status;
    private final String errorCode;
    private final String field;

    public ApiException(int status, String errorCode, String message, String field) {
        super(message);
        this.status = status;
        this.errorCode = errorCode;
        this.field = field;
    }

    public int getStatus() {
        return status;
    }

    public String getErrorCode() {
        return errorCode;
    }

    public String getField() {
        return field;
    }

    public static ApiException badRequest(String message, String field) {
        return new ApiException(Status.BAD_REQUEST.getStatusCode(), "VALIDATION_ERROR", message, field);
    }

    public static ApiException unauthorized(String message) {
        return new ApiException(Status.UNAUTHORIZED.getStatusCode(), "UNAUTHORIZED", message, null);
    }

    public static ApiException forbidden(String message) {
        return new ApiException(Status.FORBIDDEN.getStatusCode(), "FORBIDDEN", message, null);
    }

    public static ApiException notFound(String message) {
        return new ApiException(Status.NOT_FOUND.getStatusCode(), "NOT_FOUND", message, null);
    }

    public static ApiException conflict(String errorCode, String message, String field) {
        return new ApiException(Status.CONFLICT.getStatusCode(), errorCode, message, field);
    }

    public static ApiException unprocessable(String errorCode, String message, String field) {
        return new ApiException(422, errorCode, message, field);
    }

    public static ApiException internal(String message) {
        return new ApiException(Status.INTERNAL_SERVER_ERROR.getStatusCode(), "INTERNAL_ERROR", message, null);
    }
}
