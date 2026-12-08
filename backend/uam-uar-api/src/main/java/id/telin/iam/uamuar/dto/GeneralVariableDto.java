package id.telin.iam.uamuar.dto;

import java.util.Map;

public record GeneralVariableDto(
    String id,
    String entityGroup,
    String variableCode,
    String variableLabel,
    String description,
    int sortOrder,
    boolean isActive,
    Map<String, Object> extraConfig
) {
}
