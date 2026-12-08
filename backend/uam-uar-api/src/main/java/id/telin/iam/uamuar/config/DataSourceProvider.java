package id.telin.iam.uamuar.config;

import id.telin.iam.uamuar.exception.ApiException;

import javax.naming.InitialContext;
import javax.naming.NamingException;
import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.SQLException;

/**
 * Resolves the PostgreSQL governance DataSource via Carbon/Tomcat JNDI
 * (dedicated jdbc/IAM_UAM_UAR_DB with fallback to jdbc/SHARED_DB).
 */
public final class DataSourceProvider {

    private static final String[] JNDI_CANDIDATES = {
        "jdbc/IAM_UAM_UAR_DB",
        "java:comp/env/jdbc/IAM_UAM_UAR_DB",
        "jdbc/SHARED_DB",
        "java:comp/env/jdbc/SHARED_DB"
    };

    private static volatile DataSource cached;

    private DataSourceProvider() {
    }

    public static void setOverrideDataSource(DataSource override) {
        cached = override;
    }

    public static DataSource getDataSource() {
        DataSource ds = cached;
        if (ds != null) {
            return ds;
        }
        synchronized (DataSourceProvider.class) {
            if (cached != null) {
                return cached;
            }
            for (String jndiName : JNDI_CANDIDATES) {
                try {
                    Object lookedUp = InitialContext.doLookup(jndiName);
                    if (lookedUp instanceof DataSource found) {
                        cached = found;
                        return found;
                    }
                } catch (NamingException ignored) {
                    // Try next candidate
                }
            }
            throw ApiException.internal("Governance DataSource not found in JNDI (expected jdbc/IAM_UAM_UAR_DB or jdbc/SHARED_DB).");
        }
    }

    public static Connection getConnection() throws SQLException {
        return getDataSource().getConnection();
    }
}
