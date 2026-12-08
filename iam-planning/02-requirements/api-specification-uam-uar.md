# Spesifikasi API UAM & UAR — Proyek IAM-Telin

> **Dokumen Spesifikasi Integrasi API** untuk proyek **IAM-Telin** berbasis **WSO2 Identity Server v7.3.x** (`apps/console` & `features/admin.applications.v1`).
> Mengacu langsung pada codebase aktual, [ai-project-knowledge-iam-telin.md](../04-knowledge-base/ai-project-knowledge-iam-telin.md), [uam-uar-analysis.md](../01-analysis/uam-uar-analysis.md), [requirement.md](./requirement.md), [shared_added_table.sql](../database/existing/shared_added_table.sql), dan skema usulan [01_uam_uar_schema.sql](../database/proposed/01_uam_uar_schema.sql).
>
> **Catatan Scope Fase Saat Ini (IAM-Telin):**
> - **AO = Application Owner**, **BPO = Business Process Owner**.
> - Workflow UAM dan UAR berhenti pada status **`Approved`** sebagai dasar **eksekusi manual oleh tim IT Telin** (endpoint Domain 5 *Remediation Execution* dicatat sebagai *future phase / optional*).
> - Endpoint PIC (`GET/PUT /api/uam-uar/v1/applications/{applicationId}/pic`) turut menyimpan tipe periode jadwal (*Set Waktu*: `uamPeriodType` & `uarPeriodType` bernilai `"QUARTERLY" | "MONTHLY"`, tanpa pilihan kuartal/bulan spesifik) secara terpisah untuk UAM dan UAR (lihat [requirement.md](./requirement.md)).

---

## 1. Ringkasan Arsitektur API (Overview)

Proyek **IAM-Telin** menggunakan pola **Hybrid API Architecture** agar tidak menduplikasi master data identitas milik WSO2IS sekaligus tidak memodifikasi database internal WSO2IS:

1. **API Ready / Reuse (WSO2IS v7.3.x Native APIs):** Dikonsumsi langsung oleh `apps/console` (dan melalui OSGi service in-JVM oleh webapp backend saat penarikan snapshot/validasi) untuk data master **User**, **Application**, **Role**, **Group**, **Profil Login**, dan **User Session**.
2. **API Needed (Custom JAX-RS Webapp `.war` Embedded di WSO2IS v7.3.1 — Tanpa Standalone Terpisah):** Layer REST API **`/api/uam-uar/v1/*`** yang dikemas sebagai **`api#uam-uar#v1.war`** (`backend/uam-uar-api/`) di dalam `<IS_HOME>/repository/deployment/server/webapps/` (Embedded Tomcat 9, `CXFNonSpringJaxrsServlet`, `<Environments>CXF3,Carbon</Environments>`) dan terhubung langsung ke PostgreSQL **`shared_db`** melalui JNDI Datasource **`jdbc/IAM_UAM_UAR_DB`** (merekonsiliasi [shared_added_table.sql](../database/existing/shared_added_table.sql) dan 12 tabel [01_uam_uar_schema.sql](../database/proposed/01_uam_uar_schema.sql)).

### Arsitektur Backend Terkunci: Custom JAX-RS Webapp (`api#uam-uar#v1.war`) di WSO2IS v7.3.1

- **Autentikasi & Otorisasi Bearer Token (Host-Level Valve):** Seluruh request `Authorization: Bearer <WSO2IS_ACCESS_TOKEN>` dari `AsgardeoSPAClient` Console divalidasi secara otomatis oleh rantai Valve global `catalina-server.xml` (`AuthenticationValve` → `AuthorizationValve` → `CORSValve` → `TenantContextRewriteValve`) berdasarkan aturan `[[resource.access_control]]` di `deployment.toml` (`context = "(.*)/api/uam-uar/v1/(.*)"`, `secure = true`, `http_method = "all"`).
- **Ekstraksi Konteks Aktor (In-JVM, Anti-Spoofing):** Webapp mengambil `AuthenticatedUser` dari `IdentityContext` / `PrivilegedCarbonContext` lalu menyelesaikan SCIM `userId` via `RealmService` / `AbstractUserStoreManager` dan mencocokkannya dengan `application_pic_config` & `pic_approval_steps` (`Drafter UAM/UAR`, `AO k`, `BPO k`).
- **Koneksi Database PostgreSQL (`shared_db`):** Lookup JNDI `jdbc/IAM_UAM_UAR_DB` (`[datasource.IAM_UAM_UAR_DB]` di `deployment.toml`, fallback `jdbc/SHARED_DB`, menggunakan driver `postgresql-42.7.15.jar` bawaan) dengan plain JDBC `PreparedStatement` (tanpa Spring/ORM).
- **Hot-Redeploy & CORS:** Salin `api#uam-uar#v1.war` ke `repository/deployment/server/webapps/` untuk hot-redeploy ~2–3 detik; `[cors]` di `deployment.toml` sudah mengizinkan `https://localhost:9001` & `https://localhost:9000`.

```mermaid
flowchart LR
    FE["Frontend Console (apps/console: UAM, UAR, Dashboard, Tab UAM UAR)"]
    subgraph WSO2JVM["WSO2 Identity Server v7.3.1 (Embedded Tomcat 9 + OSGi JVM)"]
        VALVE["AuthenticationValve + AuthorizationValve + CORSValve + TenantRewrite"]
        NATIVE["WSO2IS Native APIs & OSGi Services (SCIM2 Users/Roles/Groups, Applications)"]
        WAR["Custom JAX-RS Webapp: api#uam-uar#v1.war (CXFNonSpringJaxrsServlet)"]
    end
    DB[("PostgreSQL shared_db (6 Tabel Existing + 12 Tabel Governance via JNDI jdbc/IAM_UAM_UAR_DB)")]

    FE -- "Bearer Token: /scim2/*, /api/server/v1/*" --> VALVE
    FE -- "Bearer Token: /api/uam-uar/v1/*" --> VALVE
    VALVE --> NATIVE
    VALVE --> WAR
    WAR -- "OSGi In-JVM Lookup (Users, Apps, Roles)" --> NATIVE
    WAR -- "Plain JDBC Transactional Read / Write" --> DB
```

---

## 2. Bagian A — API Ready / Reuse (Bawaan WSO2 Identity Server v7.3.x)

Seluruh **12 endpoint** berikut sudah tersedia secara *native* di WSO2IS v7.3.x beserta client/hook-nya di repository ini, sehingga **tidak perlu dibangun ulang**.

### 2.1. Tabel Ringkasan API Reuse

| No | Domain / Modul | Method | Endpoint WSO2IS | Hook / Service di Codebase | Keperluan & Penggunaan di UAM / UAR |
| :-: | :--- | :---: | :--- | :--- | :--- |
| 1 | Manajemen & Pencarian User | `GET` | `/scim2/Users` | `useUsersList`, `getUsersList` (`features/admin.users.v1/api/users.ts`) | Pencarian user WSO2 secara debounced pada `ApplicationPICUserPicker` (Drafter, AO, BPO) serta penarikan daftar user aktif saat *Populate* UAR. |
| 2 | Manajemen & Pencarian User | `GET` | `/scim2/Users/{id}` | `useUserDetails`, `getUserDetails` (`features/admin.users.v1/api/users.ts`) | Membaca detail profil & atribut user (email, unit/department, status akun, `lastLogonTime`) untuk validasi PIC dan kelengkapan item UAR. |
| 3 | Manajemen & Pencarian User | `PATCH` | `/scim2/Users/{id}` | `updateUserInfo` (`features/admin.users.v1/api/users.ts`) | Menonaktifkan/mengunci akun user pada remediation UAR (misal rekomendasi `Delete due to retirement` atau `Delete for not logging in > 90 days`). |
| 4 | Profil & Konteks Sesi Login | `GET` | `/scim2/Me` | `useProfileInfo`, `getProfileInfo` (`features/admin.users.v1/api/profile.ts`) | Mengidentifikasi user yang sedang login untuk menentukan peran nyata (`Drafter` / `AO` / `BPO`) dan filter *My Requests / Approvals* di Executive Summary. |
| 5 | Sesi Pengguna (Remediation) | `DELETE` | `/api/users/v1/{userId}/sessions` | `terminateAllUserSessions` (`features/admin.users.v1/api/users.ts`) | Memutus seluruh sesi aktif pengguna secara langsung setelah akses dicabut (`Revoke` / `Delete*`) pada UAM atau UAR. |
| 6 | Katalog Aplikasi | `GET` | `/api/server/v1/applications` | `useApplicationList`, `getApplicationList` (`features/admin.applications.v1/api/application.ts`) | Sumber utama daftar aplikasi nyata pada halaman UAM, UAR, dan kartu *My Application Account* di Executive Summary. |
| 7 | Katalog Aplikasi | `GET` | `/api/server/v1/applications/{id}` | `useGetApplication`, `getApplicationDetails` (`features/admin.applications.v1/api/`) | Membaca metadata aplikasi pada halaman detail aplikasi termasuk konteks Tab **UAM UAR** (`#tab=application-pic`). |
| 8 | Manajemen Role & Hak Akses | `GET` | `/scim2/v2/Roles` | `useGetApplicationRolesByAudience`, `useGetRolesList` (`features/admin.roles.v2/api/`) | Menarik daftar role spesifik per aplikasi (`?filter=audience.value eq {appId}`) sebagai kolom matriks UAM dan sumber snapshot UAR. |
| 9 | Manajemen Role & Hak Akses | `GET` | `/scim2/v3/Roles/{roleId}` | `getRoleByIdV3`, `useGetRoleById` (`features/admin.roles.v2/api/roles.ts`) | Membaca daftar user & group yang saat ini memiliki suatu role untuk membangun matriks `Position × Role` dan daftar item UAR. |
| 10 | Manajemen Role & Hak Akses | `PATCH` | `/scim2/v3/Roles/{roleId}/Users` | `updateUsersForRole` (`features/admin.roles.v2/api/roles.ts`) | Eksekusi otomatis pemberian (`add`) atau pencabutan (`remove`) role pada user setelah final approval UAM/UAR tercapai. |
| 11 | Manajemen Group | `GET` | `/scim2/Groups` | `useGroupList`, `getGroupList` (`features/admin.groups.v1/api/groups.ts`) | Membaca daftar grup/unit organisasi untuk pemetaan akses berbasis grup dan pelengkap metadata review. |
| 12 | Manajemen Role & Group | `PATCH` | `/scim2/v3/Roles/{roleId}/Groups` | `assignGroupstoRoles` (`features/admin.roles.v2/api/roles.ts`) | Eksekusi penambahan/pencabutan relasi group terhadap role aplikasi bila model otorisasi aplikasi menggunakan group-to-role. |

### 2.2. Pengelompokan Penggunaan di Modul IAM-Telin
- **Manajemen & Pencarian User (`/scim2/Users`):** Sudah aktif digunakan di [application-pic-user-picker.tsx](../../features/admin.applications.v1/components/settings/application-pic-user-picker.tsx) dengan filter SCIM `userName co "<escapedQuery>"` dan menjadi sumber user valid (menolak ID placeholder `demo-*`).
- **Katalog Aplikasi (`/api/server/v1/applications`):** Sudah aktif digunakan di [uam/index.tsx](../../apps/console/src/pages/uam/index.tsx) dan [uar/index.tsx](../../apps/console/src/pages/uar/index.tsx) melalui `useApplicationList("advancedConfigurations,templateId,clientId,issuer", 100, 0, undefined, true, true)`.
- **Role, Group & Eksekusi Akses (`/scim2/v2/Roles`, `/scim2/v3/Roles/{roleId}/Users`, `/scim2/Groups`):** Menggantikan data role/assignment mock agar matriks UAM, snapshot UAR, dan proses *auto-provisioning / auto-revocation* bekerja langsung terhadap data nyata WSO2IS.
- **Profil & Konteks Sesi Login (`/scim2/Me` + OIDC UserInfo):** Menggantikan dropdown *"Simulasi peran"* (`Drafter` / `AO` / `BPO`) dan `PICPermissionPreview` dengan identitas sesi autentik.

### 2.3. Catatan Keterbatasan API Reuse (Mengapa Bagian B Diperlukan)
Meskipun WSO2IS memiliki *native workflow API* (`/api/server/v1/workflows`, `/api/server/v1/workflow-associations`, `/api/users/v2/me/approval-tasks`), API bawaan tersebut **tidak dapat memenuhi kebutuhan UAM & UAR IAM-Telin** karena:
1. **Tidak mendukung aksi `RETURN` + remarks:** `updatePendingApprovalStatus` (`features/common.workflow-approvals.v1/api/approvals.ts`) hanya mengizinkan `CLAIM | RELEASE | APPROVE | REJECT` — penolakan langsung mematikan tiket tanpa bisa mengembalikan *draft* ke Drafter untuk revisi.
2. **Tidak mengenal objek bisnis UAM/UAR:** Tidak ada penyimpanan konfigurasi PIC per aplikasi (`Drafter UAM/UAR`, urutan dinamis `AO 1..N` / `BPO 1..N`), tidak ada konsep `Draft` matriks `Position × Role`, tidak ada *campaign* UAR periodik (`review_year`, `review_period`, `nde_number`, *List of Value* tindak lanjut UAR dinamis), tidak ada *partial item return*, dan tidak ada audit trail bisnis terstruktur.

---

## 3. Bagian B — API Needed (Perlu Penambahan / Custom Backend API)

Seluruh endpoint baru menggunakan prefix standar **`/api/uam-uar/v1`** (diimplementasikan sebagai Custom JAX-RS Webapp **`api#uam-uar#v1.war`** di Embedded Tomcat WSO2IS v7.3.1) dan terbagi dalam **6 domain fungsional** yang ringkas dan bebas duplikasi.

---

### Domain 0: General Variables & Dynamic List of Value (LoV)

#### Ringkasan Endpoint Domain 0

| Method | Endpoint | Keperluan Utama | Halaman Konsumen |
| :---: | :--- | :--- | :--- |
| `GET` | `/api/uam-uar/v1/variables` | Mengambil daftar *List of Value* (LoV) atau parameter umum berdasarkan `entityGroup` (misal `?entityGroup=UAR_FOLLOW_UP_ACTION&activeOnly=true`). | `console/uar` (Tindak Lanjut UAR), `console/uam`, seluruh modul konfigurasi |
| `POST` | `/api/uam-uar/v1/variables` | *(Opsional / Admin)* Menambahkan item parameter/LoV baru ke dalam grup `entityGroup` tertentu. | Admin Console / Konfigurasi Parameter |
| `PUT` | `/api/uam-uar/v1/variables/{id}` | *(Opsional / Admin)* Memperbarui label, urutan (`sortOrder`), aturan `extraConfig`, atau mengaktifkan/menonaktifkan (`isActive`) item variabel. | Admin Console / Konfigurasi Parameter |

#### Rincian Endpoint Domain 0

##### 0.1. `GET /api/uam-uar/v1/variables`
- **Keperluan API:** Menyediakan daftar *List of Value* (LoV) dinamis dari tabel serbaguna **`m_general_variable`** berdasarkan kolom pengelompokan **`entity_group`**. Pada halaman **UAR**, endpoint ini dipanggil dengan `?entityGroup=UAR_FOLLOW_UP_ACTION&activeOnly=true` agar dropdown **9 opsi Tindak Lanjut UAR** tidak di-*hardcode* di frontend. Endpoint yang sama dapat dipakai ulang untuk mengambil grup konfigurasi lain (misalnya `SYSTEM_SLA_CONFIG` atau `APP_PERIOD_TYPE`).
- **Tabel Database Terkait:** `m_general_variable`.
- **Query Params:** `entityGroup` *(wajib)*, `activeOnly` (`true|false`, default `true`).
- **Contoh Response (`200 OK` untuk `?entityGroup=UAR_FOLLOW_UP_ACTION&activeOnly=true` — 9 Opsi Lengkap):**
```json
{
  "entityGroup": "UAR_FOLLOW_UP_ACTION",
  "total": 9,
  "items": [
    {
      "id": "var-uar-01",
      "entityGroup": "UAR_FOLLOW_UP_ACTION",
      "variableCode": "OK_ACCORDING_TO_ASSIGNMENT",
      "variableLabel": "OK according to assignment",
      "description": "User tetap aktif sesuai penugasan (wajib BA Penugasan maks. 1 tahun untuk User Review).",
      "sortOrder": 1,
      "isActive": true,
      "extraConfig": { "requiresBaForUserReview": true, "maxBaOneYear": true }
    },
    {
      "id": "var-uar-02",
      "entityGroup": "UAR_FOLLOW_UP_ACTION",
      "variableCode": "ROLE_MODIFICATION",
      "variableLabel": "Role Modification",
      "description": "Perubahan/penyesuaian role user (wajib mencantumkan role tujuan & Berita Acara).",
      "sortOrder": 2,
      "isActive": true,
      "extraConfig": { "requiresTargetRole": true, "requiresBa": true }
    },
    {
      "id": "var-uar-03",
      "entityGroup": "UAR_FOLLOW_UP_ACTION",
      "variableCode": "REQUEST_EXCEPTION",
      "variableLabel": "Request Exception",
      "description": "Pengecualian khusus (dilengkapi NDE pengajuan & Berita Acara Exception maks. 1 tahun).",
      "sortOrder": 3,
      "isActive": true,
      "extraConfig": { "requiresBa": true, "maxBaOneYear": true, "requiresNde": true }
    },
    {
      "id": "var-uar-04",
      "entityGroup": "UAR_FOLLOW_UP_ACTION",
      "variableCode": "DELETE_ROLE",
      "variableLabel": "Delete Role",
      "description": "Menghapus role spesifik tertentu tanpa menghapus user sepenuhnya dari aplikasi.",
      "sortOrder": 4,
      "isActive": true,
      "extraConfig": { "fullDeactivate": false }
    },
    {
      "id": "var-uar-05",
      "entityGroup": "UAR_FOLLOW_UP_ACTION",
      "variableCode": "DELETE_RETIREMENT",
      "variableLabel": "Delete due to retirement",
      "description": "Menghapus akses user dari aplikasi karena pensiun.",
      "sortOrder": 5,
      "isActive": true,
      "extraConfig": { "fullDeactivate": true }
    },
    {
      "id": "var-uar-06",
      "entityGroup": "UAR_FOLLOW_UP_ACTION",
      "variableCode": "DELETE_INACTIVE_90_DAYS",
      "variableLabel": "Delete for not logging in > 90 days",
      "description": "Menghapus akses user karena tidak login lebih dari 90 hari.",
      "sortOrder": 6,
      "isActive": true,
      "extraConfig": { "fullDeactivate": true }
    },
    {
      "id": "var-uar-07",
      "entityGroup": "UAR_FOLLOW_UP_ACTION",
      "variableCode": "DELETE_MISMATCH_UAM",
      "variableLabel": "Delete because it doesn't match UAM",
      "description": "Menghapus akses user karena jabatan/role tidak sesuai matriks UAM.",
      "sortOrder": 7,
      "isActive": true,
      "extraConfig": { "fullDeactivate": true }
    },
    {
      "id": "var-uar-08",
      "entityGroup": "UAR_FOLLOW_UP_ACTION",
      "variableCode": "DELETE_MUTATION_PROMOTION",
      "variableLabel": "Delete due to mutation and/or promotion",
      "description": "Menghapus akses user karena mutasi, promosi, atau resign.",
      "sortOrder": 8,
      "isActive": true,
      "extraConfig": { "fullDeactivate": true }
    },
    {
      "id": "var-uar-09",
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

##### 0.2. `POST /api/uam-uar/v1/variables` & `PUT /api/uam-uar/v1/variables/{id}` *(Opsional — Administrasi Parameter)*
- **Keperluan API:** Memungkinkan Admin IAM menambahkan atau memperbarui item variabel pada `m_general_variable` (termasuk menonaktifkan opsi lama via `isActive: false` tanpa merusak riwayat `uar_review_item` yang sudah pernah memakai `variableCode` tersebut).
- **Tabel Database Terkait:** `m_general_variable`.
- **Contoh Request (`POST /api/uam-uar/v1/variables`):**
```json
{
  "entityGroup": "UAR_FOLLOW_UP_ACTION",
  "variableCode": "REVOKE_TEMP",
  "variableLabel": "Nonaktifkan Sementara — Cuti Panjang",
  "description": "Penonaktifan akses sementara selama cuti di luar tanggungan.",
  "sortOrder": 10,
  "isActive": true,
  "extraConfig": { "fullDeactivate": true }
}
```

---

### Domain 1: Application PIC / UAM-UAR Configuration (`#tab=application-pic`)

#### Ringkasan Endpoint Domain 1

| Method | Endpoint | Keperluan Utama | Halaman Konsumen |
| :---: | :--- | :--- | :--- |
| `GET` | `/api/uam-uar/v1/applications/{applicationId}/pic` | Membaca konfigurasi PIC aktif (Drafter UAM/UAR & urutan AO/BPO) beserta hak akses user login. | Tab **UAM UAR** (`#tab=application-pic`), UAM, UAR |
| `PUT` | `/api/uam-uar/v1/applications/{applicationId}/pic` | Menyimpan/memperbarui konfigurasi PIC dengan *optimistic locking* dan pencatatan audit otomatis. | Tab **UAM UAR** (`#tab=application-pic`) |
| `GET` | `/api/uam-uar/v1/applications/{applicationId}/pic/history` | Membaca riwayat perubahan konfigurasi PIC per aplikasi. | Tab **UAM UAR** (`#tab=application-pic`) |

#### Rincian Endpoint Domain 1

##### 1.1. `GET /api/uam-uar/v1/applications/{applicationId}/pic`
- **Keperluan API:** Mengambil konfigurasi Drafter UAM, urutan `AO 1..N`, Drafter UAR, dan urutan `BPO 1..N` milik aplikasi tertentu beserta hak akses efektif (`canView`, `canUpdate`) dari sesi login. Dipanggil oleh Admin/Operator saat membuka Tab **UAM UAR** maupun oleh halaman UAM/UAR untuk menampilkan PIC aktif. Menggantikan `window.localStorage.getItem(storageKey)` dan `readPICAssignment` di `application-pic-model.ts`.
- **Tabel Database Terkait:** `application_pic_config`, `pic_approval_steps`.
- **Contoh Response (`200 OK`):**
```json
{
  "applicationId": "a1b2c3d4-app-01",
  "tenantDomain": "carbon.super",
  "version": 3,
  "permissions": { "canView": true, "canUpdate": true },
  "drafterUAM": "u-uuid-3",
  "drafterUAR": "u-uuid-4",
  "uamPeriodType": "QUARTERLY",
  "uarPeriodType": "MONTHLY",
  "aoSteps": [
    { "id": "step-ao-1", "stepOrder": 1, "userId": "u-uuid-1" },
    { "id": "step-ao-2", "stepOrder": 2, "userId": "u-uuid-5" }
  ],
  "bpoSteps": [
    { "id": "step-bpo-1", "stepOrder": 1, "userId": "u-uuid-2" }
  ],
  "users": {
    "u-uuid-1": { "id": "u-uuid-1", "userName": "budi.santoso", "displayName": "Budi Santoso" },
    "u-uuid-2": { "id": "u-uuid-2", "userName": "siti.rahma", "displayName": "Siti Rahma" },
    "u-uuid-3": { "id": "u-uuid-3", "userName": "andi.pratama", "displayName": "Andi Pratama" },
    "u-uuid-4": { "id": "u-uuid-4", "userName": "dina.putri", "displayName": "Dina Putri" },
    "u-uuid-5": { "id": "u-uuid-5", "userName": "rudi.hartono", "displayName": "Rudi Hartono" }
  }
}
```

##### 1.2. `PUT /api/uam-uar/v1/applications/{applicationId}/pic`
- **Keperluan API:** Membuat atau memperbarui seluruh susunan PIC aplikasi dan **Tipe Periode (`uamPeriodType` / `uarPeriodType`: `"QUARTERLY" | "MONTHLY"`)** secara atomik dengan **Validasi Segregation of Duties (SoD) / Mutual Exclusion** (`FRS-M1-02`), validasi user WSO2IS SCIM2 non-`demo-*`, minimal 1 step per jalur aktif, cek `version` (*optimistic locking*), dan pencatatan audit otomatis. Menggantikan `window.localStorage.setItem(storageKey, ...)` di `application-pic.tsx`.
- **Validasi Backend SoD (Wajib):**
  - Menolak payload dengan **`422 Unprocessable Entity` / `400 Bad Request`** jika `drafterUAM` muncul di `aoSteps`, jika ada `userId` duplikat antar `aoSteps`, jika `drafterUAR` muncul di `bpoSteps`, atau jika ada `userId` duplikat antar `bpoSteps`.
- **Tabel Database Terkait:** `application_pic_config`, `pic_approval_steps`, `pic_config_audit_logs`.
- **Contoh Request:**
```json
{
  "version": 3,
  "drafterUAM": "u-uuid-3",
  "drafterUAR": "u-uuid-4",
  "uamPeriodType": "QUARTERLY",
  "uarPeriodType": "MONTHLY",
  "aoSteps": [
    { "stepOrder": 1, "userId": "u-uuid-1" },
    { "stepOrder": 2, "userId": "u-uuid-5" }
  ],
  "bpoSteps": [
    { "stepOrder": 1, "userId": "u-uuid-2" },
    { "stepOrder": 2, "userId": "u-uuid-6" }
  ]
}
```
- **Contoh Response (`200 OK`, `409 Conflict` bila `version` usang, atau `422 Unprocessable Entity` bila melanggar SoD):**
```json
{
  "error": "SOD_MUTUAL_EXCLUSION_VIOLATION",
  "message": "User u-uuid-3 tidak dapat menjadi Drafter UAM sekaligus Application Owner (AO Step 1).",
  "field": "aoSteps[0].userId"
}
```

##### 1.3. `GET /api/uam-uar/v1/applications/{applicationId}/pic/history`
- **Keperluan API:** Menyediakan riwayat perubahan konfigurasi PIC yang persisten di server untuk ditampilkan pada tabel *"Riwayat perubahan"* di Tab **UAM UAR**. Dipanggil oleh Admin/Auditor saat meninjau jejak perubahan penanggung jawab aplikasi. Menggantikan array `saved.history` (`PICChange[]`) di `localStorage`.
- **Tabel Database Terkait:** `application_pic_config`, `pic_config_audit_logs`.
- **Query Params:** `page` (default `0`), `limit` (default `20`).
- **Contoh Response (`200 OK`):**
```json
{
  "total": 1,
  "items": [
    {
      "id": "log-pic-1",
      "changedAt": "2026-12-02T10:15:00Z",
      "changedBy": { "id": "u-admin", "displayName": "Admin IAM" },
      "oldSnapshot": { "drafterUAM": "u-uuid-3", "aoSteps": [{ "stepOrder": 1, "userId": "u-uuid-1" }] },
      "newSnapshot": { "drafterUAM": "u-uuid-3", "aoSteps": [{ "stepOrder": 1, "userId": "u-uuid-1" }, { "stepOrder": 2, "userId": "u-uuid-5" }] }
    }
  ]
}
```

---

### Domain 2: User Access Management — UAM (`console/uam`)

#### Ringkasan Endpoint Domain 2

| Method | Endpoint | Keperluan Utama | Halaman Konsumen |
| :---: | :--- | :--- | :--- |
| `GET` | `/api/uam-uar/v1/uam/positions` | Mengambil daftar master unik `positionShortName` dari `public.hr_user` (`SELECT DISTINCT TRIM(position_short_name) ... ORDER BY position_short_name ASC`) dengan dukungan filter `?search=`. | `console/uam` |
| `GET` | `/api/uam-uar/v1/applications/{applicationId}/uam/matrix` | Mengambil matriks boolean aktif `Position × Role` (`granted: true/false`) berbasis `DISTINCT hr_user.position_short_name` dan role aplikasi WSO2IS. | `console/uam` |
| `GET` | `/api/uam-uar/v1/uam/requests` | Mengambil daftar tiket/request UAM dengan filter aplikasi, status, tipe (`MATRIX_REVIEW`, `ACCESS_CHANGE`), dan peran user login. | `console/uam` |
| `POST` | `/api/uam-uar/v1/uam/requests` | Membuat tiket UAM baru (`Draft` atau langsung `Pending` ke AO Step 1) untuk perubahan Matriks `Position × Role`. | `console/uam` |
| `GET` | `/api/uam-uar/v1/uam/requests/{requestId}` | Mengambil detail tiket UAM (snapshot `baselineMatrix` immutable vs `matrix`, diff `GRANT`/`REVOKE`, `canEditMatrix`, progres AO, dan riwayat approval). | `console/uam` |
| `PATCH` | `/api/uam-uar/v1/uam/requests/{requestId}` | Menyimpan revisi matriks `Position × Role` oleh pemegang step aktif (**Active-Holder Editing**: Drafter step `0` atau `AO k` step `k`) dan mencatat entri `Revisi Matriks` pada log. | `console/uam` |
| `POST` | `/api/uam-uar/v1/uam/requests/{requestId}/actions` | Menjalankan aksi workflow UAM (`SUBMIT`, `RESUBMIT`, `APPROVE`, `RETURN` + remarks) dengan dukungan opsional `matrixUpdates[]` dari pemegang step aktif. | `console/uam` |
| `GET` | `/api/uam-uar/v1/uam/requests/{requestId}/export` | Mengunduh laporan matriks/request UAM Approved dalam format CSV untuk handover IT Telin. | `console/uam` |

#### Rincian Endpoint Domain 2

##### 2.1. `GET /api/uam-uar/v1/uam/positions` & `GET /api/uam-uar/v1/applications/{applicationId}/uam/matrix`
- **Keperluan API:**
  - `GET /api/uam-uar/v1/uam/positions?search=...`: Mengembalikan daftar master unik `Position` langsung dari tabel existing `public.hr_user` menggunakan query resmi:
    ```sql
    SELECT DISTINCT TRIM(position_short_name) AS position_short_name
    FROM hr_user
    WHERE position_short_name IS NOT NULL
      AND TRIM(position_short_name) <> ''
    ORDER BY position_short_name ASC;
    ```
  - `GET /api/uam-uar/v1/applications/{applicationId}/uam/matrix`: Membangun matriks silang RBAC **boolean** (`Granted` / `Not Granted`) antara `Position` (`DISTINCT TRIM(public.hr_user.position_short_name)` / `position_role_matrix`) dan `Role` resmi aplikasi dari WSO2IS (`GET /api/server/v1/applications/{id}` + `/scim2/v2|v3/Roles`).
- **Tabel Database Terkait:** `position_role_matrix`, `public.hr_user` (`position_short_name`) *(+ live read WSO2IS Application & Roles API)*.
- **Contoh Response (`200 OK` — `uam/matrix`):**
```json
{
  "applicationId": "a1b2c3d4-app-01",
  "roles": [
    { "id": "role-uuid-1", "name": "Viewer" },
    { "id": "role-uuid-2", "name": "Editor" }
  ],
  "rows": [
    {
      "position": { "id": "ADMIN CASH MANAGEMENT", "positionShortName": "ADMIN CASH MANAGEMENT" },
      "grants": { "role-uuid-1": true, "role-uuid-2": false }
    }
  ]
}
```

##### 2.2. `GET /api/uam-uar/v1/uam/requests`
- **Keperluan API:** Menampilkan daftar seluruh pengajuan UAM (Matriks `Position × Role`) untuk suatu aplikasi atau seluruh tiket yang menjadi tugas user login (Drafter UAM / AO aktif).
- **Tabel Database Terkait:** `uam_request`, `application_pic_config`, `pic_approval_steps`.
- **Query Params:** `applicationId`, `requestType` (`MATRIX_REVIEW|ACCESS_CHANGE`), `status` (`Draft|Pending|Returned|Approved`), `mineOnly` (`true|false`), `search`, `page`, `limit`.
- **Contoh Response (`200 OK`):**
```json
{
  "total": 2,
  "items": [
    {
      "id": "uam-uuid-1",
      "requestCode": "UAM-2026-0001",
      "applicationId": "a1b2c3d4-app-01",
      "name": "Matriks akses Finance Portal",
      "requestType": "MATRIX_REVIEW",
      "status": "Pending",
      "currentStepOrder": 1,
      "totalSteps": 2,
      "dueDate": "2026-12-15",
      "returnCount": 0
    }
  ]
}
```

##### 2.3. `POST /api/uam-uar/v1/uam/requests`
- **Keperluan API:** Memungkinkan **Drafter UAM** aplikasi membuat tiket UAM baru untuk review atau perubahan Matriks Boolean `Position × Role` (`MATRIX_REVIEW` / `ACCESS_CHANGE`), lalu menyimpannya sebagai `Draft` atau langsung mengajukannya (`Pending` ke AO Step 1). Backend memvalidasi pemanggil adalah `drafter_uam_user_id` dan menyalin `total_steps` dari `pic_approval_steps`. *(Aksi aktivasi/deaktivasi langsung `User ↔ Application` dipindahkan ke Domain 3: UAR).*
- **Tabel Database Terkait:** `uam_request`, `uam_request_items`, `uam_approval_logs`, `application_pic_config`, `pic_approval_steps`.
- **Contoh Request (`MATRIX_REVIEW` — SLA Tgl 15 Bulan N+1):**
```json
{
  "applicationId": "a1b2c3d4-app-01",
  "name": "Review matriks Finance Portal Q4",
  "requestType": "MATRIX_REVIEW",
  "reviewYear": "2026",
  "reviewPeriod": "Q4",
  "slaDueDate": "2027-01-15",
  "submitImmediately": true,
  "items": [
    {
      "itemType": "MATRIX_CELL",
      "positionShortName": "ADMIN CASH MANAGEMENT",
      "roleId": "role-uuid-2",
      "roleNameSnapshot": "Editor",
      "changeAction": "GRANT",
      "baselineGranted": false,
      "proposedGranted": true
    }
  ]
}
```
- **Contoh Response (`201 Created`):**
```json
{
  "id": "uam-uuid-2",
  "requestCode": "UAM-2026-0002",
  "status": "Pending",
  "currentStepOrder": 1,
  "totalSteps": 2
}
```

##### 2.4. `GET /api/uam-uar/v1/uam/requests/{requestId}`
- **Keperluan API:** Memuat detail lengkap satu tiket UAM termasuk baris matriks/item perubahan, status eksekusi SCIM2, tahapan AO saat ini, daftar aksi yang boleh dilakukan user login (`allowedActions`), dan riwayat approval. Dipanggil saat Drafter atau AO membuka halaman detail tiket di `console/uam`. Menggantikan pencarian in-memory `appRequests.find(...)` di `uam/index.tsx`.
- **Tabel Database Terkait:** `uam_request`, `uam_request_items`, `uam_approval_logs`.
- **Contoh Response (`200 OK`):**
```json
{
  "id": "uam-uuid-2",
  "requestCode": "UAM-2026-0002",
  "applicationId": "a1b2c3d4-app-01",
  "name": "Review matriks Finance Portal Q4",
  "status": "Pending",
  "currentStepOrder": 1,
  "totalSteps": 2,
  "canEditMatrix": true,
  "allowedActions": ["APPROVE", "RETURN"],
  "items": [
    {
      "id": "item-uam-1",
      "itemType": "MATRIX_CELL",
      "positionShortName": "ADMIN CASH MANAGEMENT",
      "roleId": "role-uuid-2",
      "roleNameSnapshot": "Editor",
      "changeAction": "GRANT",
      "baselineGranted": false,
      "proposedGranted": true,
      "executionStatus": "NOT_STARTED"
    }
  ],
  "history": [
    {
      "stepOrder": 0,
      "actor": "Andi Pratama",
      "actorRole": "DRAFTER_UAM",
      "action": "SUBMIT",
      "fromStatus": "Draft",
      "toStatus": "Pending",
      "remarks": null,
      "actedAt": "2026-12-02T03:00:00Z"
    }
  ]
}
```

##### 2.5. `PATCH /api/uam-uar/v1/uam/requests/{requestId}` & `POST /api/uam-uar/v1/uam/requests/{requestId}/actions`
- **Keperluan API:**
  - `PATCH /api/uam-uar/v1/uam/requests/{requestId}`: Mengizinkan pemegang giliran aktif (**Active-Holder Editing** — Drafter UAM saat `step = 0` atau `AO k` saat `step = k`, selama `status <> 'Approved'`) menyimpan revisi matriks `Position × Role` sambil menjaga `baselineMatrix` tetap *immutable* dan mencatat log `Revisi Matriks`.
  - `POST /api/uam-uar/v1/uam/requests/{requestId}/actions`: Menjalankan transisi state machine tiket UAM secara terpusat: `SUBMIT` / `RESUBMIT` (oleh Drafter UAM ke `AO 1`), `APPROVE` (oleh AO pada `current_step_order`, otomatis naik ke `step + 1` atau menjadi **`Approved`** final untuk handover IT Telin bila step terakhir), dan **`RETURN` Berjenjang** (oleh AO dengan `remarks` wajib). Payload menerima properti opsional **`matrixUpdates[]`** agar koreksi matriks oleh pemegang step aktif otomatis tersimpan dan tercatat log sebelum transisi dijalankan.
- **Aturan Perhitungan Return Berjenjang (`FRS-M3-04`):**
  - `targetStep = currentStepOrder - 1` (jika `currentStepOrder > 1`, tiket mundur satu tingkat ke `AO (currentStepOrder - 1)`; jika `currentStepOrder == 1`, `targetStep = 0` kembali ke `Drafter UAM`).
  - Backend menyimpan `returned_from_step = currentStepOrder`, `returned_to_step = targetStep`, `current_step_order = targetStep`, dan menambah `return_count`.
- **Tabel Database Terkait:** `uam_request`, `uam_request_items`, `uam_approval_logs`, `pic_approval_steps`.
- **Contoh Request (`AO 1` mengoreksi 1 sel matriks sekaligus `APPROVE` ke `AO 2`, atau `AO 2` me-return tiket ke `AO 1`):**
```json
{
  "action": "APPROVE",
  "remarks": "Menyesuaikan role Editor pada POS-101 sebelum diteruskan ke AO 2.",
  "matrixUpdates": [
    {
      "positionShortName": "ADMIN CASH MANAGEMENT",
      "roleId": "role-uuid-2",
      "granted": false
    }
  ]
}
```
- **Contoh Response (`200 OK` — mundur dari Step 2 ke Step 1):**
```json
{
  "id": "uam-uuid-2",
  "status": "Returned",
  "currentStepOrder": 1,
  "returnedFromStep": 2,
  "returnedToStep": 1,
  "targetActorRole": "AO",
  "returnCount": 1,
  "actedAt": "2026-12-02T04:15:00Z"
}
```

##### 2.6. `GET /api/uam-uar/v1/uam/requests/{requestId}/export`
- **Keperluan API:** Menghasilkan file unduhan laporan matriks/tiket UAM dalam format CSV (`text/csv; charset=utf-8` dengan sanitasi CSV injection) langsung dari data server agar konsisten untuk seluruh halaman & arsip audit. Menggantikan fungsi client-side `matrixCsv()` + `Blob` di `uam/index.tsx`.
- **Tabel Database Terkait:** `uam_request`, `uam_request_items`.
- **Response (`200 OK`):** `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="UAM-2026-0002-matrix.csv"`.

---

### Domain 3: User Access Review — UAR (`console/uar`)

#### Ringkasan Endpoint Domain 3

| Method | Endpoint | Keperluan Utama | Halaman Konsumen |
| :---: | :--- | :--- | :--- |
| `GET` | `/api/uam-uar/v1/uar/campaigns` | Mengambil daftar campaign/batch UAR per aplikasi beserta ringkasan status. | `console/uar` |
| `GET` | `/api/uam-uar/v1/applications/{applicationId}/users` | Mengambil daftar user yang ter-mapping langsung ke aplikasi beserta status `ACTIVE`/`INACTIVE` (`iam_user_application_access`) untuk review & Direct User Activation/Deactivation (`FRS-M4-04`). | `console/uar` |
| `POST` | `/api/uam-uar/v1/uar/campaigns` | Menginisiasi campaign UAR baru sekaligus menarik snapshot akses aktif user dari WSO2IS (*Populate*). | `console/uar` |
| `GET` | `/api/uam-uar/v1/uar/campaigns/{campaignId}/items` | Mengambil daftar item akses pada level **1 baris per `User × Role`** dalam campaign UAR (pagination, filter, search, atau `?format=csv`). | `console/uar` |
| `PATCH` | `/api/uam-uar/v1/uar/campaigns/{campaignId}/items` | Menyimpan kode tindak lanjut UAR (9 opsi `followUpActionCode` dari `m_general_variable`), role tujuan, masa berlaku BA (maks. 1 tahun), justifikasi, dan nomor NDE secara single/batch. | `console/uar` |
| `POST` | `/api/uam-uar/v1/uar/campaigns/{campaignId}/actions` | Menjalankan aksi bulk/partial workflow UAR (`SUBMIT`, `RESUBMIT`, `APPROVE`, `RETURN`) atas `itemIds[]` hingga final `Approved`. | `console/uar` |

#### Rincian Endpoint Domain 3

##### 3.0. `GET /api/uam-uar/v1/applications/{applicationId}/users` *(Dipindahkan dari Domain UAM ke Domain UAR — FRS-M4-04)*
- **Keperluan API:** Menampilkan daftar seluruh user yang ter-mapping langsung ke suatu aplikasi beserta status aktif/nonaktif aplikasi (`ACTIVE`/`INACTIVE` dari `public.iam_user_application_access.is_enabled`), jabatan dari `public.hr_user`, serta daftar role WSO2IS yang tetap melekat pada user tersebut. Dipanggil pada modul **UAR** untuk peninjauan dan inisiasi *Direct User Activation/Deactivation* tanpa mengubah `Position` maupun `Role`.
- **Tabel Database Terkait:** `public.iam_user_application_access`, `public.hr_user`, `user_application_status_logs` *(+ live read WSO2IS `/scim2/Users` & `/scim2/v2|v3/Roles`)*.
- **Query Params:** `status` (`ALL|ACTIVE|INACTIVE`), `search`, `page`, `limit`.
- **Contoh Response (`200 OK`):**
```json
{
  "applicationId": "a1b2c3d4-app-01",
  "clientId": "client-juliet-prod",
  "total": 2,
  "items": [
    {
      "userId": "u-wso2-901567",
      "nik": "901567",
      "displayName": "Dina Putri",
      "email": "dina.putri@telin.net",
      "positionCode": "POS-205",
      "positionName": "Operations Supervisor",
      "roles": ["Viewer", "Editor"],
      "appAccessStatus": "INACTIVE",
      "isEnabled": false,
      "remarks": "Dinonaktifkan sesuai UAR-2026-Q4-001 (Position & Role utuh)",
      "updatedAt": "2026-12-05T07:00:00Z"
    }
  ]
}
```

##### 3.1. `GET /api/uam-uar/v1/uar/campaigns`
- **Keperluan API:** Menampilkan daftar campaign review akses periodik untuk aplikasi terpilih (beserta jumlah item dan status agregat `Draft`/`Pending`/`Returned`/`Approved`/`Closed`) untuk halaman daftar request UAR. Menggantikan array mock `initialRequests` dan fungsi `requestStatus()` di `apps/console/src/pages/uar/model.ts`.
- **Tabel Database Terkait:** `uar_campaign`, `uar_review_item`.
- **Query Params:** `applicationId`, `year`, `period`, `status`, `search`, `page`, `limit`.
- **Contoh Response (`200 OK`):**
```json
{
  "total": 1,
  "items": [
    {
      "id": "uar-uuid-1",
      "campaignCode": "UAR-2026-001",
      "applicationId": "a1b2c3d4-app-01",
      "name": "Review akses JULIET — Q4 2026",
      "reviewYear": "2026",
      "reviewPeriod": "Q4",
      "dueDate": "2026-11-15",
      "ndeNumber": "NDE-042/IAM/2026",
      "status": "Pending",
      "itemCounts": { "total": 3, "Draft": 0, "Pending": 3, "Returned": 0, "Approved": 0 }
    }
  ]
}
```

##### 3.2. `POST /api/uam-uar/v1/uar/campaigns`
- **Keperluan API:** Menginisiasi campaign review akses periodik baru oleh **Drafter UAR** sekaligus menarik snapshot hak akses aktif seluruh user pada aplikasi tersebut dari WSO2IS (`/scim2/v2/Roles`, `/scim2/Users`) dan atribut posisi/login terakhir ke tabel `uar_review_item`. Menggantikan `startCreate()` dan `populateItems()` dummy di `apps/console/src/pages/uar/index.tsx`.
- **Tabel Database Terkait:** `uar_campaign`, `uar_review_item`, `uar_approval_logs`, `application_pic_config`, `pic_approval_steps`.
- **Contoh Request:**
```json
{
  "applicationId": "a1b2c3d4-app-01",
  "name": "Review akses JULIET — Q4 2026",
  "reviewYear": "2026",
  "reviewPeriod": "Q4",
  "dueDate": "2026-12-20",
  "ndeNumber": "NDE-042/IAM/2026"
}
```
- **Contoh Response (`201 Created`):**
```json
{
  "id": "uar-uuid-2",
  "campaignCode": "UAR-2026-002",
  "status": "Draft",
  "populatedItemCount": 148,
  "totalBpoSteps": 2
}
```

##### 3.3. `GET /api/uam-uar/v1/uar/campaigns/{campaignId}/items`
- **Keperluan API:** Mengambil daftar item akses (`User × Role`) dalam suatu campaign UAR dengan dukungan server-side pagination, pencarian user/role/unit, filter status akun, serta ekspor CSV langsung (`?format=csv` untuk tombol *"Download CSV (Excel)"*). Menggantikan pemfilteran client-side `filteredItems`, `visibleItems`, dan `exportCSV()` di `uar/index.tsx`.
- **Tabel Database Terkait:** `uar_campaign`, `uar_review_item`, `uar_approval_logs`.
- **Query Params:** `search`, `status` (`All|Draft|Pending|Returned|Approved`), `page`, `limit`, `format` (`json|csv`, default `json`).
- **Contoh Response (`200 OK`):**
```json
{
  "campaign": {
    "id": "uar-uuid-2",
    "campaignCode": "UAR-2026-002",
    "name": "Review akses JULIET — Q4 2026",
    "status": "Draft",
    "ndeNumber": "NDE-042/IAM/2026"
  },
  "total": 148,
  "page": 0,
  "limit": 20,
  "items": [
    {
      "id": "item-uar-1",
      "targetUserId": "u-uuid-3",
      "user": "Andi Pratama",
      "email": "andi.pratama@telin.net",
      "unit": "Finance",
      "position": "Finance Analyst",
      "previousPosition": null,
      "role": "Finance Officer",
      "appAccessStatus": "ACTIVE",
      "accountCreatedDate": "2025-01-15",
      "lastLoginAt": "2026-10-25T08:12:00Z",
      "criteria": "User active",
      "exceptionName": null,
      "recommendation": "Retain",
      "justification": "Masih menjalankan fungsi Finance",
      "comment": "",
      "status": "Draft",
      "currentBpoStep": 0,
      "remediationStatus": "NONE"
    }
  ]
}
```

##### 3.4. `PATCH /api/uam-uar/v1/uar/campaigns/{campaignId}/items`
- **Keperluan API:** Menyimpan perubahan evaluasi **berbasis Active-Holder Editing** untuk satu atau beberapa baris `User × Role` sekaligus (`followUpActionCode` yang valid di 9 opsi `m_general_variable` dengan `entity_group = 'UAR_FOLLOW_UP_ACTION'`, `actionType`: `CERTIFY | DEACTIVATE_APP_USER | ACTIVATE_APP_USER`, `targetRoleName`, `supportingDocRef`, `supportingDocValidUntil`, `justification`, `reviewerComment`) serta pembaruan `ndeNumber` campaign (khusus Drafter UAR saat seluruh item masih di step `0`). Untuk `DELETE_USER_FROM_APPLICATION` (`DEACTIVATE_APP_USER`), `Position` dan `Role` user tidak diubah.
- **Aturan Otorisasi Active-Holder (Wajib):**
  - **Step `0` (`Draft` / `Returned`):** hanya `Drafter UAR` aplikasi terkait yang berhak mengubah item.
  - **Step `k` (`Pending` / `Returned`):** `BPO k` yang sedang memegang giliran step aktif berhak langsung mengedit item & *bulk action*; backend otomatis mencatat jejak `Revisi Item UAR (BPO k)` pada `uar_approval_logs`.
  - Mengembalikan **`403 Forbidden`** bila pemanggil bukan pemegang step aktif atau bila item/campaign sudah berstatus **`Approved`**.
- **Tabel Database Terkait:** `uar_review_item`, `uar_campaign`, `uar_approval_logs`, `m_general_variable`, `user_application_status_logs`.
- **Contoh Request (`PATCH .../items` — 9 Opsi Dynamic LoV `followUpActionCode` & Validasi BA Maks. 1 Tahun):**
```json
{
  "ndeNumber": "NDE-042/IAM/2026",
  "updates": [
    {
      "itemId": "item-uar-2",
      "userCategory": "USER_REVIEW",
      "followUpActionCode": "DELETE_MUTATION_PROMOTION",
      "justification": "User mutasi ke unit lain; hapus akses melalui handover IT Telin."
    },
    {
      "itemId": "item-uar-3",
      "userCategory": "USER_REVIEW",
      "followUpActionCode": "OK_ACCORDING_TO_ASSIGNMENT",
      "supportingDocRef": "BA-PENUGASAN-019/2026",
      "supportingDocValidUntil": "2027-11-30",
      "justification": "Aktif sesuai BA Penugasan (masa berlaku <= 1 tahun)."
    }
  ]
}
```
- **Contoh Response (`200 OK`):**
```json
{
  "updatedCount": 2,
  "updatedAt": "2026-12-02T09:10:00Z"
}
```

##### 3.5. `POST /api/uam-uar/v1/uar/campaigns/{campaignId}/actions`
- **Keperluan API:** Menjalankan transisi status *bulk* atau *partial* atas subset `itemIds[]`: `SUBMIT` / `RESUBMIT` (oleh Drafter UAR ke `BPO 1`), `APPROVE` (oleh BPO step aktif; melaju ke `BPO (m + 1)` atau **`Approved`** final pada step terakhir untuk handover IT Telin), dan **`RETURN` Berjenjang per Item** (oleh BPO dengan `remarks` wajib). Mendukung opsional `itemUpdates[]` agar revisi yang dilakukan oleh **Drafter UAR** maupun **`BPO k` aktif** tersimpan dan tercatat otomatis sebagai `Revisi Item UAR` pada `uar_approval_logs` secara atomik bersama transisi status.
- **Validasi Wajib pada `SUBMIT` dan `APPROVE`:**
  - Seluruh item pada `itemIds[]` wajib memiliki `justification` dan memenuhi aturan `extra_config` LoV (`ROLE_MODIFICATION` wajib Role Tujuan + BA; `REQUEST_EXCEPTION` wajib NDE + BA ≤ 1 tahun; `OK_ACCORDING_TO_ASSIGNMENT` bagi `USER_REVIEW` wajib BA ≤ 1 tahun).
- **Aturan Perhitungan Return Berjenjang (`FRS-M4-05`):**
  - Untuk setiap item terpilih: `targetStep = currentBpoStep - 1` (jika `BPO 2` me-return, item kembali ke `BPO 1`; jika `BPO 1` me-return, `targetStep = 0` kembali ke `Drafter UAR`).
  - Backend menyimpan `returned_from_step = currentBpoStep`, `returned_to_step = targetStep`, `current_bpo_step = targetStep` pada tiap `uar_review_item` dan mencatat `uar_approval_logs`, lalu menghitung ulang status agregat `uar_campaign`.
- **Tabel Database Terkait:** `uar_campaign`, `uar_review_item`, `uar_approval_logs`, `pic_approval_steps`.
- **Contoh Request (`BPO 2` me-return 1 item ke `BPO 1` dengan opsional koreksi item):**
```json
{
  "action": "RETURN",
  "itemIds": ["item-uar-2"],
  "remarks": "Mohon BPO 1 meninjau ulang tindak lanjut untuk user berstatus INACTIVE.",
  "itemUpdates": [
    {
      "itemId": "item-uar-2",
      "followUpActionCode": "DELETE_USER_FROM_APPLICATION",
      "justification": "Disarankan nonaktifkan langsung dari aplikasi karena status INACTIVE."
    }
  ]
}
```
- **Contoh Response (`200 OK`):**
```json
{
  "campaignId": "uar-uuid-2",
  "campaignStatus": "Returned",
  "processedCount": 1,
  "returnedFromStep": 2,
  "returnedToStep": 1,
  "targetActorRole": "BPO"
}
```

---

### Domain 4: Executive Summary & Dashboard Metrics (`console/executive-summary`)

#### Ringkasan Endpoint Domain 4

| Method | Endpoint | Keperluan Utama | Halaman Konsumen |
| :---: | :--- | :--- | :--- |
| `GET` | `/api/uam-uar/v1/dashboard/summary` | Agregasi 8 metrik KPI widget (*My Widget Stats*) & daftar detail per kategori. | `console/executive-summary` |
| `GET` | `/api/uam-uar/v1/dashboard/applications` | Breakdown jumlah & status request UAM/UAR per aplikasi (*My Application Account*). | `console/executive-summary` |
| `GET` | `/api/uam-uar/v1/dashboard/preferences` | Memuat preferensi visibilitas widget dashboard milik user login. | `console/executive-summary` |
| `PUT` | `/api/uam-uar/v1/dashboard/preferences` | Menyimpan preferensi personalisasi widget dashboard lintas perangkat. | `console/executive-summary` |

#### Rincian Endpoint Domain 4

##### 4.1. `GET /api/uam-uar/v1/dashboard/summary`
- **Keperluan API:** Menghitung angka KPI secara real-time berdasarkan identitas user login (`sub`): *Pengajuan UAM Saya*, *Persetujuan UAM*, *Pengajuan UAR Saya*, *Persetujuan UAR*, *Draft*, *Returned*, *Approved*, dan *Overdue* (`due_date < CURRENT_DATE`), beserta daftar ringkas request untuk dialog detail widget. Menggantikan array statis `REQUESTS`, `SNAPSHOT_DATE`, `summarize()`, dan `isOverdue()` di `apps/console/src/pages/executive-summary/model.ts`.
- **Tabel Database Terkait:** `uam_request`, `uar_campaign`, `application_pic_config`, `pic_approval_steps`.
- **Query Params:** `year`, `period`, `process` (`All|UAM|UAR`), `applicationId`, `status`, `overdueOnly` (`true|false`).
- **Contoh Response (`200 OK`):**
```json
{
  "widgets": {
    "myUamRequests": 3,
    "uamApprovalsPending": 2,
    "myUarRequests": 2,
    "uarApprovalsPending": 1,
    "draft": 2,
    "returned": 1,
    "approved": 4,
    "overdue": 1
  },
  "completionPercent": 50,
  "requests": [
    {
      "id": "uam-uuid-1",
      "code": "UAM-2026-0001",
      "name": "Matriks akses Finance Portal",
      "applicationId": "a1b2c3d4-app-01",
      "process": "UAM",
      "status": "Pending",
      "dueDate": "2026-12-15",
      "overdue": false
    }
  ]
}
```

##### 4.2. `GET /api/uam-uar/v1/dashboard/applications`
- **Keperluan API:** Menyediakan statistik ringkas per aplikasi yang terkait dengan user login (baik sebagai Drafter, AO, BPO, maupun pengguna aplikasi) untuk merender kartu *"My Application Account"* di Executive Summary. Menggantikan kalkulasi `Array.from(new Set(REQUESTS.map(...)))` di `executive-summary/index.tsx`.
- **Tabel Database Terkait:** `uam_request`, `uar_campaign`, `application_pic_config`, `pic_approval_steps`.
- **Contoh Response (`200 OK`):**
```json
{
  "applications": [
    {
      "applicationId": "a1b2c3d4-app-01",
      "uamPeriodType": "QUARTERLY",
      "uarPeriodType": "MONTHLY",
      "uamTotal": 3,
      "uarTotal": 2,
      "pendingApprovals": 1,
      "overdueCount": 0,
      "userRolesInApp": ["DRAFTER_UAM", "BPO_STEP_1"]
    }
  ]
}
```

##### 4.3. `GET /api/uam-uar/v1/dashboard/preferences` & `PUT /api/uam-uar/v1/dashboard/preferences`
- **Keperluan API:** Memuat dan menyimpan daftar widget yang diaktifkan/disembunyikan pada dialog *"Personalize My Stats"* agar preferensi user bertahan lintas sesi/perangkat. Menggantikan state in-memory `enabled` di `executive-summary/index.tsx`.
- **Tabel Database Terkait:** *(Opsional tabel `user_dashboard_preferences` atau JSONB attribute pada profil/BFF).*
- **Catatan Ponytail (YAGNI):** Selama personalisasi widget hanya dibutuhkan per browser dan tidak wajib sinkron lintas perangkat, kedua endpoint ini dapat ditunda dan cukup disimpan di `localStorage` (`wso2-console:exec-summary-prefs:v1`); tambahkan ke backend hanya bila lintas perangkat menjadi kebutuhan nyata.
- **Contoh Payload (`PUT` & `GET` Response `200 OK`):**
```json
{
  "enabledWidgets": [
    "myUamRequests",
    "uamApprovalsPending",
    "myUarRequests",
    "uarApprovalsPending",
    "draft",
    "returned",
    "approved",
    "overdue"
  ]
}
```

---

### Domain 5: Audit Trail & Remediation Execution

#### Ringkasan Endpoint Domain 5

| Method | Endpoint | Keperluan Utama | Halaman Konsumen |
| :---: | :--- | :--- | :--- |
| `GET` | `/api/uam-uar/v1/audit-logs` | Query terpadu seluruh jejak audit lintas PIC, UAM, dan UAR (mendukung ekspor CSV audit). | Auditor / Admin Console / UAM & UAR History |
| `POST` | `/api/uam-uar/v1/remediation/execute` | Menjalankan atau mengulang (*retry*) eksekusi provisioning/revocation ke WSO2IS SCIM2. | Backend Worker / Admin Retry di UAM & UAR |

#### Rincian Endpoint Domain 5

##### 5.1. `GET /api/uam-uar/v1/audit-logs`
- **Keperluan API:** Menyediakan satu titik query terpusat bagi Auditor/Admin untuk menelusuri seluruh peristiwa tata kelola (perubahan PIC, persetujuan/return UAM, sertifikasi/remediation UAR) berdasarkan rentang waktu, aplikasi, atau pelaku, termasuk ekspor CSV (`?format=csv`). Menggantikan histori parsial yang sebelumnya terpecah di browser/in-memory.
- **Tabel Database Terkait:** `pic_config_audit_logs`, `uam_approval_logs`, `user_application_status_logs`, `uar_approval_logs`.
- **Query Params:** `domain` (`ALL|PIC|UAM|USER_APP_STATUS|UAR`), `applicationId`, `actorUserId`, `action`, `dateFrom`, `dateTo`, `page`, `limit`, `format` (`json|csv`).
- **Contoh Response (`200 OK`):**
```json
{
  "total": 2,
  "items": [
    {
      "id": "log-uar-99",
      "domain": "UAR",
      "referenceCode": "UAR-2026-002",
      "applicationId": "a1b2c3d4-app-01",
      "actorUserId": "u-uuid-2",
      "actorRole": "BPO",
      "action": "APPROVE",
      "remarks": "Disetujui sesuai hasil verifikasi unit operasional.",
      "actedAt": "2026-12-02T09:30:00Z"
    }
  ]
}
```

##### 5.2. `POST /api/uam-uar/v1/remediation/execute`
- **Keperluan API:** Mengeksekusi (atau melakukan *retry* atas item berstatus `FAILED`) perubahan hak akses nyata ke WSO2IS setelah tiket UAM atau item UAR mencapai `Approved` — yakni memanggil `PATCH /scim2/v3/Roles/{roleId}/Users` (tambah/cabut role), `PATCH /scim2/Users/{id}` (disable akun bila pensiun/dormant), dan `DELETE /api/users/v1/{userId}/sessions` (putus sesi aktif), lalu memperbarui `execution_status` / `remediation_status` serta mencatat log `SYSTEM`.
- **Tabel Database Terkait:** `uam_request`, `uam_request_items`, `uam_approval_logs`, `uar_campaign`, `uar_review_item`, `uar_approval_logs`.
- **Contoh Request:**
```json
{
  "sourceType": "UAR_CAMPAIGN",
  "sourceId": "uar-uuid-2",
  "itemIds": ["item-uar-2"],
  "terminateSessions": true
}
```
- **Contoh Response (`200 OK`):**
```json
{
  "sourceType": "UAR_CAMPAIGN",
  "sourceId": "uar-uuid-2",
  "summary": { "total": 1, "success": 1, "failed": 0 },
  "results": [
    {
      "itemId": "item-uar-2",
      "roleId": "role-uuid-2",
      "targetUserId": "u-uuid-9",
      "status": "SUCCESS",
      "sessionsTerminated": true
    }
  ]
}
```

---

## 4. Bagian C — Matriks Migrasi Frontend (Penggantian `localStorage` & Mock ke API)

Tabel berikut memetakan secara langsung seluruh sumber `localStorage` dan data *mock* pada codebase frontend saat ini ke endpoint **API Needed** (dan **API Reuse**) yang menggantikannya:

| Modul / File Frontend Saat Ini | Fungsi / State / Mock yang Digantikan | Endpoint Pengganti | Catatan Migrasi |
| :--- | :--- | :--- | :--- |
| `features/admin.applications.v1/components/settings/application-pic.tsx` & `application-pic-model.ts` | `window.localStorage.getItem(storageKey)` + `readPICAssignment()` | `GET /api/uam-uar/v1/applications/{applicationId}/pic` | Pertahankan `picStorageKey` & `readPICAssignment` sementara hanya untuk migrasi satu kali data staging jika dibutuhkan. |
| `features/admin.applications.v1/components/settings/application-pic.tsx` | `window.localStorage.setItem(storageKey, ...)` + `PICPermissionPreview` | `PUT /api/uam-uar/v1/applications/{applicationId}/pic` | Hapus `PICPermissionPreview`; gunakan flag `permissions.canView` / `canUpdate` dari respons API. |
| `features/admin.applications.v1/components/settings/application-pic.tsx` | Array `saved.history` (`PICChange[]`) | `GET /api/uam-uar/v1/applications/{applicationId}/pic/history` | Tampilkan langsung di tabel *"Riwayat perubahan"* dengan format WIB. |
| `apps/console/src/pages/uam/model.ts` & `uam/index.tsx` | `applications` mock, `buildMatrix()` client-side, dan role hardcode pada `realApplications` | `GET /api/uam-uar/v1/applications/{applicationId}/uam/matrix` *(+ Reuse `/scim2/v2/Roles`)* | Hapus `applications` dummy; gunakan daftar aplikasi murni dari `useApplicationList`. |
| `apps/console/src/pages/uam/model.ts` & `uam/index.tsx` | `initialRequests`, state `requests`, dropdown simulasi `actor` | `GET /api/uam-uar/v1/uam/requests` & `GET /api/uam-uar/v1/uam/requests/{requestId}` *(+ Reuse `/scim2/Me`)* | Hapus simulasi peran; otorisasi Drafter/AO mengikuti `allowedActions` dari server. |
| `apps/console/src/pages/uam/index.tsx` | `saveDraft()`, `updateStatus()`, `recordApprovalEvent()`, `download()` (`matrixCsv`) | `POST /api/uam-uar/v1/uam/requests`, `POST .../actions`, `GET .../export` | Eksekusi provisioning otomatis setelah AO terakhir menekan `APPROVE`. |
| `apps/console/src/pages/uar/model.ts` & `uar/index.tsx` | `getUarFollowUpActionLoV()` (seed lokal Fase 1) | `GET /api/uam-uar/v1/variables?entityGroup=UAR_FOLLOW_UP_ACTION&activeOnly=true` | Mengisi dropdown Tindak Lanjut UAR secara dinamis dari `m_general_variable` tanpa hardcode di frontend. |
| `apps/console/src/pages/uar/model.ts` & `uar/index.tsx` | `applications` mock, `initialRequests`, `requestStatus()`, simulasi `role` | `GET /api/uam-uar/v1/uar/campaigns` *(+ Reuse `useApplicationList` & `/scim2/Me`)* | Status agregat campaign dihitung di backend dari tabel `uar_review_item`. |
| `apps/console/src/pages/uar/index.tsx` & `uar/model.ts` | `startCreate()`, `populateItems()` dummy | `POST /api/uam-uar/v1/uar/campaigns` | Snapshot user + role + `lastLogin` ditarik server-side dari WSO2IS & HRIS. |
| `apps/console/src/pages/uar/index.tsx` | `filteredItems`, `visibleItems`, `exportCSV()`, `patchItem()`, `updateRequest()` (NDE), `confirmAction()` | `GET .../items`, `PATCH .../items`, `POST .../actions` | Mendukung pagination server-side, bulk edit rekomendasi/justifikasi, dan *partial return* per item. |
| `apps/console/src/pages/executive-summary/model.ts` & `index.tsx` | `REQUESTS`, `SNAPSHOT_DATE`, `summarize()`, `isOverdue()`, `activePIC()`, `csvForRequests()` | `GET /api/uam-uar/v1/dashboard/summary` & `GET /api/uam-uar/v1/dashboard/applications` | Hapus seluruh data statis; tampilkan KPI real-time sesuai user login. |
| `apps/console/src/pages/executive-summary/index.tsx` | State lokal `enabled` (*Personalize My Stats*) | `GET / PUT /api/uam-uar/v1/dashboard/preferences` *(atau `localStorage` pada tahap awal)* | Prioritas rendah dibanding Domain 1–3 & 5. |
| UAM & UAR Final Execution / Audit View | Catatan *"eksekusi perubahan akses di luar mockup"* | `POST /api/uam-uar/v1/remediation/execute` & `GET /api/uam-uar/v1/audit-logs` | Menghubungkan approval final langsung ke `PATCH /scim2/v3/Roles/{id}/Users` & `DELETE /api/users/v1/{id}/sessions`. |
