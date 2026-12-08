package id.telin.iam.uamuar.dto;

import java.util.List;
import java.util.Map;

public record PicHistoryResponse(
    int total,
    int page,
    int limit,
    List<PicHistoryItemDto> items
) {
    public record PicHistoryItemDto(
        String id,
        String changedAt,
        ChangedByDto changedBy,
        Map<String, Object> oldSnapshot,
        Map<String, Object> newSnapshot
    ) {
    }

    public record ChangedByDto(String id, String displayName) {
    }
}
