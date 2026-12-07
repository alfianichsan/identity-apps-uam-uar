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
  4. **Application PIC / Tab UAM UAR (`#tab=application-pic`):** Application-scoped responsibility assignment (displayed with UI tab & heading label **"UAM UAR"**) managing **Drafter UAM**, **Sequential AO (Approval Officer) Steps (1..N)**, **Drafter UAR**, and **Sequential BPO (Business Process Owner) Steps (1..N)**, backed by live WSO2 user search and browser persistence.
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
| `apps/console/src/layouts/dashboard-layout.tsx` | **Modified** | Navigation / Sidebar | Adds sidebar menu items for Executive Summary, UAM, and UAR in the WSO2 Console left navigation pane. |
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
- **Side Navigation (`apps/console/src/layouts/dashboard-layout.tsx`):** Menu items added under the main sidebar navigation config array pointing to respective route paths using Oxygen UI / Semantic UI icon definitions.
- **Application Detail Tabs (`features/admin.applications.v1/components/edit-application.tsx`):** Registered in `getFinalRenderingTabPanes()` with `componentId: "application-pic"`, `"data-tabid": "application-pic"`, and `menuItem: "UAM UAR"`, rendering `<ApplicationPIC />` with `storageKey` derived via `picStorageKey(tenantDomain, application.id, window.location.pathname)`.

---

## 4. Functional & Business Workflow Specifications

### 4.1. Application PIC / Tab UAM UAR (`#tab=application-pic`)
- **UI Display vs Internal Identifiers:** Displayed to users as tab **"UAM UAR"** with `<Header as="h3">UAM UAR</Header>`, while preserving internal hash `#tab=application-pic`, `data-componentid="application-pic"`, and `picStorageKey`.
- **Role Hierarchy:**
  - **Drafter UAM:** Single user responsible for initiating/drafting UAM requests for the application.
  - **AO (Approval Officer) Steps (1..N):** Sequential approval chain (`AO 1 → AO 2 → ... → AO N`). Each step is assigned exactly one WSO2 user.
  - **Drafter UAR:** Single user responsible for initiating/drafting UAR certification requests.
  - **BPO (Business Process Owner) Steps (1..N):** Sequential review/approval chain (`BPO 1 → BPO 2 → ... → BPO N`). Each step is assigned exactly one WSO2 user.
- **Validation Rules:**
  - Every position / step user must be a valid WSO2 SCIM user (cannot be empty or legacy placeholder IDs starting with `demo-`).
  - Minimum 1 step required for AO and BPO sequences.
  - Interactive controls allow inserting steps (`+`), deleting steps (`×`), and shifting steps left/right (`← Geser kiri` / `Geser kanan →`).

### 4.2. User Access Management (`console/uam`)
- **Matrix View:** Cross-references `Position` rows against `Role` columns, displaying user assignment counts.
- **Workflow Lifecycle:** `Draft` → `Pending` (submitted to AO sequence) → `Approved` or `Returned` (back to Drafter with remarks).
- **Data Integration:** Combines pre-existing mockup applications with real applications fetched from WSO2IS via `useApplicationList`.

### 4.3. User Access Review (`console/uar`)
- **Certification Workflow:** Periodic access review grouped by application and quarter/year.
- **Item Review:** Reviewers (Drafter / BPO) inspect user access items, assign recommendations (`Retain`, `Revoke`, `Modify`, etc.), provide justifications, and update statuses (`Draft`, `Pending`, `Approved`, `Returned`).

### 4.4. Executive Summary (`console/executive-summary`)
- **Metrics Dashboard:** Aggregates request counts across UAM and UAR workflows.
- **Widgets:** My UAM Requests, UAM Approvals, UAR Requests, UAR Approvals, Drafts, Returned, Approved, and Overdue items.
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
   └── applications/:id#tab=application-pic (Tab "UAM UAR" — PIC & Step Config)
         │
         ├─► React State / Local Context
         └─► Browser localStorage (wso2-console:application-pic-demo:v1:...)
```

### 7.2. Module Inter-relationships
- **Application PIC / Tab UAM UAR (`#tab=application-pic`)** is scoped per application (`applicationId`). While assignments currently persist in `localStorage`, future backend integration should link these AO/BPO approval chains directly to the application's authorization and workflow configuration APIs.

---

## 8. UI/UX & Component Conventions

- **Design System:** Strict adherence to **Oxygen UI** (`@oxygen-ui/react`), **Material-UI (MUI)** `styled` API, and **Semantic UI React** components (`Segment`, `Header`, `Message`, `Form`, `Table`, `Button`) matching native WSO2 Console aesthetics.
- **Accessibility & Identifiers:** Component identifiers (`data-componentid`) maintained on wrapper elements (e.g., `data-componentid="application-pic"`).
- **Internationalization (i18n):** Namespace-based keys via `@wso2is/i18n` (or fallback bilingual Indonesian/English labels in custom prototypes).

---

## 9. Agent Guardrails & Technical Debt Notes

- **DO'S:**
  - Preserve `picStorageKey` structure (`wso2-console:application-pic-demo:v1:...`), `PICAssignment` schema, and validation parser (`readPICAssignment`) to prevent breaking user assignments stored in developer/staging browsers.
  - Retain `#tab=application-pic`, `data-tabid="application-pic"`, `data-componentid="application-pic"`, and Oxygen UI / Semantic UI component styling consistency even though the visible tab/header label is **"UAM UAR"**.
- **DON'TS:**
  - Do not modify core WSO2 authentication or routing modules outside of the designated extension points.
  - Do not hardcode user IDs without fallback handling for deleted/non-existent WSO2 users.
- **Backend Migration Roadmap (Future Readiness):**
  - Replace `window.localStorage` calls in `ApplicationPIC` (`readPICAssignment`, save handlers) with REST API calls to a custom WSO2IS backend endpoint (e.g., `/api/server/v1/applications/{id}/pic` or workflow configuration service).
  - Migrate UAM/UAR mock request arrays to backend persistence endpoints once available.
