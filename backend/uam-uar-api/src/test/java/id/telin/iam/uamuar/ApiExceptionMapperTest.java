package id.telin.iam.uamuar;

import id.telin.iam.uamuar.exception.ApiException;
import id.telin.iam.uamuar.exception.ApiExceptionMapper;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

class ApiExceptionMapperTest {

    private final ApiExceptionMapper mapper = new ApiExceptionMapper();

    @Test
    void mapsApiExceptionWithStatusErrorAndField() {
        ApiExceptionMapper.MappedError mapped = mapper.map(
            ApiException.unprocessable("SOD_MUTUAL_EXCLUSION_VIOLATION", "Conflict", "aoSteps[0].userId")
        );
        assertEquals(422, mapped.status());
        assertEquals("SOD_MUTUAL_EXCLUSION_VIOLATION", mapped.body().get("error"));
        assertEquals("aoSteps[0].userId", mapped.body().get("field"));
    }

    @Test
    void hidesInternalDetailsOnUnexpectedThrowable() {
        ApiExceptionMapper.MappedError mapped = mapper.map(new RuntimeException("sensitive sql error"));
        assertEquals(500, mapped.status());
        assertEquals("INTERNAL_ERROR", mapped.body().get("error"));
        assertFalse(mapped.body().containsKey("field"));
    }
}
