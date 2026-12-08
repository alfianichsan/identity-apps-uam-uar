# AI PROJECT KNOWLEDGE BASE (IAM-Telin): UAM, UAR, Executive Summary & Application PIC / Tab UAM UAR

> **Single Source of Truth (SSoT)** for AI Agents and Engineers maintaining and extending the **IAM-Telin** project — a customization of the `wso2/identity-apps` (`apps/console` & `features/admin.applications.v1`) monorepo targeting **WSO2 Identity Server v7.3.x** for IAM Telin access governance requirements: **User Access Management (UAM)**, **User Access Review (UAR)**, **Executive Summary**, and **Application PIC / Tab UAM UAR (`#tab=application-pic`)**.

---

## 1. Project Overview & Architectural Context

- **Project Identity:** **IAM-Telin** — custom enterprise access governance implementation built on top of WSO2 Identity Server v7.3.x for IAM Telin.
- **Repository & Stack:** Fork of `wso2/identity-apps`, monorepo managed via **Nx 17** and **pnpm 8**, written in **React 18**, **TypeScript 5.1**, utilizing **Oxygen UI** (`@oxygen-ui/react`), **Material-UI (MUI)**, and **Semantic UI React** under WSO2 Identity Server v7.3.x architecture.
- **Target Tenant / Console Environment:** `/t/carbon.super/console/...` (Admin Console running on port `9001` during development).
- **Core Customization Goal:** Add governance, compliance, and auditing workflows specifically tailored for IAM Telin enterprise requirements:
  1. **UAM (User Access Management):** Role-position matrix visualization, approval request lifecycle (`Draft` → `Pending` → `Approved` / `Returned`), and CSV export.
  2. **UAR (User Access Review):** Periodic access certification, item-level review (Retain/Revoke/Modify), BPO approval, and audit history.
  3. **Executive Summary:** High-level dashboard widget metrics, overdue tracking, and breakdown by application and status.
  4. **Application PIC / Tab UAM UAR (`#tab=application-pic`):** Application-scoped responsibility assignment (displayed with UI tab & heading label **"UAM UAR"**) managing **Drafter UAM**, **Sequential AO (Application Owner) Steps (1..N)**, **Drafter UAR**, and **Sequential BPO (Business Process Owner) Steps (1..N)**, backed by live WSO2 user search and browser persistence. *(Note: Current phase ends at final `Approved` status as the handover basis for manual IT Telin execution; no auto-provisioning/revocation yet.)*
- **Architectural Hybridity (Current State):** Core application metadata (list, basic configuration) fetches real data from WSO2IS SCIM 2.0 / REST APIs (`useApplicationList`, `useScimUsers`), while custom workflow state, assignments, matrices, and approval histories persist in **browser client-side storage** (`localStorage`) or local mocks.

---

## 2. Complete File Inventory & Change Map

| File Path | Status | Feature Area | Detailed Responsibility |
| :--- | :--- | :--- | :--- |
| `apps/console/src/pages/uam/index.tsx` | **New** | UAM Page | Main UAM console view, matrix rendering, request workflow progression, history table, and SCIM application integration. |
| `apps/console/src/pages/uam/model.ts` | **New** | UAM Model | TypeScript interfaces (`Role`, `Position`, `Assignment`, `Application`, `MatrixRow`, `UAMRequest`, `ApprovalEvent`), matrix building algorithm (`buildMatrix`), and CSV generator. |
| `apps/console/src/pages/uam/styles.tsx` | **New** | UAM Styles | Styled-components layout wrappers (`Content`, `Panel`, `Row`, `Cards`) for UAM console views. |
| `apps/console/src/pages/uar/index.tsx` | **New** | UAR Page | Periodic review console, item filtering, pagination, Drafter vs BPO roles, bulk actions, and modal dialogs. |
| `apps/console/src/pages/uar/model.ts` | **New** | UAR Model | Types (`ReviewRequestInterface`, `AccessItemInterface`, `ApplicationInterface`, `Recommendation`, `ItemStatus`), mock applications, and default review requests. |
| `apps/console/src/pages/uar/styles.tsx` | **New** | UAR Styles | Layout wrappers for UAR console views. |
| `apps/console/src/pages/executive-summary/index.tsx` | **New** | Executive Summary | Dashboard stats widgets, personalization dialog, detail drawer, and application account breakdown cards. |
| `apps/console/src/pages/executive-summary/model.ts` | **New** | Executive Summary | Summary interfaces (`RequestSummary`, `Filters`), KPI aggregator (`summarize`), overdue checker (`isOverdue`), and CSV exporter. |
| `apps/console/src/pages/executive-summary/styles.tsx` | **New** | Executive Summary | Layout wrappers for Executive Summary. |
| `features/admin.applications.v1/components/settings/application-pic.tsx` | **New** | Application PIC / Tab UAM UAR | Application detail tab (`#tab=application-pic`, UI title **"UAM UAR"**) rendering Drafter/AO/BPO assignment editors, approval step builders, history table, and permission preview. |
| `features/admin.applications.v1/components/settings/application-pic-model.ts` | **New** | Application PIC Model | PIC interfaces (`PICAssignment`, `ApprovalStep`, `PICUser`, `PICChange`), step manipulation helpers (`insertApprovalStep`, `removeApprovalStep`, `moveApprovalStep`), storage key generator (`picStorageKey`), and JSON validator/parser (`readPICAssignment`). |
| `features/admin.applications.v1/components/settings/application-pic-user-picker.tsx` | **New** | Application PIC User Picker | Autocomplete / search component leveraging WSO2 SCIM users API (`useScimUsers`) for selecting valid users. |
| `apps/console/src/configs/routes.tsx` | **Modified** | Routing & Navigation | Registers `/uam`, `/uar`, and `/executive-summary` routes into the Console routing system. |
| `apps/console/src/layouts/dashboard-layout.tsx` | **Modified** | Navigation / Sidebar | Groups Executive Summary (`/executive-summary`), UAM (`/uam`), and UAR (`/uar`) into a single native collapsible dropdown menu (`UAM & UAR`) in the WSO2 Console left navigation pane. |
| `features/admin.applications.v1/components/edit-application.tsx` | **Modified** | Application Detail Tabs | Registers `application-pic` (`data-tabid: "application-pic"`, `componentId: "application-pic"`, `menuItem: "UAM UAR"`) in `getFinalRenderingTabPanes()` within the application edit view (`/applications/:id#tab=application-pic`). |

---

## 3. Routing, Navigation & Entry Points

### 3.1. Custom URL Patterns & Hashes
- **Executive Summary:** `/t/carbon.super/console/executive-summary` (or root console dashboard depending on base path).
- **User Access Management (UAM):** `/t/carbon.super/console/uam`
- **User Access Review (UAR):** `/t/carbon.super/console/uar`
- **Application PIC / Tab UAM UAR (`#tab=application-pic`):** `/t/carbon.super/console/applications/:id#tab=application-pic` (displayed in the Application Detail tab bar as **"UAM UAR"**).

### 3.2. Technical Registration Mechanism
- **Routes Definition (`apps/console/src/configs/routes.tsx`):** Custom route entries mapped to imported page components with proper breadcrumb and permission metadata.
- **Side Navigation (`apps/console/src/layouts/dashboard-layout.tsx`):** Groups `executive-summary-mockup`, `uam-mockup`, and `uar-mockup` into a single native Oxygen UI `CollapsibleNavbarItem` dropdown (`id: "uam-uar-governance"`, label `"UAM & UAR"`) under the `manage` category, auto-expanding whenever any child route is active.
- **Application Detail Tabs (`features/admin.applications.v1/components/edit-application.tsx`):** Registered in `getFinalRenderingTabPanes()` with `componentId: "application-pic"`, `"data-tabid": "application-pic"`, and `menuItem: "UAM UAR"`, rendering `<ApplicationPIC />` with `storageKey` derived via `picStorageKey(tenantDomain, application.id, window.location.pathname)`.

---

## 4. Functional & Business Workflow Specifications

### 4.1. Application PIC / Tab UAM UAR (`#tab=application-pic`)
- **UI Display vs Internal Identifiers:** Displayed to users as tab **"UAM UAR"** with `<Header as="h3">UAM UAR</Header>`, while preserving internal hash `#tab=application-pic`, `data-componentid="application-pic"`, and `picStorageKey`.
- **Role Hierarchy:**
  - **Drafter UAM:** Single user responsible for initiating/drafting UAM requests for the application.
  - **AO (Application Owner) Steps (1..N):** Sequential approval chain (`AO 1 → AO 2 → ... → AO N`). Each step is assigned exactly one WSO2 user.
  - **Drafter UAR:** Single user responsible for initiating/drafting UAR certification requests.
  - **BPO (Business Process Owner) Steps (1..N):** Sequential review/approval chain (`BPO 1 → BPO 2 → ... → BPO N`). Each step is assigned exactly one WSO2 user.
- **Validation & SoD Rules (Target Production — see `iam-planning/02-requirements/requirement.md`):**
  - Every position / step user must be a valid WSO2 SCIM user (cannot be empty or legacy placeholder IDs starting with `demo-`).
  - **Mutual Exclusion / Segregation of Duties (SoD):**
    - **UAM:** `Drafter UAM` cannot appear in `AO 1..N`, and vice versa (`Drafter UAM ∩ {AO 1..N} = ∅`); no duplicate user across `AO 1..N`.
    - **UAR:** `Drafter UAR` cannot appear in `BPO 1..N`, and vice versa (`Drafter UAR ∩ {BPO 1..N} = ∅`); no duplicate user across `BPO 1..N`.
  - Minimum 1 step required for active AO and BPO sequences; UAM and UAR period types (**Set Waktu**: `uamPeriodType` / `uarPeriodType` = `"QUARTERLY" | "MONTHLY"` saja, tanpa pemilih kuartal/bulan spesifik) are configured independently per application, and active period alerts are evaluated automatically against the current calendar quarter or month (`YYYY-MM`).
  - Interactive controls allow inserting steps (`+`), deleting steps (`×`), and shifting steps left/right (`← Geser kiri` / `Geser kanan →`).

### 4.2. User Access Management (`console/uam`)
- **Domain Focus — Role-Based Boolean Matrix (`Position × Role`), Sticky Column, Persistent Diff & Active-Holder Editing:**
  - Selecting an application in UAM opens **ONLY the UAM History Table** (`Request`, `Periode`, `SLA Tanggal 15 Bulan N+1`, `Tahap Approval`, `Status`, `Aksi`).
  - The **"Buat Request UAM"** form stays minimal (Request Name + Boolean `Position × Role` Checkbox Matrix from live WSO2IS roles via `useGetApplication` + `useGetRolesList`, `GRANT`/`REVOKE` cell diffs) without cycle-type, comparison-memo, SoD-document, introductory text, or legend blocks.
  - **Minimalist Sticky `Position` Column (`hr_user.position_short_name`), Max-Width + Ellipsis Tooltip & Numeric Pagination (`10` Baris Default):** Master `Position` (sumbu Y) dimuat live dari `GET /api/uam-uar/v1/uam/positions` (`SELECT DISTINCT TRIM(position_short_name) FROM public.hr_user ...`, tanpa fallback dummy). Dilengkapi real-time **Search Position** (`useDeferredValue`) + `TablePaginationBar` bernomor dengan elipsis (`Previous 1 2 3 ... n Next`, default **`10` baris**, opsi `10/25/50`, reset ke halaman `1` saat mencari, mempertahankan full matrix state lintas halaman) dengan padding sel bawaan standar Oxygen UI/Console pada **Tabel History UAM** dan **Tabel Matriks `Position × Role`**. Kolom kiri `Position` (head & body) terkunci rapat dengan `position: sticky; left: 0`, lebar ringkas (`width/max-width: 220px; min-width: 180px`), warna header seragam (`grey[100]`), body opaque (`background.paper`), tipografi proporsional (`0.8125rem` / `13px`, `fontWeight: 500`, `lineHeight: 1.4`), pemotongan `...` (maks. `28` karakter + CSS ellipsis) dengan hover `Tooltip` (`@oxygen-ui/react/Tooltip`) teks asli, dan merender **hanya `positionShortName`** (tanpa user count maupun subteks kode/unit).
  - **Active-Holder Editing (`canEditRequestMatrix` + `applyMatrixRevision`):** Step `0` (`Draft`/`Returned`) is editable only by `Drafter UAM`; step `k` (`Pending`/`Returned`) is editable directly by active `AO k` (auto-logging `Revisi Matriks (AO k)` before Approve/Return; no `"Mode Edit Aktif"` status chip above the table); non-holders and `Approved` tickets are strictly read-only.
  - Direct user activation/deactivation is completely removed from UAM (belongs strictly to UAR).
- **Process Reference Scope (Bagian E & F Only):** `iam-planning/references/Highlight_Guidelines_UAM_UAR_Technical.pdf` is used strictly as a **process reference for Part E (UAM) and Part F (UAR)** only; SLA is **15th of month N+1**; final approver must not hold active user access on the target application; workflow ends at **`Approved`** for manual IT Telin handover.

### 4.3. User Access Review (`console/uar`)
- **Domain Focus — Monthly Certification, 1 Row per `User × Role`, & 9 Dynamic LoV Options (Referensi Bagian F):**
  - Standard cycle **Monthly**, SLA **15th of month N+1**; workflow ends at final **`Approved`** by BPO as manual handover authorization for IT Telin.
  - **Row Granularity (`1 Row = 1 User × Role`):** If a user holds $K$ roles in an application, the UAR review table renders **$K$ separate rows** so Drafter UAR and BPO can select a specific follow-up action per role.
  - **9 Dynamic LoV Options from API (`m_general_variable`, `entity_group = 'UAR_FOLLOW_UP_ACTION'`):** Loaded dynamically via `GET /api/uam-uar/v1/variables?entityGroup=UAR_FOLLOW_UP_ACTION&activeOnly=true` (8 official English reference labels from Part F.4 + 1 direct user-app removal option, clean without section prefixes): `OK_ACCORDING_TO_ASSIGNMENT` (*OK according to assignment*, BA ≤ 1 yr for `User Review`), `ROLE_MODIFICATION` (*Role Modification*, target role + BA), `REQUEST_EXCEPTION` (*Request Exception*, NDE + BA ≤ 1 yr), `DELETE_ROLE` (*Delete Role*), `DELETE_RETIREMENT` (*Delete due to retirement*), `DELETE_INACTIVE_90_DAYS` (*Delete for not logging in > 90 days*), `DELETE_MISMATCH_UAM` (*Delete because it doesn't match UAM*), `DELETE_MUTATION_PROMOTION` (*Delete due to mutation and/or promotion*), and `DELETE_USER_FROM_APPLICATION` (*Delete User from Application*).
  - **Active-Holder Editing (`canEditUARItem`, `canEditUARRequest`, `appendUARRevisionLog`) & Numeric Pagination (`10` Baris Default):** Matching UAM behavior — step `0` (`Draft`/`Returned`) is editable only by `Drafter UAR`; step `k` (`Pending`/`Returned`) is editable directly by active `BPO k` (including all 9 English LoV options, supporting docs/target role, justification, bulk action, and explicit *Simpan Revisi*), automatically logging `Revisi Item UAR (BPO k / Drafter UAR)` on Submit/Approve/Return and enforcing BA/Role/NDE validation on `APPROVE`; non-holders and `Approved` items/campaigns are strictly read-only without extra mode status badges/banners above the table. Both the **UAR Campaign List Table** and **UAR Review Items Table (`User × Role`)** share `CompactTableContainer` (default Oxygen UI/Console cell padding) and `TablePaginationBar` (`Previous 1 2 3 ... n Next`, defaulting to **`10` rows/page**, options `10/25/50`, resetting to page `1` on filter/search while preserving all per-row inputs and bulk selections across pages).

### 4.4. Executive Summary (`console/executive-summary`)
- **Metrics Dashboard:** Aggregates request counts across UAM and UAR workflows.
- **Widgets:** My UAM Requests, UAM Approvals, UAR Requests, UAR Approvals, Drafts, Returned, Approved, and Overdue items.
- **Application Status Cards:** Each application card displays **Application Name**, **Period Type** (`Quarterly` / `Monthly`, synced from Tab `UAM UAR` configuration), active period compliance chips, and retains the **`"Lihat Ringkasan"`** action button.
- **Personalization:** Toggle widget visibility via dialog state and drill down into request detail rows.

---

## 5. Data Models, Storage Schemas & Persistence Layer

### 5.1. Core TypeScript Interfaces (Summary)
```ts
export interface PICUser {
    id: string;
    userName: string;
    displayName: string;
}

export interface ApprovalStep {
    id: string;
    userId: string;
}

export interface PICChange {
    time: string;
    oldAO: string;
    newAO: string;
    oldBPO: string;
    newBPO: string;
    oldAOSteps?: ApprovalStep[];
    newAOSteps?: ApprovalStep[];
    oldBPOSteps?: ApprovalStep[];
    newBPOSteps?: ApprovalStep[];
    oldDrafterUAM?: string;
    newDrafterUAM?: string;
    oldDrafterUAR?: string;
    newDrafterUAR?: string;
}

export interface PICAssignment {
    ao: string;
    bpo: string;
    drafterUAM: string;
    drafterUAR: string;
    aoSteps: ApprovalStep[];
    bpoSteps: ApprovalStep[];
    users: Record<string, PICUser>;
    history: PICChange[];
}
```

### 5.2. Client-Side Storage Map
- **Storage Key Generator (`features/admin.applications.v1/components/settings/application-pic-model.ts`):**
  ```ts
  export const picStorageKey = (tenant: string, applicationId: string, pathname: string): string => {
      const context = pathname.split("/applications")[0];
      return `wso2-console:application-pic-demo:v1:${encodeURIComponent(tenant || "carbon.super")}:${encodeURIComponent(context)}:${encodeURIComponent(applicationId)}`;
  };
  ```
- **JSON Payload Schema (`PICAssignment`):**
  ```json
  {
      "ao": "user-uuid-1",
      "bpo": "user-uuid-2",
      "drafterUAM": "user-uuid-3",
      "drafterUAR": "user-uuid-4",
      "uamPeriodType": "QUARTERLY",
      "uarPeriodType": "MONTHLY",
      "aoSteps": [
          { "id": "ao-step-1", "userId": "user-uuid-1" }
      ],
      "bpoSteps": [
          { "id": "bpo-step-1", "userId": "user-uuid-2" }
      ],
      "users": {
          "user-uuid-1": {
              "id": "user-uuid-1",
              "userName": "john.doe",
              "displayName": "John Doe"
          }
      },
      "history": [
          {
              "time": "2026-11-29T15:30:00.000Z",
              "oldAO": "",
              "newAO": "user-uuid-1",
              "oldBPO": "",
              "newBPO": "user-uuid-2",
              "oldAOSteps": [],
              "newAOSteps": [{ "id": "ao-step-1", "userId": "user-uuid-1" }],
              "oldBPOSteps": [],
              "newBPOSteps": [{ "id": "bpo-step-1", "userId": "user-uuid-2" }],
              "oldDrafterUAM": "",
              "newDrafterUAM": "user-uuid-3",
              "oldDrafterUAR": "",
              "newDrafterUAR": "user-uuid-4"
          }
      ]
  }
  ```

---

## 6. WSO2IS API Integration & Data Fetching Patterns

- **Application Listing:** `useApplicationList("advancedConfigurations,templateId,clientId,issuer", 100, 0, undefined, true, true)` imported from `@wso2is/admin.applications.v1/api/application`.
- **User Search / Picker (`ApplicationPICUserPicker`):** Queries WSO2 SCIM 2.0 users endpoint (typically `/scim2/Users?filter=...`) to resolve valid user IDs, `userName`, and `displayName` for assignment steps.
- **Authentication & Tenant Context:** Automatically leverages the active session Bearer token and tenant domain (`carbon.super` or organization path) managed by the WSO2 Console auth context.

---

## 7. Cross-Feature Data Flow & Relationship Diagram

### 7.1. Data Flow Architecture
```
[ WSO2IS SCIM / REST APIs ]
         │ (GET /scim2/Users, /api/server/v1/applications)
         ▼
[ Custom React Pages / Tabs — IAM-Telin ]
   ├── console/uam (Matrix & Approval Workflow)
   ├── console/uar (Access Review & Certification)
   ├── console/executive-summary (KPI Dashboard)
   └── applications/:id#tab=application-pic (Tab "UAM UAR" — PIC, SoD & Set Waktu)
         │
         ├─► React State / Local Context
         └─► Browser localStorage Adapters (Fase 1 Clickable Prototype):
               • wso2-console:application-pic-demo:v1:<tenant>:<context>:<appId> (PIC + Set Waktu)
               • wso2-console:uam-state:v1 (UAM Baselines, Direct User↔App & Requests)
               • wso2-console:uar-state:v1 (UAR Campaigns, Items & BPO Return History)
               • wso2-console:exec-summary-prefs:v1 (Widget Personalization)
```

### 7.2. Module Inter-relationships
- **Application PIC / Tab UAM UAR (`#tab=application-pic`)** is scoped per application (`applicationId`). While assignments currently persist in `localStorage`, future backend integration should link these AO/BPO approval chains directly to the application's authorization and workflow configuration APIs.

---

## 8. UI/UX & Component Conventions

- **Design System:** Strict adherence to **Oxygen UI** (`@oxygen-ui/react`), **Material-UI (MUI)** `styled` API, and **Semantic UI React** components (`Segment`, `Header`, `Message`, `Form`, `Table`, `Button`) matching native WSO2 Console aesthetics.
- **Accessibility & Identifiers:** Component identifiers (`data-componentid`) maintained on wrapper elements (e.g., `data-componentid="application-pic"`).
- **Internationalization (i18n):** Namespace-based keys via `@wso2is/i18n` (or fallback bilingual Indonesian/English labels in custom prototypes).

---

## 9. Keputusan Arsitektur Backend API Embedded pada WSO2IS v7.3.1 (Locked — Tanpa Standalone Terpisah)

Untuk memigrasikan persistensi dari `localStorage` ke PostgreSQL (`shared_db`, berdampingan dengan `shared_added_table.sql`) pada Fase 2 **tanpa menambah server/service standalone terpisah**, arsitektur backend IAM-Telin **dikunci pada Custom JAX-RS Web Application (`api#uam-uar#v1.war`)** di dalam Embedded Tomcat 9 (`9.0.113`) milik **WSO2 Identity Server v7.3.1** (`wso2is-7.3.1-IAM`).

### 9.1. Perbandingan 2 Opsi Native WSO2IS

| Aspek | **Opsi Terpilih: Custom JAX-RS `.war` (`api#uam-uar#v1.war`)** | Alternatif: Custom OSGi Bundle (`.jar` di `dropins/`) |
| :--- | :--- | :--- |
| **Lokasi Deploy** | `<IS_HOME>/repository/deployment/server/webapps/api#uam-uar#v1.war` (context `/api/uam-uar/v1` & `/t/{tenant}/api/uam-uar/v1`) | `<IS_HOME>/repository/components/dropins/` |
| **Auth Bearer Token** | Host-level global **`AuthenticationValve`** & **`AuthorizationValve`** + `[[resource.access_control]]` di `deployment.toml` | Registrasi servlet manual via `HttpService`, konfigurasi lebih kompleks |
| **Database (`shared_db`)** | Plain JDBC via JNDI `jdbc/IAM_UAM_UAR_DB` (`[datasource.IAM_UAM_UAR_DB]`, fallback `jdbc/SHARED_DB`), driver `postgresql-42.7.15.jar` bawaan | Sama, namun memerlukan manajemen manual `Import-Package` OSGi |
| **OSGi Service In-JVM** | Penuh via `PrivilegedCarbonContext.getOSGiService(...)` (`<Environments>CXF3,Carbon</Environments>`) | Penuh via Declarative Services (`@Reference`) |
| **Hot-Redeploy** | **~2–3 detik tanpa restart WSO2IS** (salin `.war` ke `webapps/`) | Wajib restart JVM WSO2IS tiap perubahan |

### 9.2. Spesifikasi Runtime & Konfigurasi `deployment.toml` (Terverifikasi pada `wso2is-7.3.1-IAM`)

- **Modul Maven:** `backend/uam-uar-api/` (`packaging=war`, `finalName=api#uam-uar#v1`), Java 21, Maven 3.9, **`org.apache.cxf.jaxrs.servlet.CXFNonSpringJaxrsServlet`** (*zero Spring XML*, *zero ORM*), `META-INF/webapp-classloading.xml` (`ParentFirst=false`, `<Environments>CXF3,Carbon</Environments>`), `META-INF/context.xml` (`JarScanFilter tldSkip="*.*"` tanpa menduplikasi Valve global).
- **Ekstraksi Konteks User (Anti-Spoofing):** Token Bearer dari Console divalidasi oleh `AuthenticationValve`; backend mengambil `AuthenticatedUser` dari `IdentityContext` / `PrivilegedCarbonContext` lalu menyelesaikan SCIM `userId` via `RealmService` / `AbstractUserStoreManager` untuk otorisasi peran nyata (`Drafter UAM/UAR`, `AO k`, `BPO k`).
- **Snippet `<IS_HOME>/repository/conf/deployment.toml`:**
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
- **CORS & Frontend Origin:** `[cors]` di `deployment.toml` sudah mengizinkan `https://localhost:9001` & `https://localhost:9000` (`GET, POST, PUT, PATCH, DELETE, OPTIONS`), sehingga `apps/console` (`serverOrigin = https://localhost:9443`) memanggil `${serverOrigin}/api/uam-uar/v1/*` langsung via `AsgardeoSPAClient` tanpa webpack proxy tambahan.

---

## 10. Agent Guardrails, Implementation Progress Log & Planning References

- **Progress Log (Single Source of Truth):**
  - `[DONE] Step 1`: Re-strukturisasi `planning-workflow.md` (Fase 1 = Frontend Clickable Prototype, Fase 2 = Backend API & DB) dan penambahan Referensi Arsitektur Custom Backend API WSO2IS v7.3.x.
  - `[DONE] Step 2`: Pemasangan ikon sidebar kontekstual berbeda — `ShieldCheckIcon` (grup `UAM & UAR`), `getSidePanelIcons().insights` (Executive Summary), `UserKeyIcon` (UAM), dan `DocumentCheckIcon` (UAR).
  - `[DONE] Step 3`: Implementasi SoD Mutual Exclusion dua arah (`excludeUserIds` pada `ApplicationPICUserPicker` + `findPICSoDConflict`) dan konfigurasi **Set Waktu** terpisah (`QUARTERLY` Q1–Q4 & `MONTHLY` 1–12) untuk UAM & UAR pada `application-pic.tsx` & `application-pic-model.ts` dengan backward compatibility `picStorageKey`.
  - `[DONE] Step 4`: Implementasi clickable Modul UAM (`wso2-console:uam-state:v1`): filter aplikasi terkonfigurasi UAM, `<Alert severity="info">` jadwal aktif, Matriks X-Y interaktif (`Position × Role`), Direct User Deactivation tanpa interupsi Position/Role, serta Approval & Return berjenjang (`AO N → ... → AO 1 → Drafter UAM`) + CSV handover IT Telin.
  - `[DONE] Step 5`: Implementasi clickable Modul UAR (`wso2-console:uar-state:v1`: filter aplikasi terkonfigurasi UAR, `<Alert severity="info">` periode aktif, Populate dari baseline UAM dengan `appAccessStatus: ACTIVE | INACTIVE`, 12 rekomendasi + justifikasi + NDE, Return berjenjang `BPO N → ... → BPO 1 → Drafter UAR`, CSV handover IT Telin) dan penyambungan Executive Summary (`wso2-console:exec-summary-prefs:v1`) ke data live `localStorage` PIC + UAM + UAR. Fase 1 Frontend Clickable Prototype **100% selesai & terverifikasi** (`eslint` 0 error, `tsc --noEmit` 0 error pada file proyek, smoke test 5/5 lulus).
  - `[DONE] Revisi Set Waktu (Simplified Period Type)`: Menyederhanakan konfigurasi **Set Waktu** di Tab `UAM UAR` agar hanya menyimpan `uamPeriodType` & `uarPeriodType` (`"QUARTERLY" | "MONTHLY"`), menghapus seluruh selector kuartal (`Q1–Q4`) & bulan (`Jan–Des`), menjaga *backward-compatibility* `readPICAssignment` terhadap payload `localStorage` lama, menghitung periode aktif & `<Alert severity="info">` di UAM/UAR/Executive Summary otomatis dari kalender berjalan (`Q1..Q4` / `YYYY-MM`), serta menyinkronkan seluruh dokumen `iam-planning/` dan DDL usulan (`uam_period_type`, `uar_period_type` pada `application_pic_config`).
  - `[DONE] Revisi Sumbu X Matriks UAM Dinamis (WSO2IS Live Roles)`: Menghapus `DEFAULT_UAM_ROLES` dummy pada `apps/console/src/pages/uam/model.ts` & `index.tsx`; mengganti pengambilan role aplikasi menjadi `useGetApplication` + `useGetRolesList` (mendukung audience `APPLICATION` maupun `ORGANIZATION` serta adaptif SCIM2 v2/v3) lengkap dengan *loading/error/empty state*, sinkronisasi otomatis role baru/dihapus tanpa fallback dummy, serta pembaruan baseline hanya setelah AO Final `Approved`.
  - `[DONE] Revisi Matriks UAM Boolean RBAC (Checkbox Grant/Revoke)`: Mengganti stepper angka (`- / +`) dan `matrixCounts` pada `apps/console/src/pages/uam/` menjadi pemetaan boolean (`matrix: Record<string, Record<string, boolean>>` dengan Oxygen UI `Checkbox`), menyimpan `baselineMatrix` + `changeItems` (`GRANT` / `REVOKE`) beserta highlight `Ditambahkan` / `Dicabut` untuk review AO `1..N`, memindahkan jumlah user menjadi badge *read-only* `userCount` di kolom Position, menjaga migrasi otomatis data `matrixCounts` lama di `readUAMStore`, serta menyinkronkan seluruh dokumen `iam-planning/`.
  - `[DONE] Revisi Batas Domain UAM vs UAR (Docs Only) & Refactor UX Copy + Native <Hint>`: Memindahkan alur Direct `User ↔ Application` Activation/Deactivation (`DEACTIVATE_APP_USER`/`ACTIVATE_APP_USER`) dari UAM ke **UAR** pada seluruh dokumen `iam-planning/` (implementasi pemindahan kode dicatat di `S5-04`), serta memperbaiki seluruh Title, Subtitle, dan keterangan bantu pada `application-pic.tsx`, `uam/index.tsx`, `uar/index.tsx`, dan `executive-summary/index.tsx` menggunakan komponen native `<Hint>` (`@wso2is/react-components`) tanpa mengubah logic flow.
  - `[DONE] UAM History-First & Penyederhanaan Form Create UAM (S5-04)`: Mengubah tampilan awal detail aplikasi UAM agar **hanya menampilkan Tabel History UAM** (Matriks `Position × Role` hanya di form *Buat / Detail Request*), menyederhanakan form Buat Request UAM (tanpa input jenis siklus, memo perbandingan, maupun referensi dokumen SoD), serta menghapus seluruh aksi aktivasi/deaktivasi user dari halaman UAM.
  - `[DONE] 9 Opsi Dynamic LoV UAR, 1 Baris per User × Role & Executive Summary Tipe Periode (S5-05)`: Membatasi referensi PDF hanya pada **Bagian E & F**, menyinkronkan tabel serbaguna **`m_general_variable`** (`entity_group = 'UAR_FOLLOW_UP_ACTION'`) + API `GET /api/uam-uar/v1/variables` dengan **9 opsi lengkap** (8 opsi F.4 A–H + `REMOVE_USER_FROM_APP`), menerapkan granularitas **1 baris per pasangan `User × Role`** pada tabel UAR (berhenti di `Approved` tanpa tahap pasca-approval tambahan), serta menampilkan **Nama Aplikasi + Tipe Periode** (`Quarterly` / `Monthly`) sambil mempertahankan tombol `"Lihat Ringkasan"` di Executive Summary.
  - `[DONE] Tab UAM UAR Ringkas, Sticky Kolom Position, Diff Persisten & Active-Holder Editing UAM (S5-06)`: Menghapus teks `"Alur persetujuan: Drafter → ..."` (dan helper `flowLabel`) di `application-pic.tsx`, menambahkan kolom `Position` sticky (`position: sticky; left: 0`, `overflow-x: auto`), legenda & badge `+ Ditambahkan` / `− Dicabut` persisten di setiap record riwayat UAM (`baselineMatrix` immutable), serta **Active-Holder Editing** (`canEditRequestMatrix` + `applyMatrixRevision` + auto-commit revisi saat Submit/Approve/Return) untuk Drafter maupun `AO 1..N`.
  - `[DONE] Penyederhanaan UI Modul UAM (S5-07)`: Menghapus blok *"Ringkasan perubahan hak akses terhadap baseline"* beserta list chip perubahannya pada halaman Detail Request UAM serta menghapus kolom *"Perubahan Matriks"* dari Tabel History UAM (`apps/console/src/pages/uam/index.tsx`), menjaga tampilan tetap ringkas sambil mempertahankan sticky kolom `Position`, badge sel `+ Ditambahkan` / `− Dicabut`, dan Active-Holder Editing.
  - `[DONE] Perapian Minimalis Tabel Matriks UAM (S5-08)`: Menghapus teks pengantar sebelum tabel matriks, menghapus chip `"Mode Edit Aktif"`/`"Mode Lihat"`, menghapus legenda perubahan vs baseline (`renderMatrixLegend` & `draftChanges`), serta merapikan kolom sticky `Position` agar hanya menampilkan `position.name` tanpa jumlah user maupun kode/unit (`apps/console/src/pages/uam/index.tsx` & `styles.tsx`), sambil mempertahankan sticky scroll, badge sel `+ Ditambahkan`/`− Dicabut`, dan Active-Holder Editing.
  - `[DONE] Standarisasi 9 Opsi LoV Tindak Lanjut UAR Bahasa Inggris (S5-09)`: Memperbarui seluruh 9 opsi LoV `UAR_FOLLOW_UP_ACTION` di `apps/console/src/pages/uar/`, `requirement.md`, `uam-uar-analysis.md`, `api-specification-uam-uar.md`, dan seed SQL `01_uam_uar_schema.sql` ke label Bahasa Inggris resmi sesuai referensi Bagian F.4 (`OK according to assignment`, `Role Modification`, `Request Exception`, `Delete Role`, `Delete due to retirement`, `Delete for not logging in > 90 days`, `Delete because it doesn't match UAM`, `Delete due to mutation and/or promotion`, dan `DELETE_USER_FROM_APPLICATION`: `Delete User from Application`) tanpa prefix `4.a`–`4.h`, dengan migrasi *graceful fallback* bagi data `localStorage` lama.
  - `[DONE] Active-Holder Editing Modul UAR (S5-10)`: Menambahkan `canEditUARItem`, `canEditUARRequest`, `diffUARItems`, dan `appendUARRevisionLog` pada `apps/console/src/pages/uar/model.ts` & `index.tsx` sehingga step `0` (`Draft`/`Returned`) hanya dapat diedit oleh `Drafter UAR`, step `k` (`Pending`/`Returned`) dapat diedit langsung oleh `BPO k` aktif (9 opsi LoV Bahasa Inggris, dokumen pendukung/role tujuan, justifikasi, *bulk action*, dan *Simpan Revisi*) dengan pencatatan `Revisi Item UAR (BPO k / Drafter UAR)` otomatis pada `Riwayat Tindakan UAR` saat Submit/Approve/Return serta penegakan validasi BA/Role/NDE saat `APPROVE`, sementara non-pemegang step dan status `Approved` sepenuhnya *read-only* tanpa banner/chip mode tambahan di atas tabel; menyinkronkan seluruh dokumen `iam-planning/`.
  - `[DONE] Migrasi DDL Governance PostgreSQL shared_db (P2-01)`: Mengeksekusi [01_uam_uar_schema.sql](../database/proposed/01_uam_uar_schema.sql) hasil refactoring (**0 kolom/index berunsur `wso2`**: `wso2_app_id → application_id`, `wso2_role_id → role_id`; penambahan aksi `'REVISE'` pada `uam_approval_logs` & `uar_approval_logs`, `uar_campaign.approved_at`, `uar_review_item.effective_date`, dan partial unique index `uq_uam_request_items_matrix_cell`) secara transaksional & idempoten pada database **`shared_db`** (PostgreSQL 16.14, container `postgres-wso2is`), menghasilkan **12 tabel governance baru** + **47 index** + **12 baris seed `m_general_variable`** (9 opsi English `UAR_FOLLOW_UP_ACTION`, 1 `SYSTEM_SLA_CONFIG`, 2 `APP_PERIOD_TYPE`) berdampingan satu datasource dengan 6 tabel existing `shared_added_table.sql` (`hr_user`: 746 baris, `iam_user_application_access`: 53 baris, `position_group_mapping`: 411 baris, `position_group_mapping_history`: 411 baris tetap utuh), serta menyinkronkan skrip rollback `02_uam_uar_drop.sql`, ERD, dan API Spec.
  - `[DONE] Keputusan Arsitektur Backend Embedded WSO2IS v7.3.1 (Pre-P2-02)`: Mengunci backend API `/api/uam-uar/v1/*` pada **Custom JAX-RS Webapp (`backend/uam-uar-api/` → `api#uam-uar#v1.war`)** di dalam Embedded Tomcat 9 (`wso2is-7.3.1-IAM`) memakai `CXFNonSpringJaxrsServlet`, `<Environments>CXF3,Carbon</Environments>`, global `AuthenticationValve`/`AuthorizationValve` + `[[resource.access_control]]`, dan plain JDBC via JNDI `jdbc/IAM_UAM_UAR_DB` → `shared_db` (tanpa standalone service terpisah); seluruh toolchain lokal terverifikasi (OpenJDK 21.0.11, Maven 3.9.15, WSO2IS 7.3.1 aktif di `:9443`).
  - `[DONE] Skeleton Maven api#uam-uar#v1.war, Auth/JNDI Foundation & Domain 0 API (P2-02)`: Membangun modul Maven `backend/uam-uar-api/` (`27 KB` `.war`, zero Spring/ORM/Nexus, 6/6 JUnit 5 lulus) berisi `DataSourceProvider` (JNDI `jdbc/IAM_UAM_UAR_DB` fallback `jdbc/SHARED_DB`), `ActorContextResolver` (ekstraksi SCIM `userId` UUID nyata via `PrivilegedCarbonContext`), `ApiExceptionMapper`, `HealthResource` (`/health`), dan `VariablesResource` (`GET/POST/PUT /variables`); ter-deploy & terverifikasi live pada `wso2is-7.3.1-IAM` (`401` unauth, `200` memuat 9 opsi LoV Bahasa Inggris dari `shared_db`, `200` `/health` dengan `db: "UP"` & `userId` UUID `admin`, `400` validation error), serta memperbarui `deployment.toml` dengan `http_method = "GET,POST,PUT,PATCH,DELETE"` (CORS `OPTIONS` aman) dan `[tenant_context.rewrite] custom_webapps = ["/api/uam-uar/v1/"]`.
  - `[DONE] SOP Backend .war & Living Deployed API Registry`: Menyusun [sop-backend-war-wso2is.md](../05-sop-and-registry/sop-backend-war-wso2is.md) dan [deployed-api-registry.md](../05-sop-and-registry/deployed-api-registry.md) berbasis codebase aktual `backend/uam-uar-api/` serta mengunci aturan *Definition of Done (DoD)* pembaruan Living Registry pada setiap task API (`P2-03`–`P2-06`).
  - `[DONE] API Domain 1 Application PIC (P2-03)`: Mengimplementasikan `ApplicationPicResource`, `ApplicationPicService`, `ApplicationPicRepository` (transaksi atomik + `FOR UPDATE` optimistic locking `409` + validasi SoD Mutual Exclusion `422` + audit snapshot `pic_config_audit_logs`) & 6 unit test JUnit 5 (`12/12` lulus, `50 KB` WAR); *hot-deploy* tanpa restart ke `wso2is-7.3.1-IAM`, terverifikasi *live* 6/6 skenario (`200` default `v0`, `422` SoD, `200` create `v1`, `409` stale version, `200` update `v2`, `200` history `total: 2`), dan dicatat ke [deployed-api-registry.md](../05-sop-and-registry/deployed-api-registry.md).
  - `[DONE] Penyempurnaan Tabel Matriks UAM & Master hr_user.position_short_name (S5-11)`: Menyelaraskan sumber master `Position` ke `DISTINCT TRIM(hr_user.position_short_name)` di `01_uam_uar_schema.sql` (`position_role_matrix`, `uam_request_items`), ERD `requirement.md`, `api-specification-uam-uar.md`, `uam-uar-analysis.md`, dan `apps/console/src/pages/uam/model.ts` (`positionShortName`); menambahkan real-time **Search Position** tanpa kehilangan state matriks + *empty state*; menyamakan warna header & body kolom `Position` dengan kolom role lainnya; serta memperbaiki `minWidth: 0` Flexbox + `borderCollapse: "separate"` agar kolom `Position` benar-benar sticky saat scroll horizontal.
  - `[DONE] API Domain 2 User Access Management / UAM (P2-04)`: Mengimplementasikan 8 endpoint Domain 2 (`UamResource`, `ApplicationUamResource`, `UamService`, `UamRepository`, `UamDtos` + 5 unit test JUnit 5, total `17/17` lulus, `100 KB` WAR): `GET /uam/positions` (`602` nilai unik nyata dari `hr_user.position_short_name`), `GET /applications/{appId}/uam/matrix`, `GET/POST /uam/requests`, `GET/PATCH /uam/requests/{id}` (Active-Holder Editing + log `'REVISE'`, `403` bagi non-pemegang step), `POST .../actions` (Return berjenjang `step - 1` + promosi baseline `position_role_matrix` saat Final `Approved`), dan `GET .../export` CSV UTF-8 BOM anti-injection; *hot-deploy* tanpa restart ke `wso2is-7.3.1-IAM`, terverifikasi *live* 8/8 endpoint, dan dicatat ke [deployed-api-registry.md](../05-sop-and-registry/deployed-api-registry.md) (total 15 endpoint LIVE).
  - `[DONE] Live hr_user Positions Wiring, Pagination Default 10 Baris UAM/UAR & Font Kolom Position (S5-12)`: Menghapus total dummy positions di `apps/console/src/pages/uam/` dan menyambungkan langsung ke `GET /api/uam-uar/v1/uam/positions` via `useRequest` (`AsgardeoSPAClient` + SWR, 602 data `hr_user`, tanpa fallback dummy); menerapkan pagination default `10` baris (`10/25/50`, `Menampilkan X–Y dari Z data`, reset ke halaman `1` saat filter/search, state edit/seleksi lintas halaman tetap utuh) pada 4 tabel utama UAM & UAR; serta menyesuaikan tipografi kolom sticky `Position` (`0.8125rem` / `13px`) dan menyinkronkan dokumen `iam-planning/`.
  - `[DONE] Standarisasi Desain Tabel UAM/UAR: Max-Width + Ellipsis Tooltip Position, Padding Default Console & Numeric Pagination (S5-13)`: Membatasi lebar kolom sticky `Position` (`width/max-width: 220px; min-width: 180px`) dengan pemotongan `...` (maks. `28` karakter + CSS ellipsis) & hover `Tooltip` (`@oxygen-ui/react/Tooltip`) teks lengkap; memulihkan padding bawaan standar Oxygen UI/Console pada seluruh tabel UAM & UAR sambil mempertahankan border/header/hover seragam; serta mengganti pagination ke `TablePaginationBar` bernomor dengan elipsis (`@mui/material/Pagination`: `Previous 1 2 3 ... 8 9 n Next`, `siblingCount={1}`, `boundaryCount={2}`) sejajar simetris dengan rentang data & opsi baris `10/25/50`.
  - `[DONE] Live End-to-End Tab UAM UAR (PIC) & Modul UAM INSERT ke PostgreSQL (P2-07 Parsial)`: Menambahkan `GET /api/uam-uar/v1/applications/pic?module=UAM` (`ApplicationPicResource`, endpoint LIVE ke-16 di `deployed-api-registry.md`); menyambungkan Tab `UAM UAR` (`features/admin.applications.v1/components/settings/application-pic.tsx`) langsung ke `GET/PUT /applications/{id}/pic` + `GET .../pic/history` (`application_pic_config`, `pic_approval_steps`, `pic_config_audit_logs`); serta menyambungkan seluruh alur modul UAM (`apps/console/src/pages/uam/`) ke PostgreSQL (`GET/POST /uam/requests`, `GET/PATCH /uam/requests/{id}`, `POST .../actions`, `GET .../uam/matrix`) dengan identitas user login nyata (`state.profile.profileInfo.id`) tanpa dropdown simulasi peran.
  - `[DONE] API Domain 3 User Access Review / UAR (P2-05)`: Mengimplementasikan 6 endpoint Domain 3 (`UarResource`, `ApplicationUarResource`, `UarService`, `UarRepository`, `UarDtos` + 4 unit test `UarServiceTest`, total `21/21` JUnit 5 lulus, `171 KB` WAR): `GET /applications/{appId}/users` (`public.iam_user_application_access` + `hr_user` + `position_role_matrix`), `GET/POST /uar/campaigns` (Populate 1 baris per `User × Role` + SLA tgl 15 bulan N+1), `GET/PATCH /uar/campaigns/{id}/items` (validasi 9 opsi LoV `m_general_variable` + Active-Holder Editing + log `'REVISE'` + `?format=csv` UTF-8 BOM), dan `POST .../actions` (`SUBMIT`/`RESUBMIT`/`APPROVE`/`RETURN` berjenjang `step - 1` + validasi `extra_config` BA ≤ 1 tahun/Role Tujuan/NDE + audit `user_application_status_logs` saat Final `Approved`); *hot-deploy* tanpa restart ke `wso2is-7.3.1-IAM`, terverifikasi *live* 9/9 skenario, dan dicatat ke [deployed-api-registry.md](../05-sop-and-registry/deployed-api-registry.md) (total **22 endpoint LIVE**).
  - `[DONE] API Domain 4 & 5 Dashboard & Audit Logs (P2-06)`: Mengimplementasikan 3 endpoint terakhir backend (`DashboardResource`, `AuditLogResource`, `DashboardAndAuditService`, `DashboardAndAuditRepository`, `DashboardAndAuditDtos` + 3 unit test `DashboardAndAuditServiceTest`, total **`24/24` JUnit 5 lulus**, `196 KB` WAR): `GET /dashboard/summary` (8 KPI widget + `completionPercent` + daftar request lintas UAM/UAR), `GET /dashboard/applications` (breakdown per aplikasi + `userRolesInApp`), dan `GET /audit-logs` (`UNION ALL` 4 tabel `PIC`/`UAM`/`UAR`/`USER_APP_STATUS` + `?format=csv` UTF-8 BOM); *hot-deploy* tanpa restart ke `wso2is-7.3.1-IAM`, terverifikasi *live*, dan dicatat ke [deployed-api-registry.md](../05-sop-and-registry/deployed-api-registry.md) (total **25 endpoint LIVE** — seluruh backend Fase 2 selesai 100%).
  - `[DONE] Full Frontend Live Wiring & Penghapusan Simulasi Peran (P2-07 — Fase 2 100% Selesai)`: Menyambungkan modul **UAR** (`apps/console/src/pages/uar/{model,index}.tsx`) ke live Domain 0 (`GET /variables?entityGroup=UAR_FOLLOW_UP_ACTION&activeOnly=true`) & Domain 3 (`GET /applications/pic?module=UAR`, `GET/POST /uar/campaigns`, `GET/PATCH .../items`, `POST .../actions`, `?format=csv`) dan **Executive Summary** (`apps/console/src/pages/executive-summary/{model,index}.tsx`) ke live Domain 4 (`GET /dashboard/summary`, `GET /dashboard/applications`); menghapus `PICPermissionPreview`, `picPermissionMode`, seluruh dropdown simulasi peran, serta cerminan `localStorage` sementara di `application-pic.tsx`. Terverifikasi ESLint (**0 error** pada 8 file) dan `tsc --noEmit` (**0 error total** pada `apps/console`).
- **DO'S:**
  - Preserve `picStorageKey` structure (`wso2-console:application-pic-demo:v1:...`), `PICAssignment` schema, and validation parser (`readPICAssignment`) to prevent breaking user assignments stored in developer/staging browsers.
  - Retain `#tab=application-pic`, `data-tabid="application-pic"`, `data-componentid="application-pic"`, and Oxygen UI / Semantic UI component styling consistency even though the visible tab/header label is **"UAM UAR"**.
  - **Living API Registry DoD (`P2-03`–`P2-06`):** Every newly built and deployed backend endpoint in `backend/uam-uar-api/` MUST be added to [deployed-api-registry.md](../05-sop-and-registry/deployed-api-registry.md) (summary table + detailed spec + `curl` verification) immediately upon deployment to `wso2is-7.3.1-IAM`.
- **DON'TS:**
  - Do not use `wso2` as a prefix or suffix in any database table column or index name (`application_id`, `role_id`, `user_id` — never `wso2_app_id`, `wso2_role_id`, `wso2_user_id`).
  - Do not modify core WSO2 authentication or routing modules outside of the designated extension points.
  - Do not hardcode user IDs without fallback handling for deleted/non-existent WSO2 users.
- **Planning & Architecture Documentation (`iam-planning/`):**
  - Analysis & Process Flows: [uam-uar-analysis.md](../01-analysis/uam-uar-analysis.md)
  - Menu-Driven FRS & Reconciled ERD: [requirement.md](../02-requirements/requirement.md)
  - API Specification (Reuse vs Needed): [api-specification-uam-uar.md](../02-requirements/api-specification-uam-uar.md)
  - Implementation Checklist: [planning-workflow.md](../03-planning/planning-workflow.md)
  - Existing Team DB Schema (DO NOT MODIFY): [shared_added_table.sql](../database/existing/shared_added_table.sql)
  - Proposed Governance DDL: [01_uam_uar_schema.sql](../database/proposed/01_uam_uar_schema.sql)
  - Backend `.war` Developer SOP: [sop-backend-war-wso2is.md](../05-sop-and-registry/sop-backend-war-wso2is.md)
  - Deployed Backend API Living Registry: [deployed-api-registry.md](../05-sop-and-registry/deployed-api-registry.md)
