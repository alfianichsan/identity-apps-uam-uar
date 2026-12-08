package id.telin.iam.uamuar.security;

import id.telin.iam.uamuar.exception.ApiException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import javax.servlet.http.HttpServletRequest;
import java.lang.reflect.Method;
import java.security.Principal;

/**
 * Resolves the authenticated WSO2IS actor (SCIM userId, username, tenantDomain)
 * populated by host-level AuthenticationValve into PrivilegedCarbonContext.
 * Uses reflection so the WAR compiles cleanly against Maven Central without WSO2 Nexus lock-in.
 */
public final class ActorContextResolver {

    private static final Logger LOG = LoggerFactory.getLogger(ActorContextResolver.class);
    private static final String DEFAULT_TENANT = "carbon.super";

    private ActorContextResolver() {
    }

    public static ActorContext requireActor(HttpServletRequest request) {
        String username = null;
        String tenantDomain = DEFAULT_TENANT;
        String userId = null;

        try {
            Class<?> ctxClass = Class.forName("org.wso2.carbon.context.PrivilegedCarbonContext");
            Object carbonCtx = ctxClass.getMethod("getThreadLocalCarbonContext").invoke(null);
            if (carbonCtx != null) {
                Object rawUser = ctxClass.getMethod("getUsername").invoke(carbonCtx);
                if (rawUser instanceof String s && !s.isBlank()) {
                    username = s;
                }
                Object rawTenant = ctxClass.getMethod("getTenantDomain").invoke(carbonCtx);
                if (rawTenant instanceof String t && !t.isBlank()) {
                    tenantDomain = t;
                }
                if (username != null) {
                    userId = resolveScimUserId(ctxClass, carbonCtx, username);
                }
            }
        } catch (ClassNotFoundException ignored) {
            // Outside WSO2IS runtime (e.g., unit tests)
        } catch (Exception ex) {
            LOG.warn("Unable to inspect PrivilegedCarbonContext: {}", ex.getMessage());
        }

        if ((username == null || username.isBlank()) && request != null) {
            Principal principal = request.getUserPrincipal();
            if (principal != null && principal.getName() != null && !principal.getName().isBlank()) {
                username = principal.getName();
            }
        }

        if (username == null || username.isBlank()) {
            throw ApiException.unauthorized("Autentikasi diperlukan untuk mengakses API UAM/UAR.");
        }

        return new ActorContext(
            (userId != null && !userId.isBlank()) ? userId : username,
            username,
            tenantDomain
        );
    }

    private static String resolveScimUserId(Class<?> ctxClass, Object carbonCtx, String username) {
        try {
            Object userRealm = ctxClass.getMethod("getUserRealm").invoke(carbonCtx);
            if (userRealm == null) {
                return null;
            }
            Object userStoreManager = userRealm.getClass().getMethod("getUserStoreManager").invoke(userRealm);
            if (userStoreManager == null) {
                return null;
            }
            Method getUserIdMethod = findMethod(userStoreManager.getClass(), "getUserIDFromUserName", String.class);
            if (getUserIdMethod != null) {
                Object resolved = getUserIdMethod.invoke(userStoreManager, username);
                if (resolved instanceof String id && !id.isBlank()) {
                    return id;
                }
            }
        } catch (Exception ex) {
            LOG.debug("SCIM userId lookup skipped for {}: {}", username, ex.getMessage());
        }
        return null;
    }

    private static Method findMethod(Class<?> type, String name, Class<?>... params) {
        for (Class<?> current = type; current != null; current = current.getSuperclass()) {
            try {
                Method method = current.getDeclaredMethod(name, params);
                method.setAccessible(true);
                return method;
            } catch (NoSuchMethodException ignored) {
                // Walk superclass hierarchy (e.g., AbstractUserStoreManager)
            }
        }
        return null;
    }
}
