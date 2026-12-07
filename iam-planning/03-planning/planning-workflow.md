# Master Planning & Implementation Workflow — IAM-Telin (UAM & UAR)

> **Deliverable 3 (Planning — Frontend-First Strategy)** — Roadmap eksekusi step-by-step proyek **IAM-Telin** berbasis WSO2 Identity Server v7.3.x.
> Mengacu pada [uam-uar-analysis.md](../01-analysis/uam-uar-analysis.md), [requirement.md](../02-requirements/requirement.md) *(Menu-Driven FRS)*, [api-specification-uam-uar.md](../02-requirements/api-specification-uam-uar.md), dan [shared_added_table.sql](../database/existing/shared_added_table.sql) *(Existing — Tidak Diubah)*.

---

## Fase 0 — Foundation & Navigasi Dasar (Completed)

- [x] **P0-01** | Penataan struktur direktori `iam-planning/` dan migrasi dokumen analisa, Menu-Driven FRS, API spec, knowledge base, serta DDL usulan tanpa mengubah `shared_added_table.sql`. | Target: `iam-planning/**` | FRS: —
- [x] **P0-02** | Perubahan label tab `"Penanggung Jawab"` menjadi `"UAM UAR"` dengan mempertahankan `#tab=application-pic`, `data-componentid="application-pic"`, dan `picStorageKey`. | Target: `features/admin.applications.v1/components/edit-application.tsx`, `application-pic.tsx` | FRS: `FRS-M1-01`
- [x] **P0-03** | Pengelompokan sidebar dropdown **`UAM & UAR`** (Executive Summary, UAM, UAR) dengan auto-expand & active highlight. | Target: `apps/console/src/layouts/dashboard-layout.tsx`, `apps/console/src/configs/routes.tsx` | FRS: `FRS-M2-01`

---

## Fase 1 — Frontend Clickable Prototype (Steps 1–5, Berbasis `localStorage` Adapter & Menu-Driven FRS)

Fokus: Menjadikan seluruh alur frontend **interaktif dan *clickable* end-to-end** di browser menggunakan `localStorage` adapter terstruktur sehingga siap disambungkan ke Backend API di Fase 2 tanpa merombak komponen UI.

### Step 1 — Re-analisa Planning & Referensi Arsitektur Custom Backend API WSO2IS
- [x] **S1-01** | Menyusun ulang `planning-workflow.md` dengan prioritas **Fase 1 = Frontend Clickable Prototype** dan **Fase 2 = Backend API & Database**. | Target: `iam-planning/03-planning/planning-workflow.md` | FRS: All
- [x] **S1-02** | Mendokumentasikan **Referensi Arsitektur Custom Backend API pada WSO2IS v7.3.x** (3 opsi resmi: Custom JAX-RS `.war`, WSO2 Micro Integrator [Rekomendasi Utama], dan Standalone Backend Service dengan OAuth2 Introspection / JWKS). | Target: `iam-planning/04-knowledge-base/ai-project-knowledge-iam-telin.md`, `iam-planning/02-requirements/api-specification-uam-uar.md` | FRS: Backend Ref

### Step 2 — Perbedaan Icon Sidebar Sesuai Konteks Menu (`FRS-M2-01`)
- [x] **S2-01** | Memasang ikon kontekstual berbeda pada grup induk `UAM & UAR` (`ShieldCheckIcon`) serta tiap sub-menu: **Executive Summary** (`getSidePanelIcons().insights`), **UAM** (`UserKeyIcon`), dan **UAR** (`DocumentCheckIcon`). | Target: `apps/console/src/configs/routes.tsx`, `apps/console/src/layouts/dashboard-layout.tsx` | FRS: `FRS-M2-01` | Dependencies: `P0-03`

### Step 3 — Clickable Application Detail Tab `UAM UAR` (`FRS-M1-01` s.d. `FRS-M1-04`)
- [x] **S3-01** | Perbarui `application-pic-model.ts` (tetap mempertahankan `picStorageKey` & `readPICAssignment` backward-compatible): simpan tipe periode `uamPeriodType` & `uarPeriodType` (`"QUARTERLY" | "MONTHLY"` saja, tanpa pilihan kuartal/bulan spesifik), helper SoD (`getExcludedUserIdsForDrafter`, `getExcludedUserIdsForStep`, `findPICSoDConflict`), serta helper konfigurasi & evaluasi periode kalender berjalan (`isUAMConfigured`, `isUARConfigured`, `getActivePeriodInfo`, `matchesActivePeriod`). | Target: `features/admin.applications.v1/components/settings/application-pic-model.ts` | FRS: `FRS-M1-01`, `FRS-M1-02`, `FRS-M1-03` | Dependencies: `S1-01`
- [x] **S3-02** | Tambahkan prop `excludeUserIds?: string[]` pada `ApplicationPICUserPicker` untuk menyembunyikan user yang melanggar Mutual Exclusion / SoD dari daftar dropdown. | Target: `features/admin.applications.v1/components/settings/application-pic-user-picker.tsx` | FRS: `FRS-M1-02` | Dependencies: `S3-01`
- [x] **S3-03** | Implementasikan validasi SoD dua arah (`Drafter UAM ∩ AO = ∅`, `Drafter UAR ∩ BPO = ∅`, anti-duplikat step) dan UI **Set Waktu** sederhana (hanya satu pemilih Tipe Periode: `Quarterly` / `Monthly`) secara terpisah pada blok UAM dan blok UAR di `application-pic.tsx` beserta pencatatan riwayat perubahan. | Target: `features/admin.applications.v1/components/settings/application-pic.tsx` | FRS: `FRS-M1-02`, `FRS-M1-03`, `FRS-M1-04` | Dependencies: `S3-01`, `S3-02`
- [x] **S3-04** | Revisi penyederhanaan **Set Waktu** (hapus selector kuartal `Q1–Q4` & bulan `Jan–Des`), perbarui evaluasi `<Alert severity="info">` berbasis kalender berjalan (`Q1..Q4` / `YYYY-MM`) di UAM, UAR, dan Executive Summary, serta sinkronkan seluruh dokumen `iam-planning/` dan DDL usulan (`uam_period_type` & `uar_period_type`). | Target: `application-pic-model.ts`, `application-pic.tsx`, `apps/console/src/pages/{uam,uar,executive-summary}/`, `iam-planning/**` | FRS: `FRS-M1-03`, `FRS-M3-02`, `FRS-M4-02` | Dependencies: `S5-02`

### Step 4 — Clickable Modul UAM (`FRS-M3-01` s.d. `FRS-M3-05`)
- [x] **S4-01** | Perbarui `uam/model.ts`: tambahkan `localStorage` adapter (`wso2-console:uam-state:v1`), model `AppUserMappingInterface` (Direct `User ↔ Application`), tipe request `USER_APP_STATUS_CHANGE`, serta fungsi transisi **Hierarchical Return (`AO N → AO (N-1) → ... → AO 1 → Drafter UAM`)**. | Target: `apps/console/src/pages/uam/model.ts` | FRS: `FRS-M3-03`, `FRS-M3-04`, `FRS-M3-05` | Dependencies: `S3-03`
- [x] **S4-02** | Perbarui `uam/index.tsx`: (a) filter hanya aplikasi terkonfigurasi UAM di Tab `UAM UAR`, (b) `<Alert severity="info">` bila belum ada request pada periode aktif Quarterly/Monthly, (c) Tabel Matriks X-Y interaktif (`Position × Role`), (d) Daftar User Aplikasi & pengajuan deaktivasi/aktivasi langsung tanpa mengubah Position/Role, dan (e) Approval & **Return berjenjang `AO 1..N`** hingga `Approved` + export CSV handover IT Telin. | Target: `apps/console/src/pages/uam/index.tsx` | FRS: `FRS-M3-01` s.d. `FRS-M3-05` | Dependencies: `S4-01`
- [x] **S4-03** | Revisi Sumbu X Matriks UAM murni dinamis dari WSO2IS Application Roles (`useGetApplication` + `useGetRolesList`, mendukung audience `APPLICATION` & `ORGANIZATION`, hapus `DEFAULT_UAM_ROLES`, tambah *loading/error/empty state*, dan update baseline matriks hanya setelah Final `Approved`). | Target: `apps/console/src/pages/uam/model.ts`, `apps/console/src/pages/uam/index.tsx`, `apps/console/src/pages/uar/model.ts` | FRS: `FRS-M3-03`, `FRS-M3-05` | Dependencies: `S4-02`
- [x] **S4-04** | Ubah sel Matriks X-Y `Position × Role` dari stepper angka (`- / +`) menjadi boolean RBAC (`Checkbox` Granted/Not Granted) dengan diff `Ditambahkan` (`GRANT`) / `Dicabut` (`REVOKE`) untuk review AO `1..N`, badge *read-only* `userCount` di kolom Position, migrasi otomatis `matrixCounts` lama, dan sinkronisasi seluruh dokumen `iam-planning/`. | Target: `apps/console/src/pages/uam/model.ts`, `apps/console/src/pages/uam/index.tsx`, `iam-planning/**` | FRS: `FRS-M3-03`, `FRS-M3-05` | Dependencies: `S4-03`

### Step 5 — Clickable Modul UAR & Live Executive Summary (`FRS-M4-01` s.d. `FRS-M5-03`)
- [x] **S5-01** | Perbarui `uar/model.ts` & `uar/index.tsx`: (a) filter hanya aplikasi terkonfigurasi UAR, (b) `<Alert severity="info">` berbasis jadwal aktif Quarterly/Monthly, (c) *Populate* baseline akses dari hasil UAM (termasuk `appAccessStatus = ACTIVE | INACTIVE`), (d) review 12 rekomendasi + justifikasi + NDE, dan (e) Approval & **Return berjenjang per item (`BPO N → BPO (N-1) → ... → BPO 1 → Drafter UAR`)** hingga `Approved` + export CSV handover IT Telin (`wso2-console:uar-state:v1`). | Target: `apps/console/src/pages/uar/model.ts`, `apps/console/src/pages/uar/index.tsx` | FRS: `FRS-M4-01` s.d. `FRS-M4-04` | Dependencies: `S4-02`
- [x] **S5-02** | Perbarui `executive-summary/model.ts` & `executive-summary/index.tsx`: sambungkan seluruh 8 KPI widget, filter periode aktif & overdue, kartu *My Application Account*, personalisasi widget persisten, dan tombol export CSV handover IT Telin ke data dinamis live dari `localStorage` PIC + UAM + UAR. | Target: `apps/console/src/pages/executive-summary/model.ts`, `apps/console/src/pages/executive-summary/index.tsx` | FRS: `FRS-M5-01` s.d. `FRS-M5-03` | Dependencies: `S5-01`

---

## Fase 2 — Implementasi Backend API & Database (Migrasi dari `localStorage` ke Production)

Fokus: Menjalankan DDL gabungan dengan `shared_added_table.sql`, membangun layanan API (Rekomendasi Utama: **WSO2 Micro Integrator** atau opsi lain pada referensi arsitektur), dan mengganti adapter `localStorage` ke panggilan REST API nyata.

- [ ] **P2-01** | Eksekusi migrasi PostgreSQL [01_uam_uar_schema.sql](../database/proposed/01_uam_uar_schema.sql) berdampingan dengan [shared_added_table.sql](../database/existing/shared_added_table.sql) (tanpa mengubah file existing). | Target: Governance PostgreSQL DB | Dependencies: `S5-02`
- [ ] **P2-02** | Implementasi autentikasi & otorisasi JWT Bearer token WSO2IS (verifikasi `sub` terhadap `application_pic_config` & `pic_approval_steps`). | Target: WSO2 MI / Custom Backend API | Dependencies: `P2-01`
- [ ] **P2-03** | Implementasi API Domain 1 (`GET/PUT .../pic` dengan validasi SoD `422` + jadwal UAM/UAR + optimistic locking, `GET .../pic/history`). | Target: WSO2 MI / Custom Backend API | Dependencies: `P2-02`
- [ ] **P2-04** | Implementasi API Domain 2 (`GET .../uam/matrix`, `GET .../users` dari `iam_user_application_access`, `GET/POST /uam/requests`, `POST .../actions` Return berjenjang `step - 1`, `GET .../export`). | Target: WSO2 MI / Custom Backend API | Dependencies: `P2-03`
- [ ] **P2-05** | Implementasi API Domain 3 (`GET/POST /uar/campaigns` dengan *Populate* baseline UAM + `hr_user` + `iam_user_application_access` + WSO2IS Roles, `GET/PATCH .../items`, `POST .../actions` Return berjenjang). | Target: WSO2 MI / Custom Backend API | Dependencies: `P2-04`
- [ ] **P2-06** | Implementasi API Domain 4 & 5 (`GET /dashboard/summary`, `GET /dashboard/applications`, `GET /audit-logs`). | Target: WSO2 MI / Custom Backend API | Dependencies: `P2-04`, `P2-05`
- [ ] **P2-07** | Ganti adapter `localStorage` pada Tab `UAM UAR`, UAM, UAR, dan Executive Summary ke REST API client baru serta hapus kontrol simulasi peran (`PICPermissionPreview` & dropdown simulasi aktor). | Target: `features/admin.applications.v1/`, `apps/console/src/pages/{uam,uar,executive-summary}/` | Dependencies: `P2-03`..`P2-06`

---

## Fase 3 — Testing, UAT & Production Deployment

- [ ] **P3-01** | Pengujian end-to-end SoD Mutual Exclusion, Return berjenjang (`AO N..1..Drafter`, `BPO N..1..Drafter`), evaluasi jadwal Quarterly/Monthly, filter aplikasi, dan isolasi Direct User Deactivation (`Position` & `Role` tetap utuh). | Target: Staging Environment | Dependencies: `P2-07`
- [ ] **P3-02** | UAT bersama Application Owner (AO), Business Process Owner (BPO), dan tim IT Telin Executor untuk validasi paket ekspor handover manual. | Target: UAT Sign-off | Dependencies: `P3-01`
- [ ] **P3-03** | Final quality gate (`pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`) dan cutover deployment produksi IAM-Telin. | Target: Production | Dependencies: `P3-02`
