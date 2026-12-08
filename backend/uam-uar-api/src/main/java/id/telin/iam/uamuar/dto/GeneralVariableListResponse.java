package id.telin.iam.uamuar.dto;

import java.util.List;

public record GeneralVariableListResponse(
    String entityGroup,
    int total,
    List<GeneralVariableDto> items
) {
}
