# SOP Pembuatan, Testing, Build & Deploy Custom Backend API (`.war`) di WSO2IS v7.3.1

> **Dokumen Standar Operasional (SOP)** untuk tim engineer proyek **IAM-Telin** (`wso2/identity-apps` / **WSO2 Identity Server v7.3.1** — `wso2is-7.3.1-IAM`).
> Seluruh contoh kode, path, dan perintah pada dokumen ini disusun berdasarkan codebase aktual [`backend/uam-uar-api/`](../../backend/uam-uar-api/pom.xml) yang sudah terverifikasi *live*.
> Daftar endpoint yang sudah ter-deploy dipelihara pada [deployed-api-registry.md](./deployed-api-registry.md).

---

## 1. Ringkasan Arsitektur & Konvensi `.war` di WSO2IS v7.3.1

### 1.1. Arsitektur Runtime Embedded Tomcat + Apache CXF3 (Zero Spring XML)
Backend API IAM-Telin berjalan **langsung di dalam JVM WSO2 Identity Server v7.3.1** (tanpa standalone server terpisah):
- **Web Container:** Embedded Tomcat `9.0.113` (`javax.servlet` / `javax.ws.rs`, **bukan** Jakarta EE 10).
- **JAX-RS Engine:** `org.apache.cxf.jaxrs.servlet.CXFNonSpringJaxrsServlet` (Apache CXF `3.5.11` & Jackson `2.17.2` yang sudah dibundel oleh runtime `<Environments>CXF3,Carbon</Environments>`).
  > **Catatan Penting:** Proyek ini sengaja **tidak menggunakan `WEB-INF/beans.xml` (Spring)** agar *startup* dan *hot-redeploy* cepat (~2–3 detik) serta ukuran `.war` sangat ringan (`~27 KB`), mengikuti pola resmi bawaan WSO2IS 7.3.1 (`api#health-check#v1.0/WEB-INF/web.xml`). Seluruh resource dan provider JAX-RS didaftarkan langsung pada `WEB-INF/web.xml`.
- **Keamanan (Host-Level Valve):** Permintaan HTTP ke `/api/uam-uar/v1/*` otomatis melewati rantai global `catalina-server.xml` (`AuthenticationValve` → `AuthorizationValve` → `CORSValve` → `TenantContextRewriteValve`) berdasarkan aturan `[[resource.access_control]]` di `deployment.toml`.
- **Database PostgreSQL (`shared_db`):** Koneksi menggunakan **plain JDBC (`PreparedStatement`)** melalui Carbon JNDI Datasource `jdbc/IAM_UAM_UAR_DB` (dengan fallback `jdbc/SHARED_DB`), memakai driver `postgresql-42.7.15.jar` yang sudah terpasang di `<IS_HOME>/repository/components/lib/`.

### 1.2. Aturan Penamaan `.war` (Konvensi `#` Tomcat WSO2IS)
Embedded Tomcat memetakan karakter **`#`** pada nama file `.war` menjadi pemisah *path* URL (`/`) secara otomatis:

| Nama File Artefak (di `webapps/`) | Context Path Standar | Context Path Tenant-Qualified *(via `tenant_context.rewrite`)* |
| :--- | :--- | :--- |
| **`api#uam-uar#v1.war`** | `https://<IS_HOST>:9443/api/uam-uar/v1` | `https://<IS_HOST>:9443/t/{tenant}/api/uam-uar/v1` |

Nama artefak dikunci pada `<finalName>api#uam-uar#v1</finalName>` di [`backend/uam-uar-api/pom.xml`](../../backend/uam-uar-api/pom.xml).

### 1.3. Struktur Direktori Aktual `backend/uam-uar-api/`

```text
backend/uam-uar-api/
├── pom.xml                                        # packaging=war, finalName=api#uam-uar#v1, deps scope=provided
├── deploy-local.sh                                # Script build & hot-deploy ke wso2is-7.3.1-IAM
└── src/
    ├── main/
    │   ├── java/id/telin/iam/uamuar/
    │   │   ├── config/
    │   │   │   └── DataSourceProvider.java        # JNDI lookup jdbc/IAM_UAM_UAR_DB (fallback jdbc/SHARED_DB)
    │   │   ├── security/
    │   │   │   ├── ActorContext.java              # Record (userId, username, tenantDomain)
    │   │   │   └── ActorContextResolver.java      # Ekstrak AuthenticatedUser & SCIM UUID dari PrivilegedCarbonContext
    │   │   ├── exception/
    │   │   │   ├── ApiException.java              # Factory 400, 401, 403, 404, 409, 422, 500
    │   │   │   └── ApiExceptionMapper.java        # Global JSON error mapper seragam
    │   │   ├── dto/                               # Request/Response POJO & Java Record (camelCase JSON)
    │   │   ├── repository/                        # Plain JDBC PreparedStatement ke PostgreSQL shared_db
    │   │   ├── service/                           # Validasi aturan bisnis (SoD, Active-Holder, Return, BA <= 1 thn)
    │   │   └── resource/                          # JAX-RS Endpoints (@Path, @GET, @POST, @PUT, @PATCH)
    │   └── webapp/
    │       ├── META-INF/
    │       │   ├── context.xml                    # JarScanFilter tldSkip="*.*" (JANGAN duplikasi Valve global)
    │       │   └── webapp-classloading.xml        # ParentFirst=false, <Environments>CXF3,Carbon</Environments>
    │       └── WEB-INF/
    │           └── web.xml                        # CXFNonSpringJaxrsServlet: registrasi jaxrs.serviceClasses & providers
    └── test/java/id/telin/iam/uamuar/             # Unit test JUnit 5 (service & exception mapper)
```

---

## 2. Panduan Step-by-Step Membuat Endpoint API Baru (End-to-End)

Gunakan studi kasus pembuatan endpoint Domain 1 (**Application PIC**: `GET /api/uam-uar/v1/applications/{applicationId}/pic`) yang mengikuti pola baku aktual `VariablesResource` di codebase kita.

> **Standar Penamaan Kolom DB (Wajib):** Seluruh query SQL pada tabel governance menggunakan penamaan kolom bersih **tanpa prefix/suffix `wso2`** (`application_id`, `role_id`, `user_id`, `drafter_uam_user_id`, `approver_user_id`).

### Langkah 1 — Buat DTO (Request & Response Model)
Gunakan Java 17 `record` untuk Response DTO (ringkas, *immutable*, otomatis diserialisasi Jackson) dan POJO dengan getter/setter untuk Request DTO bila ada field opsional.

```java
// src/main/java/id/telin/iam/uamuar/dto/ApplicationPicResponse.java
package id.telin.iam.uamuar.dto;

import java.util.List;

public record ApplicationPicResponse(
    String applicationId,
    String tenantDomain,
    int version,
    String drafterUAM,
    String drafterUAR,
    String uamPeriodType,
    String uarPeriodType,
    List<ApprovalStepDto> aoSteps,
    List<ApprovalStepDto> bpoSteps
) {
    public record ApprovalStepDto(String id, int stepOrder, String userId) {
    }
}
```

### Langkah 2 — Buat Repository (Akses PostgreSQL via JNDI `DataSourceProvider`)
Selalu ambil koneksi via `DataSourceProvider.getConnection()` di dalam `try-with-resources`, gunakan `PreparedStatement` berparameter (anti SQL Injection), dan kelola transaksi eksplisit (`conn.setAutoCommit(false)` → `commit()` / `rollback()`) untuk operasi multi-tabel.

```java
// src/main/java/id/telin/iam/uamuar/repository/ApplicationPicRepository.java
package id.telin.iam.uamuar.repository;

import id.telin.iam.uamuar.config.DataSourceProvider;
import id.telin.iam.uamuar.exception.ApiException;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.Optional;

public class ApplicationPicRepository {

    public Optional<PicConfigRow> findByApplicationId(String tenantDomain, String applicationId) {
        String sql = "SELECT id, application_id, tenant_domain, drafter_uam_user_id, drafter_uar_user_id, "
            + "uam_period_type, uar_period_type, version "
            + "FROM application_pic_config "
            + "WHERE tenant_domain = ? AND application_id = ?";

        try (Connection conn = DataSourceProvider.getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, tenantDomain);
            ps.setString(2, applicationId);
            try (ResultSet rs = ps.executeQuery()) {
                if (!rs.next()) {
                    return Optional.empty();
                }
                return Optional.of(new PicConfigRow(
                    rs.getString("id"),
                    rs.getString("application_id"),
                    rs.getString("tenant_domain"),
                    rs.getString("drafter_uam_user_id"),
                    rs.getString("drafter_uar_user_id"),
                    rs.getString("uam_period_type"),
                    rs.getString("uar_period_type"),
                    rs.getInt("version")
                ));
            }
        } catch (SQLException ex) {
            throw ApiException.internal("Gagal membaca application_pic_config: " + ex.getMessage());
        }
    }

    public record PicConfigRow(
        String id, String applicationId, String tenantDomain,
        String drafterUamUserId, String drafterUarUserId,
        String uamPeriodType, String uarPeriodType, int version
    ) { }
}
```

### Langkah 3 — Buat Service Layer (Validasi Bisnis & Standar Error HTTP)
Letakkan seluruh validasi bisnis (input wajib, aturan SoD, *optimistic locking*, *Active-Holder Editing*) di layer Service dan lempar `ApiException` agar otomatis dipetakan ke JSON standar oleh `ApiExceptionMapper`:
- `ApiException.badRequest(msg, field)` → **`400 Bad Request`**
- `ApiException.unauthorized(msg)` → **`401 Unauthorized`**
- `ApiException.forbidden(msg)` → **`403 Forbidden`**
- `ApiException.notFound(msg)` → **`404 Not Found`**
- `ApiException.conflict(code, msg, field)` → **`409 Conflict`** (misal `VERSION_CONFLICT` atau `DUPLICATE_VARIABLE`)
- `ApiException.unprocessable(code, msg, field)` → **`422 Unprocessable Entity`** (misal `SOD_MUTUAL_EXCLUSION_VIOLATION`)

```java
// Contoh validasi SoD di ApplicationPicService.java
if (drafterUam != null && aoUserIds.contains(drafterUam)) {
    throw ApiException.unprocessable(
        "SOD_MUTUAL_EXCLUSION_VIOLATION",
        "User " + drafterUam + " tidak dapat menjadi Drafter UAM sekaligus Application Owner.",
        "aoSteps"
    );
}
```

### Langkah 4 — Buat JAX-RS Resource (`@Path`, `@GET`, `@POST`, `@PUT`, `@PATCH`)
Setiap method endpoint **wajib** memanggil `ActorContextResolver.requireActor(request)` untuk memperoleh identitas autentik aktor (`actor.userId()` = SCIM UUID, `actor.username()`, `actor.tenantDomain()`) tanpa memercayai header kustom dari client.

```java
// src/main/java/id/telin/iam/uamuar/resource/ApplicationPicResource.java
package id.telin.iam.uamuar.resource;

import id.telin.iam.uamuar.security.ActorContext;
import id.telin.iam.uamuar.security.ActorContextResolver;

import javax.servlet.http.HttpServletRequest;
import javax.ws.rs.Consumes;
import javax.ws.rs.GET;
import javax.ws.rs.Path;
import javax.ws.rs.PathParam;
import javax.ws.rs.Produces;
import javax.ws.rs.core.Context;
import javax.ws.rs.core.MediaType;
import javax.ws.rs.core.Response;

@Path("/applications/{applicationId}/pic")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class ApplicationPicResource {

    @GET
    public Response getPic(
        @PathParam("applicationId") String applicationId,
        @Context HttpServletRequest request
    ) {
        ActorContext actor = ActorContextResolver.requireActor(request);
        // Panggil service menggunakan actor.tenantDomain() & actor.userId()
        return Response.ok(/* dto */).build();
    }
}
```

### Langkah 5 — Registrasi Resource di `WEB-INF/web.xml` & Cek `deployment.toml`
1. **Daftarkan class Resource baru** pada parameter `jaxrs.serviceClasses` (dipisahkan koma) di [`backend/uam-uar-api/src/main/webapp/WEB-INF/web.xml`](../../backend/uam-uar-api/src/main/webapp/WEB-INF/web.xml):
   ```xml
   <init-param>
       <param-name>jaxrs.serviceClasses</param-name>
       <param-value>
           id.telin.iam.uamuar.resource.HealthResource,
           id.telin.iam.uamuar.resource.VariablesResource,
           id.telin.iam.uamuar.resource.ApplicationPicResource
       </param-value>
   </init-param>
   ```
   *(Tidak perlu file `WEB-INF/beans.xml` karena kita memakai `CXFNonSpringJaxrsServlet`.)*
2. **Pastikan `deployment.toml`** pada `<IS_HOME>/repository/conf/deployment.toml` sudah memuat 3 blok baku (cukup diset 1× per lingkungan WSO2IS):
   ```toml
   [datasource.IAM_UAM_UAR_DB]
   id = "IAM_UAM_UAR_DB"
   url = "jdbc:postgresql://localhost:5432/shared_db"
   username = "admin"
   password = "admin"
   driver = "org.postgresql.Driver"
   pool_options.maxActive = 30
   pool_options.maxWait = 60000
   pool_options.testOnBorrow = true
   pool_options.validationQuery = "SELECT 1"

   [[resource.access_control]]
   context = "(.*)/api/uam-uar/v1(.*)"
   secure = true
   http_method = "GET,POST,PUT,PATCH,DELETE"

   [tenant_context.rewrite]
   custom_webapps = ["/api/uam-uar/v1/"]
   ```
   > **Mengapa `http_method = "GET,POST,PUT,PATCH,DELETE"` (bukan `"all"`)?** Agar browser CORS preflight `OPTIONS` (yang dikirim tanpa header `Authorization`) tetap lolos aturan global `<Resource context="(.*)" secured="false" http-method="OPTIONS"/>`.
3. **Tulis Unit Test JUnit 5** di `backend/uam-uar-api/src/test/java/id/telin/iam/uamuar/` untuk menguji aturan validasi service tanpa perlu menjalankan Tomcat.
4. **Wajib Perbarui Living Registry:** Setelah endpoint baru selesai di-deploy dan lolos uji live, segera catat ke [deployed-api-registry.md](./deployed-api-registry.md).

---

## 3. Step-by-Step Local Testing (`curl` & Token WSO2IS)

### 3.1. Cara Mendapatkan `access_token` OAuth2 dari WSO2IS (`wso2is-7.3.1-IAM`)

- **Cara A — Grant `client_credentials` (M2M / Aplikasi OAuth2 Terdaftar di Console):**
  ```bash
  ACCESS_TOKEN=$(curl -sk -X POST "https://localhost:9443/oauth2/token" \
    -u "<CLIENT_ID>:<CLIENT_SECRET>" \
    -H "Content-Type: application/x-www-form-urlencoded" \
    -d "grant_type=client_credentials&scope=openid" | jq -r '.access_token')
  ```
- **Cara B — Grant `password` (User spesifik, misal simulasi Drafter / AO / BPO):**
  ```bash
  ACCESS_TOKEN=$(curl -sk -X POST "https://localhost:9443/oauth2/token" \
    -u "<CLIENT_ID>:<CLIENT_SECRET>" \
    -H "Content-Type: application/x-www-form-urlencoded" \
    -d "grant_type=password&username=<USERNAME>&password=<PASSWORD>&scope=openid" | jq -r '.access_token')
  ```
- **Cara C — Salin Bearer Token Sesi Console (Paling Cepat untuk Dev Frontend):**
  Buka DevTools Browser pada Console (`https://localhost:9001/console`) → tab **Network** → klik request `/scim2/Me` atau `/api/server/v1/applications` → salin nilai header `Authorization: Bearer <token>`.
- **Cara D — Basic Auth (Khusus Verifikasi Cepat Lokal `curl`):**
  WSO2IS `AuthenticationValve` juga menerima `-u admin:admin` untuk verifikasi cepat lokal.

### 3.2. Contoh Pengujian `curl` (Sukses & Validasi Gagal)

```bash
# 1. Uji proteksi autentikasi (wajib 401 Unauthorized)
curl -sk -i "https://localhost:9443/api/uam-uar/v1/variables?entityGroup=UAR_FOLLOW_UP_ACTION"

# 2. Uji sukses GET dengan Bearer Token (wajib 200 OK, total: 9)
curl -sk -H "Authorization: Bearer ${ACCESS_TOKEN}" \
  "https://localhost:9443/api/uam-uar/v1/variables?entityGroup=UAR_FOLLOW_UP_ACTION&activeOnly=true"

# 3. Uji sukses Health Check & Resolusi SCIM User ID (wajib 200 OK, db: "UP")
curl -sk -H "Authorization: Bearer ${ACCESS_TOKEN}" \
  "https://localhost:9443/api/uam-uar/v1/health"

# 4. Uji validasi gagal (wajib 400 Bad Request — entityGroup kosong)
curl -sk -i -H "Authorization: Bearer ${ACCESS_TOKEN}" \
  "https://localhost:9443/api/uam-uar/v1/variables"

# 5. Uji POST + JSON payload (wajib 201 Created, atau 409 Conflict jika variableCode duplikat)
curl -sk -i -X POST "https://localhost:9443/api/uam-uar/v1/variables" \
  -H "Authorization: Bearer ${ACCESS_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{
    "entityGroup": "TEST_GROUP",
    "variableCode": "SAMPLE_ITEM",
    "variableLabel": "Sample Label",
    "sortOrder": 1,
    "isActive": true,
    "extraConfig": {}
  }'

# 6. Uji CORS Preflight dari Console Dev Origin (wajib 200 OK + Access-Control-Allow-Origin)
curl -sk -i -X OPTIONS \
  -H "Origin: https://localhost:9001" \
  -H "Access-Control-Request-Method: GET" \
  -H "Access-Control-Request-Headers: Authorization" \
  "https://localhost:9443/api/uam-uar/v1/variables"
```

---

## 4. Step-by-Step Build & Deploy ke `wso2is-7.3.1-IAM`

### 4.1. Prasyarat Toolchain Lokal
- **JDK:** OpenJDK `21.0.11` (bytecode target kompilasi Maven: Java `17`).
- **Maven:** Apache Maven `3.9.x`.
- **Instance WSO2IS Lokal (`IS_HOME`):** `/Users/alfianichsan/Project/WSO2/identity-server/wso2is-7.3.1-IAM`.

### 4.2. Build & Unit Test Maven
```bash
cd backend/uam-uar-api
mvn clean test package
```
Output artefak: **`backend/uam-uar-api/target/api#uam-uar#v1.war`** (ukuran target `< 100 KB`; pastikan tidak ada folder `WEB-INF/lib/` berisi duplikat JAR CXF/Jackson/SLF4J).

### 4.3. Hot-Deploy ke `wso2is-7.3.1-IAM`
- **Opsi 1 — Script Otomatis:**
  ```bash
  ./backend/uam-uar-api/deploy-local.sh
  ```
- **Opsi 2 — Manual Copy:**
  ```bash
  cp backend/uam-uar-api/target/api#uam-uar#v1.war \
     /Users/alfianichsan/Project/WSO2/identity-server/wso2is-7.3.1-IAM/repository/deployment/server/webapps/
  ```
> **Kapan Perlu Restart WSO2IS?**
> - **Ubah kode Java / `web.xml` lalu salin `.war`:** **TIDAK perlu restart** (*hot-redeploy* otomatis dalam ~2–3 detik).
> - **Ubah `deployment.toml`:** **Wajib 1× restart** WSO2IS (pastikan batas open-file memadai di macOS: `ulimit -n 8192`).

### 4.4. Pemantauan Log Deployment
```bash
tail -f /Users/alfianichsan/Project/WSO2/identity-server/wso2is-7.3.1-IAM/repository/logs/wso2carbon.log
```
Pastikan tidak ada `ClassNotFoundException`, `NamingException`, atau `ServletException` saat Tomcat mengekstrak `api#uam-uar#v1.war`, lalu verifikasi langsung dengan `GET https://localhost:9443/api/uam-uar/v1/health`.

### 4.5. Troubleshooting Umum

| Gejala / Error | Penyebab Umum | Solusi Cepat |
| :--- | :--- | :--- |
| **`ClassNotFoundException` / `LinkageError` pada Jackson atau SLF4J** | Dependensi di `pom.xml` lupa diberi `<scope>provided</scope>` sehingga ikut masuk `WEB-INF/lib/` dan bentrok dengan `lib/runtimes/cxf3/` | Pastikan seluruh dependensi JAX-RS, Servlet, Jackson, dan SLF4J memakai `<scope>provided</scope>` dan `<Environments>CXF3,Carbon</Environments>` terpasang di `META-INF/webapp-classloading.xml`. |
| **`500 INTERNAL_ERROR` — `DataSource not found in JNDI`** | Blok `[datasource.IAM_UAM_UAR_DB]` belum ada di `deployment.toml` atau WSO2IS belum di-restart setelah mengedit `deployment.toml` | Tambahkan `[datasource.IAM_UAM_UAR_DB]` di `deployment.toml`, restart WSO2IS 1×, lalu cek `<name>jdbc/IAM_UAM_UAR_DB</name>` di `repository/conf/datasources/master-datasources.xml`. |
| **`401 Unauthorized` pada preflight `OPTIONS` dari `localhost:9001`** | `[[resource.access_control]]` memakai `http_method = "all"` sehingga `OPTIONS` ikut diamankan | Ganti menjadi `http_method = "GET,POST,PUT,PATCH,DELETE"` pada `deployment.toml` lalu restart WSO2IS 1×. |
| **`404 Not Found` pada `/t/carbon.super/api/uam-uar/v1/*`** | `TenantContextRewriteValve` mencocokkan `/api/` lebih dulu sebelum `/api/uam-uar/v1/` | Tambahkan `[tenant_context.rewrite]` dengan `custom_webapps = ["/api/uam-uar/v1/"]` di `deployment.toml` lalu restart WSO2IS 1×. |
| **`IOException: Exception in opening zip file` saat startup WSO2IS di macOS** | Batas file descriptor `ulimit -n` shell terlalu rendah (default `256`) untuk ratusan OSGi bundle | Jalankan `ulimit -n 8192` sebelum mengeksekusi `bin/wso2server.sh`. |
| **Remote Debugging JVM (opsional)** | Butuh breakpoint di kode Java `.war` | Jalankan `ulimit -n 8192 && sh bin/wso2server.sh --debug 5005`, lalu attach Remote JVM Debug IDE ke `localhost:5005`. |
