package id.telin.iam.uamuar.repository;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import id.telin.iam.uamuar.config.DataSourceProvider;
import id.telin.iam.uamuar.dto.GeneralVariableDto;
import id.telin.iam.uamuar.exception.ApiException;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

public class GeneralVariableRepository {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final TypeReference<Map<String, Object>> MAP_TYPE = new TypeReference<>() { };

    public List<GeneralVariableDto> findByEntityGroup(String entityGroup, boolean activeOnly) {
        String sql = activeOnly
            ? "SELECT id, entity_group, variable_code, variable_label, description, sort_order, is_active, extra_config "
              + "FROM m_general_variable WHERE entity_group = ? AND is_active = TRUE "
              + "ORDER BY sort_order ASC, variable_code ASC"
            : "SELECT id, entity_group, variable_code, variable_label, description, sort_order, is_active, extra_config "
              + "FROM m_general_variable WHERE entity_group = ? "
              + "ORDER BY sort_order ASC, variable_code ASC";

        List<GeneralVariableDto> result = new ArrayList<>();
        try (Connection conn = DataSourceProvider.getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, entityGroup);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    result.add(mapRow(rs));
                }
            }
            return result;
        } catch (SQLException ex) {
            throw ApiException.internal("Gagal membaca m_general_variable: " + ex.getMessage());
        }
    }

    public GeneralVariableDto insert(
        String entityGroup,
        String variableCode,
        String variableLabel,
        String description,
        int sortOrder,
        boolean isActive,
        Map<String, Object> extraConfig,
        String actorUserId
    ) {
        String sql = "INSERT INTO m_general_variable "
            + "(entity_group, variable_code, variable_label, description, sort_order, extra_config, is_active, created_by, updated_by) "
            + "VALUES (?, ?, ?, ?, ?, ?::jsonb, ?, ?, ?) "
            + "RETURNING id, entity_group, variable_code, variable_label, description, sort_order, is_active, extra_config";

        try (Connection conn = DataSourceProvider.getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, entityGroup);
            ps.setString(2, variableCode);
            ps.setString(3, variableLabel);
            ps.setString(4, description);
            ps.setInt(5, sortOrder);
            ps.setString(6, toJson(extraConfig));
            ps.setBoolean(7, isActive);
            ps.setString(8, actorUserId);
            ps.setString(9, actorUserId);
            try (ResultSet rs = ps.executeQuery()) {
                if (rs.next()) {
                    return mapRow(rs);
                }
                throw ApiException.internal("Gagal menyimpan variabel baru.");
            }
        } catch (SQLException ex) {
            if ("23505".equals(ex.getSQLState())) {
                throw ApiException.conflict(
                    "DUPLICATE_VARIABLE",
                    "Variable code '" + variableCode + "' sudah ada pada grup '" + entityGroup + "'.",
                    "variableCode"
                );
            }
            throw ApiException.internal("Gagal menambahkan m_general_variable: " + ex.getMessage());
        }
    }

    public Optional<GeneralVariableDto> update(
        UUID id,
        String variableLabel,
        String description,
        int sortOrder,
        boolean isActive,
        Map<String, Object> extraConfig,
        String actorUserId
    ) {
        String sql = "UPDATE m_general_variable "
            + "SET variable_label = ?, description = ?, sort_order = ?, extra_config = ?::jsonb, "
            + "is_active = ?, updated_by = ?, updated_at = NOW() "
            + "WHERE id = ? "
            + "RETURNING id, entity_group, variable_code, variable_label, description, sort_order, is_active, extra_config";

        try (Connection conn = DataSourceProvider.getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, variableLabel);
            ps.setString(2, description);
            ps.setInt(3, sortOrder);
            ps.setString(4, toJson(extraConfig));
            ps.setBoolean(5, isActive);
            ps.setString(6, actorUserId);
            ps.setObject(7, id);
            try (ResultSet rs = ps.executeQuery()) {
                return rs.next() ? Optional.of(mapRow(rs)) : Optional.empty();
            }
        } catch (SQLException ex) {
            throw ApiException.internal("Gagal memperbarui m_general_variable: " + ex.getMessage());
        }
    }

    private GeneralVariableDto mapRow(ResultSet rs) throws SQLException {
        return new GeneralVariableDto(
            rs.getString("id"),
            rs.getString("entity_group"),
            rs.getString("variable_code"),
            rs.getString("variable_label"),
            rs.getString("description"),
            rs.getInt("sort_order"),
            rs.getBoolean("is_active"),
            parseJson(rs.getString("extra_config"))
        );
    }

    private static String toJson(Map<String, Object> value) {
        try {
            return MAPPER.writeValueAsString(value != null ? value : Collections.emptyMap());
        } catch (Exception ex) {
            throw ApiException.badRequest("extraConfig harus berupa objek JSON valid.", "extraConfig");
        }
    }

    private static Map<String, Object> parseJson(String raw) {
        if (raw == null || raw.isBlank()) {
            return Collections.emptyMap();
        }
        try {
            return MAPPER.readValue(raw, MAP_TYPE);
        } catch (Exception ex) {
            return Collections.emptyMap();
        }
    }
}
