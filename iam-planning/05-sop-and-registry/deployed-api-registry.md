# Deployed Backend API Living Registry — IAM-Telin (`api#uam-uar#v1.war`)

> **Dokumen Hidup (*Living Registry*)** — Inventaris resmi seluruh endpoint Backend REST API IAM-Telin yang **sudah selesai diimplementasikan, di-deploy, dan terverifikasi *live*** pada WSO2 Identity Server v7.3.1.
> Untuk panduan pengembangan, pengujian, build, dan deploy endpoint baru, lihat [sop-backend-war-wso2is.md](./sop-backend-war-wso2is.md).

---

## 1. Metadata Deployment Aktif

| Atribut | Nilai Aktual |
| :--- | :--- |
| **Artefak `.war`** | `api#uam-uar#v1.war` (source: [`backend/uam-uar-api/`](../../backend/uam-uar-api/pom.xml)) |
| **Base URL** | `https://<IS_HOST>:9443/api/uam-uar/v1` *(lokal: `https://localhost:9443/api/uam-uar/v1`)* |
| **Tenant-Qualified URL** | `https://<IS_HOST>:9443/t/{tenantDomain}/api/uam-uar/v1` *(via `[tenant_context.rewrite] custom_webapps`)* |
| **Target Runtime Server** | `wso2is-7.3.1-IAM` (Embedded Tomcat `9.0.113`, CXF `3.5.11`, OpenJDK `21.0.11`) |
| **Database & JNDI** | PostgreSQL `16.14` — database `shared_db` via `jdbc/IAM_UAM_UAR_DB` (fallback `jdbc/SHARED_DB`) |
| **Auth Mechanism** | WSO2IS `AuthenticationValve` (`Authorization: Bearer <token>` / Basic Auth dev) + `ActorContextResolver` |
| **Task Terakhir Ter-deploy** | **`P2-06`** (Seluruh Domain Backend 0–5 LIVE: Variables + PIC + UAM + UAR + Dashboard & Audit Logs) |
| **Last Updated** | `2026-12-08` |

---

## 2. Protokol Pemeliharaan Dokumen (*Living Document Protocol*)

> **Aturan Wajib (*Definition of Done* Fase 2):**
> Setiap kali sebuah task backend baru (`P2-03`, `P2-04`, `P2-05`, `P2-06`, maupun revisi endpoint berikutnya) selesai dibuat dan di-deploy ke `wso2is-7.3.1-IAM`, engineer/agent **WAJIB langsung memperbarui dokumen ini** sebelum menandai task selesai (`[x]`) di [planning-workflow.md](../03-planning/planning-workflow.md):
> 1. Perbarui `Task Terakhir Ter-deploy` dan `Last Updated` pada **Section 1**.
> 2. Tambahkan seluruh endpoint baru pada **Section 3 (`Deployed Endpoints Summary`)**.
> 3. Tambahkan blok spesifikasi detail + contoh payload JSON + perintah `curl` verifikasi pada **Section 4**.
> 4. Pindahkan domain terkait keluar dari tabel **Section 5 (`Upcoming Planned Domains`)**.

---

## 3. Tabel Master API yang Sudah Live (`Deployed Endpoints Summary`)

| No | Domain | Method | Endpoint Path | Resource Handler | Tabel DB Terkait | Task ID | Status |
| :-: | :--- | :---: | :--- | :--- | :--- | :---: | :---: |
| 1 | System / Ops | `GET` | `/api/uam-uar/v1/health` | `HealthResource#health` | *(cek koneksi `SELECT 1` ke `shared_db`)* | `P2-02` | **LIVE** |
| 2 | Domain 0 — General Variables (LoV) | `GET` | `/api/uam-uar/v1/variables` | `VariablesResource#listVariables` | `m_general_variable` | `P2-02` | **LIVE** |
| 3 | Domain 0 — General Variables (LoV) | `POST` | `/api/uam-uar/v1/variables` | `VariablesResource#createVariable` | `m_general_variable` | `P2-02` | **LIVE** |
| 4 | Domain 0 — General Variables (LoV) | `PUT` | `/api/uam-uar/v1/variables/{id}` | `VariablesResource#updateVariable` | `m_general_variable` | `P2-02` | **LIVE** |
| 5 | Domain 1 — Application PIC | `GET` | `/api/uam-uar/v1/applications/pic` | `ApplicationPicResource#listPics` | `application_pic_config`, `pic_approval_steps` | `P2-03` | **LIVE** |
| 6 | Domain 1 — Application PIC | `GET` | `/api/uam-uar/v1/applications/{applicationId}/pic` | `ApplicationPicResource#getPic` | `application_pic_config`, `pic_approval_steps` | `P2-03` | **LIVE** |
| 7 | Domain 1 — Application PIC | `PUT` | `/api/uam-uar/v1/applications/{applicationId}/pic` | `ApplicationPicResource#putPic` | `application_pic_config`, `pic_approval_steps`, `pic_config_audit_logs` | `P2-03` | **LIVE** |
| 8 | Domain 1 — Application PIC | `GET` | `/api/uam-uar/v1/applications/{applicationId}/pic/history` | `ApplicationPicResource#getHistory` | `pic_config_audit_logs`, `application_pic_config` | `P2-03` | **LIVE** |
| 9 | Domain 2 — UAM | `GET` | `/api/uam-uar/v1/uam/positions` | `UamResource#listPositions` | `public.hr_user` (`position_short_name`) | `P2-04` | **LIVE** |
| 10 | Domain 2 — UAM | `GET` | `/api/uam-uar/v1/applications/{applicationId}/uam/matrix` | `ApplicationUamResource#getMatrix` | `position_role_matrix`, `public.hr_user` | `P2-04` | **LIVE** |
| 11 | Domain 2 — UAM | `GET` | `/api/uam-uar/v1/uam/requests` | `UamResource#listRequests` | `uam_request`, `pic_approval_steps` | `P2-04` | **LIVE** |
| 12 | Domain 2 — UAM | `POST` | `/api/uam-uar/v1/uam/requests` | `UamResource#createRequest` | `uam_request`, `uam_request_items`, `uam_approval_logs` | `P2-04` | **LIVE** |
| 13 | Domain 2 — UAM | `GET` | `/api/uam-uar/v1/uam/requests/{requestId}` | `UamResource#getRequestDetail` | `uam_request`, `uam_request_items`, `uam_approval_logs` | `P2-04` | **LIVE** |
| 14 | Domain 2 — UAM | `PATCH` | `/api/uam-uar/v1/uam/requests/{requestId}` | `UamResource#patchRequestMatrix` | `uam_request`, `uam_request_items`, `uam_approval_logs` (`REVISE`) | `P2-04` | **LIVE** |
| 15 | Domain 2 — UAM | `POST` | `/api/uam-uar/v1/uam/requests/{requestId}/actions` | `UamResource#performAction` | `uam_request`, `uam_request_items`, `uam_approval_logs`, `position_role_matrix` | `P2-04` | **LIVE** |
| 16 | Domain 2 — UAM | `GET` | `/api/uam-uar/v1/uam/requests/{requestId}/export` | `UamResource#exportCsv` | `uam_request`, `uam_request_items` | `P2-04` | **LIVE** |
| 17 | Domain 3 — UAR | `GET` | `/api/uam-uar/v1/applications/{applicationId}/users` | `ApplicationUarResource#listAppUsers` | `public.iam_user_application_access`, `public.hr_user`, `position_role_matrix` | `P2-05` | **LIVE** |
| 18 | Domain 3 — UAR | `GET` | `/api/uam-uar/v1/uar/campaigns` | `UarResource#listCampaigns` | `uar_campaign`, `uar_review_item` | `P2-05` | **LIVE** |
| 19 | Domain 3 — UAR | `POST` | `/api/uam-uar/v1/uar/campaigns` | `UarResource#createCampaign` | `uar_campaign`, `uar_review_item`, `uar_approval_logs`, `application_pic_config` | `P2-05` | **LIVE** |
| 20 | Domain 3 — UAR | `GET` | `/api/uam-uar/v1/uar/campaigns/{campaignId}/items` | `UarResource#getCampaignItems` | `uar_campaign`, `uar_review_item`, `uar_approval_logs` *(JSON & `?format=csv`)* | `P2-05` | **LIVE** |
| 21 | Domain 3 — UAR | `PATCH` | `/api/uam-uar/v1/uar/campaigns/{campaignId}/items` | `UarResource#patchItems` | `uar_review_item`, `uar_campaign`, `uar_approval_logs` (`REVISE`), `m_general_variable` | `P2-05` | **LIVE** |
| 22 | Domain 3 — UAR | `POST` | `/api/uam-uar/v1/uar/campaigns/{campaignId}/actions` | `UarResource#performAction` | `uar_campaign`, `uar_review_item`, `uar_approval_logs`, `user_application_status_logs` | `P2-05` | **LIVE** |
| 23 | Domain 4 — Dashboard | `GET` | `/api/uam-uar/v1/dashboard/summary` | `DashboardResource#getSummary` | `uam_request`, `uar_campaign`, `uar_review_item`, `pic_approval_steps` | `P2-06` | **LIVE** |
| 24 | Domain 4 — Dashboard | `GET` | `/api/uam-uar/v1/dashboard/applications` | `DashboardResource#getApplications` | `application_pic_config`, `pic_approval_steps`, `uam_request`, `uar_campaign` | `P2-06` | **LIVE** |
| 25 | Domain 5 — Audit Logs | `GET` | `/api/uam-uar/v1/audit-logs` | `AuditLogResource#listAuditLogs` | `pic_config_audit_logs`, `uam_approval_logs`, `uar_approval_logs`, `user_application_status_logs` *(JSON & `?format=csv`)* | `P2-06` | **LIVE** |

---

## 4. Spesifikasi Detail Endpoint yang Sudah Live

### 4.1. `GET /api/uam-uar/v1/health`
- **Fungsi:** Memverifikasi ketersediaan webapp `api#uam-uar#v1.war`, konektivitas JNDI Datasource PostgreSQL `shared_db` (`SELECT 1`), serta resolusi konteks aktor login (`userId` SCIM UUID, `username`, `tenantDomain`) dari `PrivilegedCarbonContext`.
- **Handler:** [`HealthResource.java`](../../backend/uam-uar-api/src/main/java/id/telin/iam/uamuar/resource/HealthResource.java)
- **Header Wajib:** `Authorization: Bearer <WSO2IS_ACCESS_TOKEN>` (atau Basic Auth lokal `-u admin:admin`).
- **Response `200 OK` (Aktual Terverifikasi):**
  ```json
  {
    "status": "UP",
    "db": "UP",
    "service": "iam-telin-uam-uar-api",
    "actor": {
      "tenantDomain": "carbon.super",
      "username": "admin",
      "userId": "9366a8c8-fcff-4e4c-84b8-eb4e8e80d2e7"
    }
  }
  ```
- **Error Response:** `401 Unauthorized` (tanpa kredensial valid), `500 INTERNAL_ERROR` (bila koneksi DB gagal).
- **Verifikasi `curl`:**
  ```bash
  curl -sk -u admin:admin "https://localhost:9443/api/uam-uar/v1/health"
  ```

---

### 4.2. `GET /api/uam-uar/v1/variables`
- **Fungsi:** Mengambil daftar parameter umum / *List of Value* (LoV) dinamis dari tabel `m_general_variable` berdasarkan `entityGroup` terurut menurut `sort_order ASC, variable_code ASC`. Konsumen utama: dropdown **9 opsi Tindak Lanjut UAR** (`entityGroup=UAR_FOLLOW_UP_ACTION`), `SYSTEM_SLA_CONFIG`, dan `APP_PERIOD_TYPE`.
- **Handler:** [`VariablesResource.java`](../../backend/uam-uar-api/src/main/java/id/telin/iam/uamuar/resource/VariablesResource.java) → `GeneralVariableService#list` → `GeneralVariableRepository#findByEntityGroup`
- **Header Wajib:** `Authorization: Bearer <WSO2IS_ACCESS_TOKEN>`
- **Query Parameters:**
  - `entityGroup` *(String, wajib)* — misal `UAR_FOLLOW_UP_ACTION`, `SYSTEM_SLA_CONFIG`, `APP_PERIOD_TYPE`.
  - `activeOnly` *(boolean, opsional, default `true`)* — bila `true`, hanya mengembalikan item `is_active = TRUE`.
- **Response `200 OK` (Ringkasan Aktual Terverifikasi — 9 Opsi English `UAR_FOLLOW_UP_ACTION`):**
  ```json
  {
    "entityGroup": "UAR_FOLLOW_UP_ACTION",
    "total": 9,
    "items": [
      {
        "id": "238086fb-b815-45f4-8414-78dcafc91e1e",
        "entityGroup": "UAR_FOLLOW_UP_ACTION",
        "variableCode": "OK_ACCORDING_TO_ASSIGNMENT",
        "variableLabel": "OK according to assignment",
        "description": "User tetap aktif sesuai penugasan (wajib BA Penugasan maks. 1 tahun untuk User Review).",
        "sortOrder": 1,
        "isActive": true,
        "extraConfig": { "maxBaOneYear": true, "requiresBaForUserReview": true }
      },
      {
        "id": "04c4efaf-6286-4822-8193-94f3bf5e7e11",
        "entityGroup": "UAR_FOLLOW_UP_ACTION",
        "variableCode": "DELETE_USER_FROM_APPLICATION",
        "variableLabel": "Delete User from Application",
        "description": "Menghapus/menonaktifkan akses user dari aplikasi secara langsung tanpa mengubah Position maupun Role.",
        "sortOrder": 9,
        "isActive": true,
        "extraConfig": { "fullDeactivate": true, "directAppUserRemoval": true }
      }
    ]
  }
  ```
- **Error Response (`400 Bad Request` bila `entityGroup` kosong — Aktual Terverifikasi):**
  ```json
  {
    "error": "VALIDATION_ERROR",
    "message": "Parameter query 'entityGroup' wajib diisi.",
    "field": "entityGroup"
  }
  ```
- **Verifikasi `curl`:**
  ```bash
  curl -sk -u admin:admin \
    "https://localhost:9443/api/uam-uar/v1/variables?entityGroup=UAR_FOLLOW_UP_ACTION&activeOnly=true"
  ```

---

### 4.3. `POST /api/uam-uar/v1/variables`
- **Fungsi:** Menambahkan item parameter/LoV baru ke tabel `m_general_variable` dengan mencatat `created_by` & `updated_by` dari `actor.userId()`.
- **Handler:** [`VariablesResource.java`](../../backend/uam-uar-api/src/main/java/id/telin/iam/uamuar/resource/VariablesResource.java) → `GeneralVariableService#create` → `GeneralVariableRepository#insert`
- **Header Wajib:** `Authorization: Bearer <WSO2IS_ACCESS_TOKEN>`, `Content-Type: application/json`
- **Request Payload JSON:**
  ```json
  {
    "entityGroup": "UAR_FOLLOW_UP_ACTION",
    "variableCode": "CUSTOM_TEMP_SUSPEND",
    "variableLabel": "Temporary Suspend",
    "description": "Penonaktifan sementara sesuai ketentuan internal.",
    "sortOrder": 10,
    "isActive": true,
    "extraConfig": { "fullDeactivate": true }
  }
  ```
- **Response `201 Created`:** Mengembalikan objek `GeneralVariableDto` lengkap dengan UUID `id` baru.
- **Error Responses:**
  - `400 Bad Request` (`VALIDATION_ERROR`) — `entityGroup`, `variableCode`, atau `variableLabel` kosong / JSON tidak valid.
  - `409 Conflict` (`DUPLICATE_VARIABLE`, `field: "variableCode"`) — pasangan `(entity_group, variable_code)` sudah ada.
- **Verifikasi `curl`:**
  ```bash
  curl -sk -X POST -u admin:admin \
    -H "Content-Type: application/json" \
    -d '{"entityGroup":"APP_PERIOD_TYPE","variableCode":"SEMI_ANNUAL","variableLabel":"Semi-Annual","sortOrder":3,"isActive":true,"extraConfig":{}}' \
    "https://localhost:9443/api/uam-uar/v1/variables"
  ```

---

### 4.4. `PUT /api/uam-uar/v1/variables/{id}`
- **Fungsi:** Memperbarui `variableLabel`, `description`, `sortOrder`, `isActive`, dan `extraConfig` pada item `m_general_variable` berdasarkan UUID `id` (termasuk menonaktifkan opsi via `"isActive": false` tanpa merusak riwayat `uar_review_item`).
- **Handler:** [`VariablesResource.java`](../../backend/uam-uar-api/src/main/java/id/telin/iam/uamuar/resource/VariablesResource.java) → `GeneralVariableService#update` → `GeneralVariableRepository#update`
- **Header Wajib:** `Authorization: Bearer <WSO2IS_ACCESS_TOKEN>`, `Content-Type: application/json`
- **Path Parameter:** `id` *(UUID, wajib)*
- **Request Payload JSON:**
  ```json
  {
    "variableLabel": "Temporary Suspend (Updated)",
    "description": "Diperbarui sesuai kebijakan akses terbaru.",
    "sortOrder": 10,
    "isActive": false,
    "extraConfig": { "fullDeactivate": true }
  }
  ```
- **Response `200 OK`:** Mengembalikan objek `GeneralVariableDto` terbaru.
- **Error Responses:**
  - `400 Bad Request` (`VALIDATION_ERROR`) — format UUID `id` tidak valid atau `variableLabel` kosong.
  - `404 Not Found` (`NOT_FOUND`) — `id` tidak ditemukan di `m_general_variable`.
- **Verifikasi `curl`:**
  ```bash
  curl -sk -X PUT -u admin:admin \
    -H "Content-Type: application/json" \
    -d '{"variableLabel":"Quarterly (Triwulanan)","description":"Pilihan tipe periode triwulanan pada konfigurasi aplikasi.","sortOrder":1,"isActive":true,"extraConfig":{"defaultFor":"UAM"}}' \
    "https://localhost:9443/api/uam-uar/v1/variables/<VARIABLE_UUID>"
  ```

---

### 4.4b. `GET /api/uam-uar/v1/applications/pic`
- **Fungsi:** Mengembalikan seluruh konfigurasi PIC yang tersimpan pada `application_pic_config` + `pic_approval_steps` untuk tenant aktif dalam 1 request tunggal (anti N+1), mendukung filter opsional `?module=UAM` atau `?module=UAR`. Digunakan langsung oleh `apps/console/src/pages/uam/` (`useConfiguredUamPics`).
- **Handler:** [`ApplicationPicResource.java`](../../backend/uam-uar-api/src/main/java/id/telin/iam/uamuar/resource/ApplicationPicResource.java) → `ApplicationPicService#listPics` → `ApplicationPicRepository#findAllByTenant`
- **Query Parameters:** `module` *(opsional: `UAM` | `UAR`)*.
- **Verifikasi `curl`:**
  ```bash
  curl -sk -u admin:admin "https://localhost:9443/api/uam-uar/v1/applications/pic?module=UAM"
  ```

---

### 4.5. `GET /api/uam-uar/v1/applications/{applicationId}/pic`
- **Fungsi:** Membaca konfigurasi PIC aktif (Drafter UAM/UAR, rantai `aoSteps 1..N` & `bpoSteps 1..N`, tipe periode `uamPeriodType`/`uarPeriodType`, dan `version`) untuk aplikasi tertentu. Bila belum pernah disimpan, mengembalikan default bersih (`version: 0`, `aoSteps: []`, `bpoSteps: []`, `uamPeriodType: "QUARTERLY"`, `uarPeriodType: "MONTHLY"`).
- **Handler:** [`ApplicationPicResource.java`](../../backend/uam-uar-api/src/main/java/id/telin/iam/uamuar/resource/ApplicationPicResource.java) → `ApplicationPicService#getPic` → `ApplicationPicRepository#findByApplicationId`
- **Header Wajib:** `Authorization: Bearer <WSO2IS_ACCESS_TOKEN>`
- **Response `200 OK` (Aktual Terverifikasi):**
  ```json
  {
    "applicationId": "app-01",
    "tenantDomain": "carbon.super",
    "version": 1,
    "permissions": { "canView": true, "canUpdate": true },
    "drafterUAM": "u-drafter-uam",
    "drafterUAR": "u-drafter-uar",
    "uamPeriodType": "QUARTERLY",
    "uarPeriodType": "MONTHLY",
    "aoSteps": [{ "id": "24d8fdf8-2d82-4488-86a7-9d6bc78802a8", "stepOrder": 1, "userId": "u-ao-1" }],
    "bpoSteps": [{ "id": "2fcd5230-7419-4ad8-84c1-cdbb1d068908", "stepOrder": 1, "userId": "u-bpo-1" }]
  }
  ```
- **Verifikasi `curl`:**
  ```bash
  curl -sk -u admin:admin "https://localhost:9443/api/uam-uar/v1/applications/<APPLICATION_ID>/pic"
  ```

---

### 4.6. `PUT /api/uam-uar/v1/applications/{applicationId}/pic`
- **Fungsi:** Menyimpan/memperbarui konfigurasi PIC dan tipe periode secara atomik dalam 1 transaksi DB (`application_pic_config` + `pic_approval_steps` + `pic_config_audit_logs`), menegakkan **SoD Mutual Exclusion (`422`)**, anti-`demo-*` (`400`), kelengkapan blok UAM/UAR (`400`), dan ***optimistic locking* (`409`)**.
- **Handler:** [`ApplicationPicResource.java`](../../backend/uam-uar-api/src/main/java/id/telin/iam/uamuar/resource/ApplicationPicResource.java) → `ApplicationPicService#savePic` → `ApplicationPicRepository#saveAtomic`
- **Header Wajib:** `Authorization: Bearer <WSO2IS_ACCESS_TOKEN>`, `Content-Type: application/json`
- **Request Payload JSON:**
  ```json
  {
    "version": 0,
    "drafterUAM": "u-drafter-uam",
    "drafterUAR": "u-drafter-uar",
    "uamPeriodType": "QUARTERLY",
    "uarPeriodType": "MONTHLY",
    "aoSteps": [{ "stepOrder": 1, "userId": "u-ao-1" }],
    "bpoSteps": [{ "stepOrder": 1, "userId": "u-bpo-1" }]
  }
  ```
- **Error Responses (Aktual Terverifikasi):**
  - `422 Unprocessable Entity` (`SOD_MUTUAL_EXCLUSION_VIOLATION`, `field: "aoSteps[0].userId"` / `"bpoSteps[i].userId"`)
  - `409 Conflict` (`VERSION_CONFLICT`, `field: "version"`)
  - `400 Bad Request` (`VALIDATION_ERROR`)
- **Verifikasi `curl`:**
  ```bash
  curl -sk -X PUT -u admin:admin -H "Content-Type: application/json" \
    -d '{"version":0,"drafterUAM":"u-drafter-uam","uamPeriodType":"QUARTERLY","aoSteps":[{"stepOrder":1,"userId":"u-ao-1"}]}' \
    "https://localhost:9443/api/uam-uar/v1/applications/<APPLICATION_ID>/pic"
  ```

---

### 4.7. `GET /api/uam-uar/v1/applications/{applicationId}/pic/history`
- **Fungsi:** Mengambil riwayat perubahan konfigurasi PIC (`pic_config_audit_logs`) terurut `changed_at DESC` beserta `oldSnapshot` dan `newSnapshot` JSONB.
- **Handler:** [`ApplicationPicResource.java`](../../backend/uam-uar-api/src/main/java/id/telin/iam/uamuar/resource/ApplicationPicResource.java) → `ApplicationPicService#getHistory` → `ApplicationPicRepository#findHistory`
- **Query Parameters:** `page` (default `0`), `limit` (default `20`, maks `100`).
- **Response `200 OK` (Aktual Terverifikasi):**
  ```json
  {
    "total": 2,
    "page": 0,
    "limit": 20,
    "items": [
      {
        "id": "357ac577-7b38-4ac7-a4a5-a8680b6d18bd",
        "changedAt": "2026-12-08T09:07:57.923115Z",
        "changedBy": { "id": "9366a8c8-fcff-4e4c-84b8-eb4e8e80d2e7", "displayName": "9366a8c8-fcff-4e4c-84b8-eb4e8e80d2e7" },
        "oldSnapshot": { "uamPeriodType": "QUARTERLY", "aoSteps": [{ "stepOrder": 1, "userId": "u-ao-1" }] },
        "newSnapshot": { "uamPeriodType": "MONTHLY", "aoSteps": [{ "stepOrder": 1, "userId": "u-ao-1" }, { "stepOrder": 2, "userId": "u-ao-2" }] }
      }
    ]
  }
  ```
- **Verifikasi `curl`:**
  ```bash
  curl -sk -u admin:admin "https://localhost:9443/api/uam-uar/v1/applications/<APPLICATION_ID>/pic/history?page=0&limit=20"
  ```

---

### 4.8. `GET /api/uam-uar/v1/uam/positions`
- **Fungsi:** Mengembalikan daftar master unik `Position` langsung dari tabel existing `public.hr_user` (`SELECT DISTINCT TRIM(position_short_name) AS position_short_name FROM public.hr_user WHERE position_short_name IS NOT NULL AND TRIM(position_short_name) <> '' ORDER BY position_short_name ASC`, **602 nilai unik** di `shared_db`). Menjadi sumber data live tunggal sumbu-Y matriks UAM pada `apps/console/src/pages/uam/` (`useUamPositions`, tanpa fallback dummy).
- **Handler:** [`UamResource.java`](../../backend/uam-uar-api/src/main/java/id/telin/iam/uamuar/resource/UamResource.java) → `UamService#listPositions` → `UamRepository#findDistinctPositions`
- **Header Wajib:** `Authorization: Bearer <WSO2IS_ACCESS_TOKEN>` (atau Basic Auth saat smoke-test CLI)
- **Query Parameters:**
  - `search` *(opsional, string)* — Filter `ILIKE` case-insensitive pada `TRIM(position_short_name)`.
  - `limit` *(opsional, integer, maks `2000`)* — Batas jumlah baris yang dikembalikan.
- **Response `200 OK` (Aktual Terverifikasi dari `shared_db`):**
  ```json
  {
    "total": 3,
    "items": [
      { "id": "ACCOUNT EXECUTIVE", "positionShortName": "ACCOUNT EXECUTIVE" },
      { "id": "ACCOUNT MGR", "positionShortName": "ACCOUNT MGR" },
      { "id": "ACCOUNT MGR ENLA SALES", "positionShortName": "ACCOUNT MGR ENLA SALES" }
    ]
  }
  ```
- **CORS & Tenant Path:** Terverifikasi `OPTIONS` preflight `200 OK` untuk origin `https://localhost:9001` (`Access-Control-Allow-Credentials: true`), aktif pada `/api/uam-uar/v1/uam/positions` maupun `/t/carbon.super/api/uam-uar/v1/uam/positions`.
- **Verifikasi `curl`:**
  ```bash
  curl -sk -u admin:admin "https://localhost:9443/api/uam-uar/v1/uam/positions?limit=3"
  curl -sk -u admin:admin "https://localhost:9443/api/uam-uar/v1/uam/positions?search=CASH"
  ```

---

### 4.9. `GET /api/uam-uar/v1/applications/{applicationId}/uam/matrix`
- **Fungsi:** Mengembalikan matriks boolean aktif (`positionShortName × roleId`) menggabungkan `DISTINCT TRIM(hr_user.position_short_name)` dengan `position_role_matrix` (`is_active = TRUE`), mendukung `?search=`.
- **Handler:** [`ApplicationUamResource.java`](../../backend/uam-uar-api/src/main/java/id/telin/iam/uamuar/resource/ApplicationUamResource.java) → `UamService#getMatrix`
- **Verifikasi `curl`:**
  ```bash
  curl -sk -u admin:admin "https://localhost:9443/api/uam-uar/v1/applications/<APPLICATION_ID>/uam/matrix?search=CASH"
  ```

---

### 4.10. `GET /api/uam-uar/v1/uam/requests` & `POST /api/uam-uar/v1/uam/requests`
- **Fungsi:**
  - `GET`: Daftar tiket UAM paginated (`applicationId`, `status`, `requestType`, `mineOnly`, `search`, `page`, `limit`).
  - `POST`: Membuat tiket UAM baru (`Draft` step `0` atau `submitImmediately: true` → `Pending` step `1`) oleh `drafter_uam_user_id` (`403` bila bukan Drafter UAM), otomatis menghitung SLA tanggal 15 bulan N+1, menyimpan `uam_request_items`, dan mencatat log awal (`SAVE_DRAFT` / `SUBMIT`).
- **Handler:** [`UamResource.java`](../../backend/uam-uar-api/src/main/java/id/telin/iam/uamuar/resource/UamResource.java) → `UamService#listRequests` / `createRequest`
- **Verifikasi `curl`:**
  ```bash
  curl -sk -X POST -u admin:admin -H "Content-Type: application/json" \
    -d '{"applicationId":"<APP_ID>","name":"Review Matriks Q4 2026","reviewYear":"2026","reviewPeriod":"Q4","submitImmediately":false,"items":[{"positionShortName":"ADMIN CASH MANAGEMENT","roleId":"role-editor","roleNameSnapshot":"Editor","granted":true}]}' \
    "https://localhost:9443/api/uam-uar/v1/uam/requests"
  ```

---

### 4.11. `GET /api/uam-uar/v1/uam/requests/{requestId}` & `PATCH /api/uam-uar/v1/uam/requests/{requestId}`
- **Fungsi:**
  - `GET`: Mengambil detail tiket UAM beserta `canEditMatrix` (Active-Holder), `allowedActions`, `items[]`, dan `history[]`.
  - `PATCH`: **Active-Holder Editing** — mengizinkan `Drafter UAM` (step `0`, `Draft`/`Returned`) atau `AO k` aktif (step `k`, `Pending`/`Returned`) memperbarui `matrixUpdates[]` secara atomik dan mencatat entri `action = 'REVISE'` di `uam_approval_logs`; menolak non-pemegang step atau tiket `Approved` dengan **`403 Forbidden`**.
- **Handler:** [`UamResource.java`](../../backend/uam-uar-api/src/main/java/id/telin/iam/uamuar/resource/UamResource.java) → `UamService#getRequestDetail` / `patchMatrix`
- **Verifikasi `curl`:**
  ```bash
  curl -sk -X PATCH -u admin:admin -H "Content-Type: application/json" \
    -d '{"matrixUpdates":[{"positionShortName":"ACCOUNT MGR","roleId":"role-viewer","roleNameSnapshot":"Viewer","granted":true}],"remarks":"Revisi matriks"}' \
    "https://localhost:9443/api/uam-uar/v1/uam/requests/<REQUEST_UUID>"
  ```

---

### 4.12. `POST /api/uam-uar/v1/uam/requests/{requestId}/actions` & `GET /api/uam-uar/v1/uam/requests/{requestId}/export`
- **Fungsi:**
  - `POST .../actions`: Menjalankan transisi `SUBMIT` / `RESUBMIT` / `APPROVE` / `RETURN` (wajib `remarks`, mundur berjenjang `step - 1`) dengan dukungan opsional `matrixUpdates[]` (auto-log `'REVISE'` sebelum transisi). Saat **Final `APPROVE`** (`step == totalSteps`), otomatis mempromosikan perubahan `GRANT`/`REVOKE` ke baseline `position_role_matrix` dan mengisi `approved_at`.
  - `GET .../export`: Mengunduh CSV UTF-8 BOM (`Content-Type: text/csv; charset=UTF-8`) dengan sanitasi anti CSV injection untuk handover manual tim IT Telin.
- **Handler:** [`UamResource.java`](../../backend/uam-uar-api/src/main/java/id/telin/iam/uamuar/resource/UamResource.java) → `UamService#performAction` / `exportCsv`
- **Verifikasi `curl`:**
  ```bash
  curl -sk -X POST -u admin:admin -H "Content-Type: application/json" \
    -d '{"action":"SUBMIT","remarks":"Siap ditinjau AO 1"}' \
    "https://localhost:9443/api/uam-uar/v1/uam/requests/<REQUEST_UUID>/actions"

  curl -sk -u admin:admin "https://localhost:9443/api/uam-uar/v1/uam/requests/<REQUEST_UUID>/export"
  ```

---

### 4.13. `GET /api/uam-uar/v1/applications/{applicationId}/users`
- **Fungsi:** Mengembalikan daftar user yang ter-mapping pada `public.iam_user_application_access` (`ACTIVE`/`INACTIVE` dari `is_enabled`) lengkap dengan data HR (`public.hr_user`) dan daftar role aktif dari `position_role_matrix`. Mendukung `?clientId=`, `?status=ALL|ACTIVE|INACTIVE`, `?search=`, `?page=`, `?limit=`.
- **Handler:** [`ApplicationUarResource.java`](../../backend/uam-uar-api/src/main/java/id/telin/iam/uamuar/resource/ApplicationUarResource.java) → `UarService#listAppUsers`
- **Verifikasi `curl`:**
  ```bash
  curl -sk -u admin:admin "https://localhost:9443/api/uam-uar/v1/applications/<APP_ID>/users?clientId=<CLIENT_ID>"
  ```

---

### 4.14. `GET /api/uam-uar/v1/uar/campaigns` & `POST /api/uam-uar/v1/uar/campaigns`
- **Fungsi:**
  - `GET`: Daftar campaign UAR terpaginasi beserta agregat `itemCounts` (`total`, `draft`, `pending`, `returned`, `approved`).
  - `POST`: Membuat campaign UAR baru oleh `drafter_uar_user_id` (`403` bila bukan Drafter UAR), menghitung SLA tanggal 15 bulan N+1, menautkan `baseline_uam_request_id` terakhir, mengisi `uar_review_item` (**1 baris per pasangan unik `User × Role`**), dan mencatat log `'POPULATE'`.
- **Handler:** [`UarResource.java`](../../backend/uam-uar-api/src/main/java/id/telin/iam/uamuar/resource/UarResource.java) → `UarService#listCampaigns` / `createCampaign`
- **Verifikasi `curl`:**
  ```bash
  curl -sk -X POST -u admin:admin -H "Content-Type: application/json" \
    -d '{"applicationId":"<APP_ID>","name":"Review Akses Des 2026","reviewYear":"2026","reviewPeriod":"12","ndeNumber":"NDE-001/IAM/2026","items":[{"targetUserId":"u-901","userName":"Andi Pratama","email":"andi@telin.net","roleId":"role-viewer","roleName":"Viewer"}]}' \
    "https://localhost:9443/api/uam-uar/v1/uar/campaigns"
  ```

---

### 4.15. `GET /api/uam-uar/v1/uar/campaigns/{campaignId}/items` & `PATCH /api/uam-uar/v1/uar/campaigns/{campaignId}/items`
- **Fungsi:**
  - `GET`: Memuat header campaign, `bpoSteps`, item review (`canEditItem`, `allowedActions`), dan `history[]`; mendukung `?search=`, `?status=`, `?page=`, `?limit=`, serta **`?format=csv`** (ekspor CSV UTF-8 BOM anti-injection).
  - `PATCH`: **Active-Holder Editing** — memvalidasi hak edit per item (`403` bagi non-pemegang step atau `Approved`) dan memvalidasi `followUpActionCode` terhadap 9 opsi aktif `m_general_variable` (`entity_group = 'UAR_FOLLOW_UP_ACTION'`, `400` bila tidak valid), serta mencatat log `'REVISE'` dengan `affected_item_ids` JSONB.
- **Handler:** [`UarResource.java`](../../backend/uam-uar-api/src/main/java/id/telin/iam/uamuar/resource/UarResource.java) → `UarService#getCampaignItems` / `exportCampaignCsv` / `patchItems`
- **Verifikasi `curl`:**
  ```bash
  curl -sk -u admin:admin "https://localhost:9443/api/uam-uar/v1/uar/campaigns/<CAMPAIGN_UUID>/items?format=csv"
  curl -sk -X PATCH -u admin:admin -H "Content-Type: application/json" \
    -d '{"updates":[{"itemId":"<ITEM_UUID>","followUpActionCode":"OK_ACCORDING_TO_ASSIGNMENT","justification":"Aktif sesuai jabatan"}]}' \
    "https://localhost:9443/api/uam-uar/v1/uar/campaigns/<CAMPAIGN_UUID>/items"
  ```

---

### 4.16. `POST /api/uam-uar/v1/uar/campaigns/{campaignId}/actions`
- **Fungsi:** Menjalankan aksi *bulk*/*partial* (`SUBMIT`, `RESUBMIT`, `APPROVE`, `RETURN`) atas subset `itemIds[]` dengan opsional `itemUpdates[]` (auto-log `'REVISE'`). Menegakkan validasi `extra_config` 9 opsi LoV pada `SUBMIT` & `APPROVE` (Role Tujuan, NDE, BA ≤ 1 tahun, `justification` wajib), Return berjenjang `step - 1` (`remarks` wajib), pencatatan `user_application_status_logs` untuk `DEACTIVATE_APP_USER`/`ACTIVATE_APP_USER` saat Final `Approved` (mengisolasi `hr_user` & `position_role_matrix`), dan agregasi ulang status `uar_campaign`.
- **Handler:** [`UarResource.java`](../../backend/uam-uar-api/src/main/java/id/telin/iam/uamuar/resource/UarResource.java) → `UarService#performAction`
- **Verifikasi `curl`:**
  ```bash
  curl -sk -X POST -u admin:admin -H "Content-Type: application/json" \
    -d '{"action":"SUBMIT","itemIds":["<ITEM_UUID_1>","<ITEM_UUID_2>"]}' \
    "https://localhost:9443/api/uam-uar/v1/uar/campaigns/<CAMPAIGN_UUID>/actions"
  ```

---

### 4.17. `GET /api/uam-uar/v1/dashboard/summary` & `GET /api/uam-uar/v1/dashboard/applications`
- **Fungsi:**
  - `GET /dashboard/summary`: Mengagregasi 8 KPI widget (*My UAM Requests*, *UAM Approvals Pending*, *My UAR Requests*, *UAR Approvals Pending*, *Draft*, *Returned*, *Approved*, *Overdue*) + `completionPercent` + daftar request lintas UAM & UAR berdasarkan `actor.userId()` dan filter (`year`, `period`, `process`, `applicationId`, `status`, `overdueOnly`).
  - `GET /dashboard/applications`: Menyediakan breakdown per aplikasi terkonfigurasi PIC (`uamPeriodType`, `uarPeriodType`, `uamTotal`, `uarTotal`, `pendingApprovals`, `overdueCount`, `userRolesInApp`).
- **Handler:** [`DashboardResource.java`](../../backend/uam-uar-api/src/main/java/id/telin/iam/uamuar/resource/DashboardResource.java) → `DashboardAndAuditService#getSummary` / `getApplications`
- **Verifikasi `curl`:**
  ```bash
  curl -sk -u admin:admin "https://localhost:9443/api/uam-uar/v1/dashboard/summary"
  curl -sk -u admin:admin "https://localhost:9443/api/uam-uar/v1/dashboard/applications"
  ```

---

### 4.18. `GET /api/uam-uar/v1/audit-logs`
- **Fungsi:** Query terpadu (`UNION ALL`) atas seluruh 4 tabel audit permanen (`PIC`, `UAM`, `UAR`, `USER_APP_STATUS`) mendukung filter `domain` (`ALL|PIC|UAM|UAR|USER_APP_STATUS`), `applicationId`, `actorUserId`, `action`, `dateFrom`, `dateTo`, pagination `page`/`limit`, dan ekspor CSV UTF-8 BOM (`?format=csv`).
- **Handler:** [`AuditLogResource.java`](../../backend/uam-uar-api/src/main/java/id/telin/iam/uamuar/resource/AuditLogResource.java) → `DashboardAndAuditService#listAuditLogs` / `exportAuditLogsCsv`
- **Verifikasi `curl`:**
  ```bash
  curl -sk -u admin:admin "https://localhost:9443/api/uam-uar/v1/audit-logs?domain=ALL&page=0&limit=20"
  curl -sk -u admin:admin "https://localhost:9443/api/uam-uar/v1/audit-logs?format=csv"
  ```

---

## 5. Status Antrean Backend (`Upcoming Planned Domains`)

Seluruh domain backend Fase 2 (**`P2-02` s.d. `P2-06` — 25 endpoint LIVE**, **24/24 JUnit 5 lulus**) dan integrasi frontend penuh (**`P2-07`** pada Tab `UAM UAR`, `UAM`, `UAR`, dan `Executive Summary`) telah selesai 100% dan terverifikasi (`tsc --noEmit` 0 error, ESLint 0 error). Proyek siap masuk ke **Fase 3 (`P3-01`–`P3-03`: Staging E2E, UAT & Production Cutover)**.
