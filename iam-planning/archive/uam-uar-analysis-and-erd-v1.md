# Analisis Arsitektur, Audit API WSO2IS & Desain ERD: UAM dan UAR (Proyek IAM-Telin)

> **Dokumen Teknis Arsitektur & Pemodelan Data** untuk proyek **IAM-Telin** berbasis kustomisasi **WSO2 Identity Server v7.3.x** (`wso2/identity-apps`: `apps/console` & `features/admin.applications.v1`).
> Seluruh inventaris file, hook, model data, dan endpoint API dalam dokumen ini disusun berdasarkan audit langsung terhadap codebase repository saat ini.

---

## 1. Konsep Dasar: Apa Itu UAM dan UAR?

### 1.1. Definisi & Tujuan UAM (User Access Management)
**User Access Management (UAM)** adalah proses tata kelola siklus hidup hak akses pengguna secara **proaktif dan berbasis event/permintaan (*request-driven*)** sepanjang masa kerja atau penugasan pengguna terhadap suatu aplikasi. Dalam konteks IAM-Telin, UAM mencakup dua dimensi utama:
1. **Access Matrix Governance (`Position × Role`):** Pemetaan standar antara **Jabatan/Posisi (`Position`)** dalam struktur organisasi dengan **Role Aplikasi (`Role`)** yang berhak dimiliki, sebagai acuan kontrol akses berbasis peran (*Role-Based Access Control / RBAC*).
2. **Access Lifecycle Operations:**
   - **Provisioning (Pemberian Akses Baru):** Menambahkan pengguna ke role aplikasi saat onboarding atau penugasan baru.
   - **Change / Modification (Perubahan Akses):** Menyesuaikan role aplikasi akibat mutasi, promosi, atau perubahan tanggung jawab.
   - **De-provisioning / Revocation (Pencabutan Akses):** Mencabut role/akses aplikasi saat pengguna keluar (*resign/retirement*), pindah unit, atau tidak lagi memerlukan akses.

**Tujuan utama UAM:** Memastikan setiap pemberian, perubahan, atau pencabutan hak akses melewati verifikasi berjenjang (Drafter → Approval Officer), terdokumentasi, konsisten terhadap matriks jabatan-role, dan dapat dieksekusi secara terkontrol.

---

### 1.2. Definisi & Tujuan UAR (User Access Review / Access Certification)
**User Access Review (UAR)** atau *Access Certification* adalah proses **audit dan sertifikasi ulang secara periodik (*time-driven*)** terhadap seluruh hak akses aktif yang saat ini melekat pada pengguna di suatu aplikasi.

**Tujuan utama UAR:**
- **Prinsip *Least Privilege*:** Memastikan pengguna hanya memegang hak akses minimum yang benar-benar dibutuhkan untuk tugasnya saat ini.
- **Deteksi *Privilege Creep* & Anomali Akun:** Mengidentifikasi akumulasi role dari jabatan lama (`previousPosition`), akun tidak aktif (*dormant account* > 90 hari tidak login), akun pensiun/mutasi, maupun akses yang menyimpang dari matriks UAM.
- ***Segregation of Duties* (SoD):** Mencegah kombinasi role yang berpotensi menimbulkan konflik kepentingan atau risiko kecurangan.
- **Kepatuhan Audit & Regulasi (Compliance):** Menyediakan bukti formal (*sign-off* Business Process Owner, justifikasi per item, referensi Nota Dinas Elektronik / `NDE`, dan *audit trail*) untuk audit internal maupun eksternal (misalnya ISO 27001, SOX, regulasi telekomunikasi/BUMN).

---

### 1.3. Perbedaan & Titik Temu UAM vs UAR

| Dimensi | UAM (User Access Management) | UAR (User Access Review / Certification) |
| :--- | :--- | :--- |
| **Fokus Utama** | Mengelola perubahan hak akses & matriks standar `Position × Role` secara terkendali. | Memverifikasi & mensertifikasi ulang hak akses aktif yang sudah ada di aplikasi. |
| **Pemicu (*Trigger*)** | *Event-driven / On-demand*: onboarding, mutasi, promosi, perubahan struktur role, permintaan akses baru. | *Time-driven / Periodic*: jadwal berkala (kuartalan `Q1–Q4`, semesteran, atau tahunan) per aplikasi. |
| **Aktor Utama** | **Drafter UAM** (inisiator/penyusun) dan **Approval Officer (`AO 1..N`)** (pemberi persetujuan berjenjang). | **Drafter UAR** (koordinator review) dan **Business Process Owner (`BPO 1..N`)** (pemilik proses bisnis yang mensertifikasi). |
| **Frekuensi** | Berjalan terus-menerus sesuai kebutuhan operasional bisnis. | Periodik terjadwal (misal per kuartal / semester) dengan tanggal jatuh tempo (`due date`). |
| **Unit Kerja Utama** | Pengajuan perubahan matriks / daftar *provisioning-modification-revocation*. | *Campaign / Batch* review yang berisi daftar akun & role aktif (`AccessItem`) beserta rekomendasi & justifikasi. |
| **Output Utama** | Persetujuan matriks/tiket akses yang dieksekusi ke target aplikasi (WSO2IS Roles/Groups atau sistem target). | Sertifikat kepatuhan akses, keputusan per item (`Retain`, `Revoke`, `Modify`, `Request exception`), dan tiket *remediation* pencabutan/ubah akses. |
| **Titik Temu (Sinergi)** | Menjadi **baseline** (*source of truth*) aturan `Position × Role` sekaligus mekanisme **eksekusi** saat UAR merekomendasikan pencabutan/modifikasi. | Memvalidasi apakah akses aktual di WSO2IS masih sesuai matriks UAM (`Delete because it does not match UAM`) dan memicu *remediation* jika terjadi deviasi. |

---

## 2. Proses Bisnis & Alur Kerja (End-to-End Workflow)

### 2.1. Proses Bisnis UAM

Alur kerja UAM pada proyek **IAM-Telin** menghubungkan konfigurasi penanggung jawab aplikasi (`#tab=application-pic` / Tab **"UAM UAR"**) dengan siklus hidup tiket di `/console/uam`:

1. **Penetapan Struktur PIC Aplikasi:** Admin menetapkan 1 **Drafter UAM** dan rantai sekuensial **Approval Officer (`AO 1 → AO 2 → ... → AO N`)** pada tab **UAM UAR** (`#tab=application-pic`).
2. **Inisiasi & Penyusunan Draft:** **Drafter UAM** memilih aplikasi, membentuk/memuat snapshot matriks `Position × Role` (atau daftar perubahan akses user-role), memberi nama request, lalu menyimpannya sebagai **`Draft`** atau langsung mengajukan (**`Pending`**).
3. **Persetujuan Berjenjang (`AO 1 → ... → AO N`):**
   - Request masuk ke **AO Step 1** dengan status **`Pending`**.
   - Setiap AO pada tahap `k` dapat melakukan:
     - **Approve:** Jika `k < N`, tiket berlanjut ke **AO Step `k+1`** (status tetap `Pending`). Jika `k = N` (AO terakhir), status menjadi **`Approved`**.
     - **Return (Wajib Catatan/Remarks):** Tiket dikembalikan ke **Drafter UAM** dengan status **`Returned`** beserta alasan perbaikan.
4. **Revisi & Pengajuan Ulang (*Resubmit*):** Jika berstatus **`Returned`**, Drafter UAM meninjau catatan AO, memperbaiki pengajuan, lalu mengajukan ulang (`Submit ulang ke AO`) kembali ke status **`Pending`** (memulai rantai AO sesuai kebijakan: dari AO 1 atau dari AO yang mengembalikan).
5. **Eksekusi Akses (*Provisioning / Revocation*):** Setelah **`Approved`** oleh seluruh rantai AO, sistem mengeksekusi perubahan role/group pada WSO2IS (`PATCH /scim2/v3/Roles/{roleId}/Users` atau konektor aplikasi target), memvalidasi hasil eksekusi, lalu menandai request sebagai **`Executed`** (atau `Execution_Failed` jika sebagian gagal untuk *retry*).

#### Diagram Alur Proses UAM (Mermaid Flowchart)

```mermaid
flowchart TD
    Start(["Mulai: Kebutuhan Matriks / Perubahan Akses"]) --> Config["Cek PIC Aplikasi di Tab UAM UAR (Drafter UAM & AO 1..N)"]
    Config --> Draft["Drafter UAM Menyusun Draft Request & Matriks Position x Role"]
    Draft --> SaveOrSubmit{"Simpan atau Submit?"}
    SaveOrSubmit -- "Simpan Draft" --> StateDraft["Status: Draft"]
    StateDraft --> Draft
    SaveOrSubmit -- "Submit ke AO" --> LoopAO["Status: Pending (Kirim ke AO Step k, mulai k=1)"]
    LoopAO --> ReviewAO{"Keputusan AO Step k"}
    ReviewAO -- "Return (Wajib Remarks)" --> Returned["Status: Returned (Kembali ke Drafter UAM)"]
    Returned --> Revise["Drafter UAM Revisi & Submit Ulang"]
    Revise --> LoopAO
    ReviewAO -- "Approve" --> CheckLast{"Apakah k == N (AO Terakhir)?"}
    CheckLast -- "Tidak (k < N)" --> NextAO["Lanjut ke AO Step k+1"]
    NextAO --> LoopAO
    CheckLast -- "Ya (k == N)" --> Approved["Status: Approved"]
    Approved --> Execute["Eksekusi ke WSO2IS SCIM2 Roles/Groups atau Target App"]
    Execute --> ExecOK{"Eksekusi Berhasil?"}
    ExecOK -- "Ya" --> Executed["Status: Executed & Catat Audit Trail"]
    ExecOK -- "Gagal / Parsial" --> Retry["Status: Execution_Failed (Retry / Manual Handling)"]
    Executed --> End(["Selesai"])
```

#### Diagram Alur Proses UAM (ASCII)

```text
[Drafter UAM] --(Create/Edit)--> [Draft] --(Submit)--> [Pending: AO 1]
                                     ^                        |
                                     |                 +------+------+
                                     | (Resubmit)      |             |
                                     |            (Return +       (Approve)
                                     |             Remarks)          |
                                 [Returned] <----------+             v
                                                              [Pending: AO 2..N]
                                                                     |
                                                               (Final Approve)
                                                                     v
                                                                [Approved]
                                                                     |
                                                         (SCIM2 / Target Provisioning)
                                                                     v
                                                                [Executed]
```

#### State Machine Tiket UAM (Mermaid `stateDiagram-v2`)

```mermaid
stateDiagram-v2
    [*] --> Draft : Drafter membuat request
    Draft --> Pending : Submit ke AO (Step 1)
    Pending --> Pending : AO Step k Approve (k < N)
    Pending --> Returned : AO Step k Return (wajib remarks)
    Returned --> Pending : Drafter revisi & Submit ulang
    Pending --> Approved : AO Step N (terakhir) Approve
    Approved --> Executed : Provisioning / Revocation sukses
    Approved --> Execution_Failed : Eksekusi SCIM2 / target gagal
    Execution_Failed --> Executed : Retry eksekusi sukses
    Executed --> [*]
```

---

### 2.2. Proses Bisnis UAR

Alur kerja UAR pada proyek **IAM-Telin** (`/console/uar`) dirancang sebagai siklus sertifikasi berkala per aplikasi dan per periode (`year` + `period`, misal `2026` / `Q4`):

1. **Inisiasi Campaign Review:** **Drafter UAR** membuka aplikasi yang menjadi tanggung jawabnya dan membuat *batch/campaign* UAR baru dengan mengisi *Batch Name*, Tahun, Periode (`Q1–Q4` / Semester), *Due Date*, dan nomor dokumen/referensi (`NDE`).
2. **Penarikan Data Hak Akses Eksisting (*Populate*):** Sistem menarik snapshot seluruh pengguna beserta role aktif, unit kerja, jabatan (`position` & `previousPosition`), tanggal pembuatan akun (`createdDate`), dan `lastLogin` dari WSO2IS + data HR/aplikasi target. Seluruh item awal berstatus **`Draft`**.
3. **Evaluasi & Pemberian Rekomendasi oleh Drafter UAR:**
   - Drafter meninjau setiap item akses (didukung pencarian, filter status, dan seleksi massal/*bulk action*).
   - Drafter memilih **Recommendation** (di codebase saat ini mendukung 12 kategori detail: `Retain`, `Revoke`, `Modify`, `User active`, `OK according to assignment`, `Delete due to retirement`, `Delete for not logging in > 90 days`, `Delete because it does not match UAM`, `Role modification`, `Delete role`, `Delete due to mutation and/or promotion`, `Request exception`) serta **wajib mengisi Justification** (dan `comment`/`exception` bila relevan).
   - Drafter memilih item (sebagian atau seluruhnya) lalu menjalankan **Submit ke BPO**, mengubah status item terpilih menjadi **`Pending`**.
4. **Persetujuan Berjenjang oleh BPO (`BPO 1 → BPO 2 → ... → BPO N`):**
   - BPO meninjau item berstatus `Pending` (bisa secara individual maupun *bulk*).
   - **Approve:** Item melaju ke BPO berikutnya hingga pada BPO terakhir berstatus **`Approved`**.
   - **Return (Wajib Remarks):** Item bermasalah dikembalikan ke Drafter UAR dengan status **`Returned`** tanpa memblokir item lain yang sudah sah (*item-level partial workflow*). Status level campaign dihitung secara agregat (`requestStatus`: `Approved` jika semua item `Approved`, `Returned` jika ada yang `Returned`, `Pending` jika ada yang `Pending`, selain itu `Draft`).
5. **Tindak Lanjut (*Remediation*) & Audit Trail:**
   - Item `Approved` dengan rekomendasi `Retain` / `User active` / `OK according to assignment` dicatat tersertifikasi.
   - Item `Approved` dengan rekomendasi pencabutan/perubahan (`Revoke`, `Modify`, `Delete*`, `Role modification`, `Delete role`) memicu **remediation** — baik otomatis via WSO2IS SCIM2 API (`PATCH /scim2/v3/Roles/{id}/Users` + terminasi sesi aktif via `DELETE /api/users/v1/{id}/sessions`) maupun pembuatan tiket UAM / integrasi sistem target.
   - Seluruh aksi (`Submit ke BPO`, `Approve`, `Return`, `Remediate`), aktor, daftar `itemIds`, timestamp, dan catatan tersimpan permanen di **Audit Trail** dan dapat diekspor ke CSV/Excel.

#### Diagram Alur Proses UAR (Mermaid Flowchart)

```mermaid
flowchart TD
    Start(["Mulai: Jadwal Review Periodik / Kuartalan"]) --> Create["Drafter UAR Membuat Campaign (App, Tahun, Periode, Due Date, NDE)"]
    Create --> Populate["Populate Snapshot Akses Aktif (WSO2IS Users, Roles, Last Login, HR Position)"]
    Populate --> ReviewDrafter["Drafter UAR Evaluasi Item: Pilih Recommendation + Isi Justification"]
    ReviewDrafter --> SubmitBPO["Bulk / Partial Submit ke BPO (Item Status: Pending)"]
    SubmitBPO --> BPOStep["BPO Step m Review Item Pending (mulai m=1)"]
    BPOStep --> DecisionBPO{"Keputusan BPO Step m per Item"}
    DecisionBPO -- "Return (Wajib Remarks)" --> ItemReturned["Item Status: Returned (Kembali ke Drafter UAR)"]
    ItemReturned --> ReviewDrafter
    DecisionBPO -- "Approve" --> CheckLastBPO{"Apakah m == N (BPO Terakhir)?"}
    CheckLastBPO -- "Tidak (m < N)" --> NextBPO["Lanjut ke BPO Step m+1"]
    NextBPO --> BPOStep
    CheckLastBPO -- "Ya (m == N)" --> ItemApproved["Item Status: Approved"]
    ItemApproved --> CheckRec{"Perlu Perubahan Akses (Revoke / Modify / Delete*)?"}
    CheckRec -- "Tidak (Retain / Active / Exception)" --> Certified["Catat Sertifikasi & Audit Trail"]
    CheckRec -- "Ya" --> Remediate["Remediation: Cabut / Ubah Role di WSO2IS + Terminate Session"]
    Remediate --> Certified
    Certified --> AllDone{"Semua Item Campaign Selesai?"}
    AllDone -- "Belum" --> BPOStep
    AllDone -- "Ya" --> CloseCampaign["Campaign Closed & Export Bukti Audit"]
    CloseCampaign --> End(["Selesai"])
```

#### Diagram Alur Proses UAR (ASCII)

```text
[Jadwal Periodik] --> [Drafter UAR: Buat Campaign & Populate Snapshot Akses]
                                           |
                                           v
                       [Item: Draft] --(Isi Recommendation + Justification)--> [Submit ke BPO]
                             ^                                                        |
                             | (Revisi item Returned)                                 v
                       [Item: Returned] <---(BPO Return + Remarks)--- [Item: Pending (BPO 1..N)]
                                                                                      |
                                                                           (Final BPO Approve)
                                                                                      v
                                                                              [Item: Approved]
                                                                                      |
                                                          +---------------------------+---------------------------+
                                                          | (Retain / Exception)                                  | (Revoke / Modify / Delete*)
                                                          v                                                       v
                                                 [Certified & Logged]                            [Remediation: SCIM2 Patch + Kill Session]
                                                          |                                                       |
                                                          +---------------------------+---------------------------+
                                                                                      v
                                                                       [Campaign Closed & Audit Report]
```

---

## 3. Relasi Antar Entitas & Domain Tata Kelola Akses

Dalam arsitektur IAM enterprise (khususnya **IAM-Telin**), seluruh objek tata kelola terbagi ke dalam **4 domain utama** yang saling terhubung melalui kunci referensi (*identifier*):

1. **Domain Identity & Organization (Sumber: WSO2IS SCIM2 + HRIS/Directory):**
   - `User` (`wso2_user_id`, `userName`, `email`, `lastLogin`) terhubung dengan `Position (Jabatan)` (`position_id`, `position_name`) dan `Department / Unit`.
   - Satu `User` dapat berpindah jabatan dari waktu ke waktu (`previousPosition` vs `currentPosition`), yang menjadi sinyal utama pada UAR (`Delete due to mutation and/or promotion`).
2. **Domain Application & Authorization (Sumber: WSO2IS Applications & SCIM2 Roles/Groups):**
   - `Application` (`wso2_app_id`, `name`, `clientId`) memiliki sekumpulan `Role` (`wso2_role_id`, `audience.type = APPLICATION`, `audience.value = wso2_app_id`) serta `Authorized APIs / Permissions`.
   - `User` memperoleh hak akses melalui relasi *many-to-many* ke `Role` (secara langsung atau melalui `Group`).
3. **Domain Governance & PIC Chain (Sumber: Custom Governance DB — saat ini `localStorage`):**
   - Setiap `Application` memiliki tepat satu konfigurasi aktif `PIC Configuration` yang mendefinisikan **1 Drafter UAM**, **1..N AO Steps berurutan**, **1 Drafter UAR**, dan **1..N BPO Steps berurutan**.
   - Setiap penanggung jawab (`drafter_uam_user_id`, `drafter_uar_user_id`, `step.wso2_user_id`) merujuk ke `User` yang valid di WSO2IS SCIM2.
   - Setiap perubahan susunan PIC dicatat sebagai jejak historis (`PIC_CONFIG_AUDIT_LOGS`).
4. **Domain Transactional & Audit (Sumber: Custom Governance DB — saat ini React state/mock):**
   - **Jalur UAM:** `Application` + `Position × Role Matrix` → melahirkan `UAM Request` → berisi `UAM Request Items` (snapshot matriks/perubahan user-role) → setiap transisi persetujuan oleh Drafter & `AO 1..N` dicatat pada `UAM Approval Logs`.
   - **Jalur UAR:** `Application` + periode review → melahirkan `UAR Campaign` → berisi banyak `UAR Review Items` (snapshot akses aktual per `User × Role`) → setiap aksi *bulk/partial* oleh Drafter & `BPO 1..N` dicatat pada `UAR Approval Logs` dan dieksekusi ke `Remediation` bila diperlukan.
   - **Agregasi Executive Summary:** Membaca status lintas `UAM Request` dan `UAR Campaign` (berdasarkan `status`, `due_date`, `return_events`, dan peran pengguna yang login) tanpa menduplikasi data transaksi.

---

## 4. Analisa Resource Project & Kelayakan Reuse API

### 4.1. Audit Resource yang Sudah Dimiliki Project Ini

Hasil inspeksi langsung terhadap codebase `wso2/identity-apps` proyek **IAM-Telin**:

| Layer / Modul | Path File Aktual di Repository | Fungsi & Status Implementasi Saat Ini | Sumber Data & Persistensi Saat Ini |
| :--- | :--- | :--- | :--- |
| **Routing Console** | `apps/console/src/configs/routes.tsx` | Registrasi lazy route `/executive-summary` (`id: "executive-summary-mockup"`), `/uar` (`id: "uar-mockup"`), dan `/uam` (`id: "uam-mockup"`). | Statis (konfigurasi route Console). |
| **Tab Application Detail** | `features/admin.applications.v1/components/edit-application.tsx` | Menyisipkan tab `application-pic` (`data-tabid: "application-pic"`, `componentId: "application-pic"`, `menuItem: "UAM UAR"`) pada `getFinalRenderingTabPanes()`. | Mengirim `storageKey` hasil `picStorageKey(...)` dan `application.id` dari WSO2IS. |
| **Application PIC / Tab UAM UAR** | `features/admin.applications.v1/components/settings/application-pic.tsx` | UI editor Drafter UAM/UAR, builder urutan sekuensial AO/BPO (`+`, `×`, geser kiri/kanan), tabel riwayat perubahan (WIB), dan `PICPermissionPreview`. | **Hybrid:** User picker live dari WSO2IS SCIM2; konfigurasi & history disimpan di **`window.localStorage`**. |
| **Model & Helper PIC** | `features/admin.applications.v1/components/settings/application-pic-model.ts` | Interface `PICUser`, `ApprovalStep`, `PICChange`, `PICAssignment`; helper `insertApprovalStep`, `removeApprovalStep`, `moveApprovalStep`, `assignmentFingerprint`, `isSelectableUser`, `picStorageKey`, `readPICAssignment`. | Schema JSON `localStorage` dengan key `wso2-console:application-pic-demo:v1:{tenant}:{context}:{applicationId}`. |
| **SCIM User Picker** | `features/admin.applications.v1/components/settings/application-pic-user-picker.tsx` | Komponen Oxygen UI `Autocomplete` pencarian user WSO2 secara debounced (`RoleConstants.DEBOUNCE_TIMEOUT`) dengan sanitasi filter SCIM (`userName co "..."`). Me-reuse `AutoCompleteRenderOption` & `RoleManagementUtils`. | **Live API WSO2IS:** `useUsersList` (`@wso2is/admin.users.v1/api` → `GET /scim2/Users`). |
| **Halaman UAM** | `apps/console/src/pages/uam/index.tsx`, `apps/console/src/pages/uam/model.ts`, `apps/console/src/pages/uam/styles.tsx` | Visualisasi matriks `Position × Role` (`buildMatrix`), simulasi peran `Drafter`/`AO`, transisi status (`recordApprovalEvent`), riwayat approval, dan ekspor CSV aman (`matrixCsv` dengan mitigasi CSV injection). | **Hybrid:** Daftar aplikasi live dari `useApplicationList` digabung dengan 2 aplikasi mock (`finance`, `service-desk`); roles/assignments/requests masih in-memory React state (`initialRequests`). |
| **Halaman UAR** | `apps/console/src/pages/uar/index.tsx`, `apps/console/src/pages/uar/model.ts`, `apps/console/src/pages/uar/styles.tsx` | Manajemen campaign UAR per aplikasi, form batch (nama, tahun, periode), tombol *Populate*, tabel review item (pagination 5/hal, search, status filter, 12 opsi rekomendasi, justifikasi, bulk checkbox), modal konfirmasi Submit/Approve/Return, roll-up status (`requestStatus`), riwayat, dan ekspor CSV. | **Hybrid:** Daftar aplikasi live dari `useApplicationList` digabung dengan 2 aplikasi mock (`juliet`, `cls`); items & requests masih in-memory React state (`initialRequests`, `populateItems`). |
| **Executive Summary** | `apps/console/src/pages/executive-summary/index.tsx`, `apps/console/src/pages/executive-summary/model.ts`, `apps/console/src/pages/executive-summary/styles.tsx` | 8 widget KPI (*My Widget Stats*), dialog personalisasi widget, kartu *My Application Account*, dialog detail request, utilitas `summarize`, `isOverdue`, `activePIC`, `filterRequests`, dan `csvForRequests`. | **Mock Statis:** Sepenuhnya dari array `REQUESTS` dan `SNAPSHOT_DATE = "2026-11-04"` di `model.ts`. |

---

### 4.2. Evaluasi Kemampuan Pembuatan UAM & UAR dengan Reuse API yang Ada

> **Kesimpulan Teknis (Tegas):**
> **YA — UAM dan UAR dapat dibangun secara efektif dengan me-reuse resource frontend dan API WSO2IS v7.3.x yang sudah ada di codebase ini, TETAPI TIDAK BISA 100% hanya mengandalkan API bawaan WSO2IS.**
>
> Arsitektur yang tepat dan realistis adalah **Arsitektur Hibrida (*Hybrid Architecture*)**:
> - **~60–70% kapabilitas *Core Identity, Catalog & Access Execution*** (daftar aplikasi, pencarian/profil user, daftar role per aplikasi, pemberian/pencabutan user-role/group, dan pemutusan sesi aktif) **sudah tersedia secara native dan siap langsung di-reuse** melalui hooks & API client WSO2IS di `features/*`.
> - **~30–40% kapabilitas *Governance State & Orchestration*** (penyimpanan konfigurasi PIC per aplikasi, manajemen draft/return multi-step AO/BPO, matriks HR `Position × Role`, campaign UAR kuartalan + NDE + 12 kategori rekomendasi, dan audit trail persetujuan terstruktur) **tidak didukung secara native oleh WSO2IS** sehingga wajib dibangun pada *custom backend persistence & orchestration layer*.

#### Matriks Reuse API WSO2IS yang Tersedia di Codebase

| Domain | Endpoint Aktual WSO2IS v7.3.x | Hook / Client Aktual di Codebase | HTTP Method | Fungsi Bisnis di UAM / UAR | Keterbatasan / Catatan Teknis |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **User Directory & Search** | `/scim2/Users`<br>`/scim2/Users/{id}`<br>`/scim2/Bulk`<br>`/scim2/Me`<br>`/scim2/Schemas` | `useUsersList`, `getUsersList`, `useUserDetails`, `getUserDetails`, `updateUserInfo`, `addBulkUsers`<br>(`features/admin.users.v1/api/users.ts`) | `GET`, `POST`, `PATCH`, `DELETE` | Pencarian user valid di Tab UAM UAR (`ApplicationPICUserPicker`), penarikan daftar user aktif saat *Populate* UAR, profil login saat ini (`/scim2/Me`), dan update atribut/disable akun. | Atribut HR spesifik seperti `position_id`, `previousPosition`, atau `unit` hanya tersedia jika telah dimapping ke SCIM Enterprise User / custom claim WSO2IS; `lastLogin` memerlukan fitur/claim `lastLogonTime` aktif di WSO2IS. |
| **User Sessions (Remediation)** | `/api/users/v1/{userId}/sessions` | `getUserSessions`, `terminateUserSession`, `terminateAllUserSessions`<br>(`features/admin.users.v1/api/users.ts`) | `GET`, `DELETE` | Memutus sesi aktif pengguna segera setelah rekomendasi `Revoke` / `Delete*` pada UAR atau pencabutan UAM disetujui (*immediate access revocation*). | Hanya mengakhiri sesi di WSO2IS (dan aplikasi yang mendukung backchannel/frontchannel logout); tidak menggantikan de-provisioning di aplikasi non-SSO. |
| **Application Catalog** | `/api/server/v1/applications`<br>`/api/server/v1/applications/{id}` | `useApplicationList`, `getApplicationList`, `useGetApplication`, `getApplicationDetails`<br>(`features/admin.applications.v1/api/application.ts`, `use-get-application.ts`) | `GET`, `POST`, `PATCH`, `DELETE` | Sumber *Single Source of Truth* daftar aplikasi pada UAM, UAR, Executive Summary, dan konteks Tab UAM UAR (`#tab=application-pic`). | Tidak menyediakan field/endpoint khusus untuk menyimpan struktur PIC (`Drafter`, `AO 1..N`, `BPO 1..N`) atau riwayat perubahan PIC. |
| **Application-Scoped Roles & Assignments** | `/scim2/v2/Roles?filter=audience.value eq {appId}`<br>`/scim2/v3/Roles/{roleId}`<br>`/scim2/v3/Roles/{roleId}/Users`<br>`/scim2/v3/Roles/{roleId}/Groups` | `useGetApplicationRolesByAudience` (`use-get-application-roles-by-audience.ts`), `useGetRolesList`, `useGetRoleById`, `getRoleByIdV3`, `updateUsersForRole`, `assignGroupstoRoles`, `updateRoleDetailsUsingV3Api`<br>(`features/admin.roles.v2/api/roles.ts`) | `GET`, `POST`, `PATCH`, `DELETE` | Menarik daftar role spesifik per aplikasi untuk kolom matriks UAM & *Populate* UAR; **mengeksekusi pemberian/pencabutan role ke user secara langsung** (`PATCH /scim2/v3/Roles/{roleId}/Users`) setelah UAM Approved atau UAR Revoke/Modify Approved. | Hanya mengelola role yang dikelola di WSO2IS (Role Audience: `APPLICATION` / `ORGANIZATION`). Untuk aplikasi legacy yang menyimpan otorisasi di DB internalnya sendiri, tetap dibutuhkan konektor/provisioning eksternal. |
| **Permissions & Authorized APIs** | `/api/server/v1/permission-management/permissions`<br>`/api/server/v1/applications/{id}/authorized-apis` | `getPermissionList`, `useGetAuthorizedAPIList`<br>(`features/admin.roles.v2/api/roles.ts`, `features/admin.applications.v1/api/api-authorization.ts`) | `GET` | Memperkaya konteks review UAR/UAM dengan detail scope/permission yang melekat pada setiap role aplikasi. | Bersifat teknis (API scope); tidak menyimpan aturan SoD lintas-aplikasi. |
| **Groups Management** | `/scim2/Groups`<br>`/scim2/Groups/{id}` | `useGroupList`, `getGroupList`, `getGroupById`, `updateGroupDetails`, `searchGroupList`<br>(`features/admin.groups.v1/api/groups.ts`) | `GET`, `POST`, `PATCH`, `DELETE` | Alternatif/pelengkap pemetaan akses berbasis grup (misal grup unit/departemen atau grup yang dipetakan ke role aplikasi). | Tidak memodelkan konsep `Position (Jabatan)` dengan histori mutasi secara native kecuali disinkronkan dari HRIS. |
| **Native Workflow Engine & Human Tasks WSO2IS** | `/api/server/v1/workflows`<br>`/api/server/v1/workflow-associations`<br>`/api/server/v1/workflow-instances`<br>`/api/users/v2/me/approval-tasks`<br>`/api/users/v2/me/approval-tasks/{id}/state` | `useGetApprovalWorkflows`, `addApprovalWorkflow`, `useGetWorkflowAssociations`, `useGetWorkflowInstances`, `abortWorkflowInstance`, `fetchPendingApprovals`, `fetchPendingApprovalDetails`, `updatePendingApprovalStatus`<br>(`features/admin.approval-workflows.v1`, `features/admin.workflow-requests.v1`, `features/common.workflow-approvals.v1`) | `GET`, `POST`, `PUT`, `DELETE` | Secara teoretis mendukung multi-step approval (`WorkflowTemplate.steps`) untuk operasi identitas bawaan tertentu. | **TIDAK COCOK sebagai engine utama UAM/UAR** (lihat analisis mendalam di bawah). |
| **Logs / Diagnostic** | `/api/asgardeo/v2/logs/remote-log-publish` | `useLogs`, `useRemoteLogPublishingConfiguration`<br>(`features/admin.logs.v1/api/`) | `GET`, `PUT` | Observabilitas & streaming log sistem WSO2IS. | Bukan *business-level governance audit trail* untuk bukti sertifikasi UAR atau histori persetujuan tiket UAM. |

#### Analisis Khusus: Mengapa Native Workflow Engine WSO2IS Tidak Cukup untuk UAM & UAR?
Berdasarkan inspeksi langsung terhadap `features/admin.approval-workflows.v1/constants/approval-workflow-constants.ts` dan `features/common.workflow-approvals.v1/api/approvals.ts`, terdapat **5 keterbatasan struktural** pada workflow bawaan WSO2IS v7.3.x:

1. **Tidak Ada Aksi `RETURN` (Send Back to Drafter):** Pada `updatePendingApprovalStatus` (`features/common.workflow-approvals.v1/api/approvals.ts#L144`), aksi yang diizinkan hanya `CLAIM | RELEASE | APPROVE | REJECT`. Jika approver menolak (`REJECT`), *workflow instance* langsung berhenti permanen — tidak bisa mengembalikan draft ke Drafter dengan catatan (`remarks`) untuk direvisi dan diajukan ulang sebagaimana wajib pada proses UAM & UAR IAM-Telin.
2. **Terikat pada Operasi Identitas Tunggal, Bukan Dokumen/Batch Bisnis:** Berdasarkan `OPERATION_FIELD_MAPPING` (`approval-workflow-constants.ts#L97-L135`), *workflow association* hanya memicu approval pada operasi atomik tertentu (`ADD_USER`, `DELETE_USER`, `SELF_REGISTER_USER`, `ADD_ROLE`, `UPDATE_GROUPS_OF_USERS`, `UPDATE_ROLES_OF_USERS`). Engine ini tidak mengenal konsep **UAM Matrix Draft**, **Bulk UAR Campaign**, maupun **Item-level Partial Approval** (di mana sebagian item di-`Approve` dan sebagian di-`Return` dalam satu batch yang sama).
3. **Rule Engagement Terbatas:** Pada operasi `UPDATE_ROLES_OF_USERS`, field aturan yang aktif di backend hanyalah `role.id`, `role.audience`, `role.hasAssignedUsers`, dan `role.hasUnassignedUsers` (bahkan `user.domain`, `user.groups`, `user.roles`, dan `initiator.claims` masih berstatus komentar belum didukung backend). Tidak ada routing dinamis yang membaca tabel PIC per aplikasi (`AO 1..N` / `BPO 1..N`).
4. **Tidak Mendukung Siklus Sertifikasi Periodik (UAR):** UAR bukanlah mutasi identitas instan — UAR membutuhkan penjadwalan campaign (`period`, `year`, `due_date`, `nde`), snapshot akses, 12 pilihan rekomendasi + justifikasi, dan tracking *overdue* lintas aplikasi.
5. **Tidak Ada *Payload* Remarks Terstruktur per Tahap:** API `PUT /api/users/v2/me/approval-tasks/{id}/state` hanya menerima `{ action: status }` tanpa field catatan/justifikasi bisnis yang wajib untuk audit kepatuhan.

---

### 4.3. Batasan API Bawaan & Komponen Baru yang Dibutuhkan

Berikut ringkasan celah (*gap*) yang **tidak tersedia** di API standar WSO2IS dan membutuhkan *custom persistence* (pengganti `localStorage` & mock) serta *backend service* khusus:

| Kebutuhan Bisnis IAM-Telin | Status di WSO2IS Native | Komponen Baru yang Dibutuhkan |
| :--- | :--- | :--- |
| **Konfigurasi PIC per Aplikasi (`Drafter UAM`, `AO 1..N`, `Drafter UAR`, `BPO 1..N`) & History** | Tidak ada (saat ini di `localStorage`). | Tabel `APPLICATION_PIC_CONFIG`, `PIC_APPROVAL_STEPS`, `PIC_CONFIG_AUDIT_LOGS` + REST API `/api/governance/v1/applications/{appId}/pic`. |
| **Master Matriks `Position × Role` & Data Jabatan HR** | Tidak ada konsep `Position` / `previousPosition` secara native. | Tabel `POSITION_ROLE_MATRIX` + sinkronisasi/integrasi HRIS (atau custom SCIM user attributes `positionId`, `previousPositionId`, `unit`). |
| **Siklus Tiket UAM (`Draft`, `Pending Step k`, `Returned`, `Approved`, `Executed`)** | Native workflow tidak punya `Draft`, `Return`, dan bulk matrix. | Tabel `UAM_REQUEST`, `UAM_REQUEST_ITEMS`, `UAM_APPROVAL_LOGS` + UAM Workflow Service yang memanggil SCIM2 Roles V3 saat `Approved`. |
| **Campaign & Item-Level Review UAR (12 Rekomendasi, Justifikasi, NDE, Partial Return)** | Tidak ada fitur Access Certification native di WSO2IS. | Tabel `UAR_CAMPAIGN`, `UAR_REVIEW_ITEM`, `UAR_APPROVAL_LOGS` + Snapshot Generator (memanggil `useUsersList` + `useGetApplicationRolesByAudience` server-side) & Remediation Engine. |
| **Executive Summary KPI, Overdue Tracking & Personalisasi Widget** | Tidak ada agregator lintas-proses UAM/UAR. | Query/API agregasi `/api/governance/v1/dashboard/summary` yang menghitung metrik real-time per user login (`Drafter`/`AO`/`BPO`) + tabel preferensi widget (opsional). |
| **Otorisasi Role Governance (Siapa boleh akses/edit Tab UAM UAR, Approve AO/BPO)** | Saat ini masih simulasi dropdown di UI (`PICPermissionPreview`, simulasi peran di UAM/UAR). | Enforcement server-side berbasis token JWT/Bearer sesi WSO2IS (memverifikasi `sub`/`userId` terhadap `APPLICATION_PIC_CONFIG`, `PIC_APPROVAL_STEPS`, dan role admin WSO2IS). |

---

## 5. Desain Relasi Data & Entity Relationship Diagram (ERD)

### 5.1. Diagram ERD Lengkap

#### A. Mermaid `erDiagram`

```mermaid
erDiagram
    WSO2_APPLICATION_REF {
        varchar wso2_app_id PK "ID aplikasi dari WSO2IS /api/server/v1/applications"
        varchar app_name "Diambil live dari WSO2IS API"
    }

    WSO2_USER_REF {
        varchar wso2_user_id PK "ID user dari WSO2IS /scim2/Users"
        varchar user_name "Diambil live dari WSO2IS API"
    }

    WSO2_ROLE_REF {
        varchar wso2_role_id PK "ID role dari WSO2IS /scim2/v2/Roles"
        varchar wso2_app_id FK "Audience application ID"
        varchar role_name "Diambil live dari WSO2IS API"
    }

    APPLICATION_PIC_CONFIG {
        uuid id PK
        varchar tenant_domain "NOT NULL, misal carbon.super"
        varchar wso2_app_id FK "UNIQUE per tenant_domain"
        varchar drafter_uam_user_id FK "Ref WSO2IS User ID"
        varchar drafter_uar_user_id FK "Ref WSO2IS User ID"
        int version "Optimistic locking"
        varchar updated_by
        timestamp updated_at
        timestamp created_at
    }

    PIC_APPROVAL_STEPS {
        uuid id PK
        uuid pic_config_id FK
        varchar workflow_type "AO atau BPO"
        int step_order "Urutan 1..N, UNIQUE per config+type"
        varchar approver_user_id FK "Ref WSO2IS User ID"
        timestamp created_at
    }

    PIC_CONFIG_AUDIT_LOGS {
        uuid id PK
        uuid pic_config_id FK
        varchar changed_by_user_id FK
        jsonb old_snapshot "oldDrafterUAM/UAR, oldAOSteps, oldBPOSteps"
        jsonb new_snapshot "newDrafterUAM/UAR, newAOSteps, newBPOSteps"
        timestamp changed_at
    }

    POSITION_ROLE_MATRIX {
        uuid id PK
        varchar tenant_domain
        varchar wso2_app_id FK
        varchar position_id "ID Jabatan dari HRIS"
        varchar position_name
        varchar unit_name
        varchar wso2_role_id FK
        varchar role_name_snapshot
        boolean is_active
        varchar updated_by
        timestamp updated_at
    }

    UAM_REQUEST {
        uuid id PK
        varchar request_code UK "Misal UAM-2026-0001"
        varchar tenant_domain
        varchar wso2_app_id FK
        uuid pic_config_id FK
        varchar name
        varchar request_type "MATRIX_REVIEW atau ACCESS_CHANGE"
        varchar status "Draft, Pending, Returned, Approved, Executed, Execution_Failed"
        int current_step_order "Step AO aktif saat Pending"
        int total_steps
        varchar drafter_user_id FK
        date due_date
        int return_count
        timestamp submitted_at
        timestamp approved_at
        timestamp executed_at
        timestamp created_at
        timestamp updated_at
    }

    UAM_REQUEST_ITEMS {
        uuid id PK
        uuid uam_request_id FK
        varchar item_type "MATRIX_CELL atau USER_ROLE_CHANGE"
        varchar position_id
        varchar position_name
        varchar target_user_id FK "Nullable untuk agregat matriks"
        varchar wso2_role_id FK
        varchar role_name_snapshot
        varchar change_action "GRANT, REVOKE, MODIFY, SNAPSHOT"
        int user_count_snapshot "Jumlah user unik per sel matriks"
        varchar execution_status "NOT_STARTED, SUCCESS, FAILED"
        text execution_message
        timestamp executed_at
    }

    UAM_APPROVAL_LOGS {
        uuid id PK
        uuid uam_request_id FK
        int step_order "0 untuk Drafter, 1..N untuk AO"
        varchar actor_user_id FK
        varchar actor_role "DRAFTER_UAM, AO, SYSTEM"
        varchar action "SAVE_DRAFT, SUBMIT, RESUBMIT, APPROVE, RETURN, EXECUTE"
        varchar from_status
        varchar to_status
        text remarks
        timestamp acted_at
    }

    UAR_CAMPAIGN {
        uuid id PK
        varchar campaign_code UK "Misal UAR-2026-001"
        varchar tenant_domain
        varchar wso2_app_id FK
        uuid pic_config_id FK
        varchar name
        varchar review_year "Misal 2026"
        varchar review_period "Misal Q1..Q4 / Semester II"
        date due_date
        varchar nde_number "Referensi Nota Dinas Elektronik"
        varchar status "Draft, Pending, Returned, Approved, Closed"
        int total_bpo_steps
        varchar drafter_user_id FK
        int return_count
        timestamp created_at
        timestamp updated_at
    }

    UAR_REVIEW_ITEM {
        uuid id PK
        uuid uar_campaign_id FK
        varchar target_user_id FK
        varchar user_name_snapshot
        varchar email_snapshot
        varchar unit_snapshot
        varchar position_snapshot
        varchar previous_position_snapshot
        varchar wso2_role_id FK
        varchar role_name_snapshot
        date account_created_date
        timestamp last_login_at
        varchar criteria
        varchar exception_name
        varchar recommendation "12 opsi rekomendasi UAR"
        text justification
        text reviewer_comment
        varchar status "Draft, Pending, Returned, Approved"
        int current_bpo_step "Step BPO aktif 1..N"
        varchar remediation_status "NONE, PENDING, SUCCESS, FAILED"
        timestamp remediated_at
        timestamp updated_at
    }

    UAR_APPROVAL_LOGS {
        uuid id PK
        uuid uar_campaign_id FK
        uuid uar_review_item_id FK "Nullable jika dicatat per batch + item_ids"
        int step_order "0 untuk Drafter, 1..N untuk BPO"
        varchar actor_user_id FK
        varchar actor_role "DRAFTER_UAR, BPO, SYSTEM"
        varchar action "POPULATE, SUBMIT, RESUBMIT, APPROVE, RETURN, REMEDIATE"
        text remarks
        jsonb affected_item_ids "Daftar UUID item dalam aksi bulk"
        timestamp acted_at
    }

    WSO2_APPLICATION_REF ||--o| APPLICATION_PIC_CONFIG : "memiliki konfigurasi PIC"
    WSO2_APPLICATION_REF ||--o{ WSO2_ROLE_REF : "memiliki role (audience)"
    WSO2_APPLICATION_REF ||--o{ POSITION_ROLE_MATRIX : "didefinisikan matriks"
    WSO2_APPLICATION_REF ||--o{ UAM_REQUEST : "memiliki tiket UAM"
    WSO2_APPLICATION_REF ||--o{ UAR_CAMPAIGN : "memiliki campaign UAR"

    APPLICATION_PIC_CONFIG ||--|{ PIC_APPROVAL_STEPS : "memiliki urutan AO dan BPO"
    APPLICATION_PIC_CONFIG ||--o{ PIC_CONFIG_AUDIT_LOGS : "mencatat histori perubahan"
    APPLICATION_PIC_CONFIG ||--o{ UAM_REQUEST : "menentukan rantai AO"
    APPLICATION_PIC_CONFIG ||--o{ UAR_CAMPAIGN : "menentukan rantai BPO"

    WSO2_USER_REF ||--o{ APPLICATION_PIC_CONFIG : "sebagai Drafter UAM/UAR"
    WSO2_USER_REF ||--o{ PIC_APPROVAL_STEPS : "sebagai AO / BPO Step"
    WSO2_USER_REF ||--o{ UAM_REQUEST_ITEMS : "target user akses"
    WSO2_USER_REF ||--o{ UAR_REVIEW_ITEM : "subjek review akses"

    WSO2_ROLE_REF ||--o{ POSITION_ROLE_MATRIX : "dipetakan ke jabatan"
    WSO2_ROLE_REF ||--o{ UAM_REQUEST_ITEMS : "role yang diajukan"
    WSO2_ROLE_REF ||--o{ UAR_REVIEW_ITEM : "role yang direview"

    UAM_REQUEST ||--|{ UAM_REQUEST_ITEMS : "berisi detail item/matriks"
    UAM_REQUEST ||--o{ UAM_APPROVAL_LOGS : "mencatat log approval"

    UAR_CAMPAIGN ||--o{ UAR_REVIEW_ITEM : "berisi item akses user"
    UAR_CAMPAIGN ||--o{ UAR_APPROVAL_LOGS : "mencatat log review"
    UAR_REVIEW_ITEM ||--o{ UAR_APPROVAL_LOGS : "jejak per item"
```

#### B. Diagram ERD Ringkas (ASCII)

```text
 ================= WSO2IS LIVE APIs (EXTERNAL MASTER — NO DUPLICATION) =================
   [WSO2_APPLICATION_REF] (1) ──────────< (N) [WSO2_ROLE_REF]
             |                                       |
   (app_id)  |                                       | (role_id)
 ============|================= CUSTOM GOVERNANCE DB =|=================================
             |                                       |
             +---(1:1)---> [APPLICATION_PIC_CONFIG]  |
             |               |   (drafter_uam/uar)   |
             |               +--< [PIC_APPROVAL_STEPS] (workflow_type: AO|BPO, step 1..N)
             |               +--< [PIC_CONFIG_AUDIT_LOGS] (old/new JSON snapshots)
             |                                       |
             +---(1:N)---> [POSITION_ROLE_MATRIX] <--+  (position_id x wso2_role_id)
             |                                       |
             +---(1:N)---> [UAM_REQUEST]             |
             |               +--< [UAM_REQUEST_ITEMS] <--+ (user/position x role + exec status)
             |               +--< [UAM_APPROVAL_LOGS]    (Drafter/AO step 1..N + remarks)
             |                                       |
             +---(1:N)---> [UAR_CAMPAIGN] (period, year, due, nde)
                             +--< [UAR_REVIEW_ITEM] <----+ (user x role, recommendation, status)
                             +--< [UAR_APPROVAL_LOGS]    (Drafter/BPO step 1..N + affected_item_ids)
                                       ^
                                       | (wso2_user_id)
                             [WSO2_USER_REF] (SCIM2 /scim2/Users)
```

---

### 5.2. Pemetaan Hybrid Data Source (WSO2IS API vs Custom Database UAM/UAR)

Prinsip pemodelan data yang direkomendasikan adalah **Zero Master-Data Duplication dengan Immutable Audit Snapshot**:

| Kategori Data | Sumber Kebenaran (*Source of Truth*) | Disimpan di Custom DB UAM/UAR? | Strategi Sinkronisasi / Referensi |
| :--- | :--- | :--- | :--- |
| **Daftar & Metadata Aplikasi** | **WSO2IS API** (`GET /api/server/v1/applications`) | **Tidak** (hanya simpan `wso2_app_id` sebagai logical FK). | UI/BFF mengambil nama & detail aplikasi secara live dari WSO2IS; `wso2_app_id` menjadi kunci join lintas seluruh tabel governance. |
| **Identitas Pengguna (`User`)** | **WSO2IS SCIM2 API** (`GET /scim2/Users`) | **Tidak sebagai master** — simpan `wso2_user_id` sebagai logical FK; simpan `*_snapshot` (`user_name_snapshot`, `email_snapshot`) **hanya** pada tabel transaksi historis/audit (`UAR_REVIEW_ITEM`, `PIC_CONFIG_AUDIT_LOGS`). | Menjamin jika user kelak dihapus dari WSO2IS, laporan audit UAR/UAM historis tetap terbaca utuh tanpa kehilangan nama/email pada saat review terjadi. |
| **Role Aplikasi & Assignment Aktif** | **WSO2IS SCIM2 Roles V2/V3** (`/scim2/v2/Roles`, `/scim2/v3/Roles/{id}/Users`) | **Tidak sebagai master** — simpan `wso2_role_id` + `role_name_snapshot` saat tiket dibuat. | UAM/UAR membaca kondisi aktual dari WSO2IS dan menulis balik hasil persetujuan via `PATCH /scim2/v3/Roles/{id}/Users`. |
| **Jabatan (`Position`) & Unit Organisasi** | **HRIS Telin** (atau SCIM2 Enterprise/Custom User Claims di WSO2IS) | **Referensi + Mapping** di `POSITION_ROLE_MATRIX` dan snapshot di item UAR (`position_snapshot`, `previous_position_snapshot`). | Disinkronkan ke WSO2IS User Claims (`positionId`, `previousPositionId`, `department`) atau dibaca BFF dari HRIS saat *Populate* UAR/UAM. |
| **Konfigurasi PIC & Step AO/BPO** | **Custom Governance DB** | **Ya** (`APPLICATION_PIC_CONFIG`, `PIC_APPROVAL_STEPS`, `PIC_CONFIG_AUDIT_LOGS`). | Menggantikan `localStorage` (`wso2-console:application-pic-demo:v1:...`). |
| **Tiket UAM, Campaign UAR & Audit Logs** | **Custom Governance DB** | **Ya** (`UAM_*` & `UAR_*` tables). | Menggantikan React state & mock arrays di `apps/console/src/pages/{uam,uar,executive-summary}`. |

---

### 5.3. Spesifikasi Detail Tabel / Entitas (Data Dictionary)

#### 1. `APPLICATION_PIC_CONFIG`
Menyimpan konfigurasi penanggung jawab tingkat aplikasi (pengganti root object `PICAssignment` di `localStorage`).

| Nama Kolom | Tipe Data | Constraint | Deskripsi & Relasi |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK, NOT NULL` | Primary key konfigurasi PIC aplikasi. |
| `tenant_domain` | `VARCHAR(128)` | `NOT NULL, UNIQUE(tenant_domain, wso2_app_id)` | Domain tenant WSO2IS (default: `carbon.super`). |
| `wso2_app_id` | `VARCHAR(64)` | `NOT NULL, UNIQUE(tenant_domain, wso2_app_id)` | Logical FK ke WSO2IS Application ID (`/api/server/v1/applications/{id}`). |
| `drafter_uam_user_id` | `VARCHAR(64)` | `NOT NULL` | Logical FK ke WSO2IS SCIM2 User ID untuk Drafter UAM (wajib non-`demo-*`). |
| `drafter_uar_user_id` | `VARCHAR(64)` | `NOT NULL` | Logical FK ke WSO2IS SCIM2 User ID untuk Drafter UAR (wajib non-`demo-*`). |
| `version` | `INTEGER` | `NOT NULL, DEFAULT 1` | *Optimistic locking* untuk mencegah race condition multi-tab (menggantikan pengecekan `JSON.stringify` di browser). |
| `updated_by` | `VARCHAR(64)` | `NOT NULL` | WSO2IS User ID admin terakhir yang mengubah konfigurasi. |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Waktu pembuatan konfigurasi. |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Waktu pembaruan terakhir. |

#### 2. `PIC_APPROVAL_STEPS`
Menyimpan urutan sekuensial approver **AO (1..N)** untuk UAM dan **BPO (1..N)** untuk UAR (menggantikan `aoSteps[]` & `bpoSteps[]`).

| Nama Kolom | Tipe Data | Constraint | Deskripsi & Relasi |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK, NOT NULL` | Primary key step approval. |
| `pic_config_id` | `UUID` | `FK → APPLICATION_PIC_CONFIG(id) ON DELETE CASCADE, NOT NULL` | Relasi ke konfigurasi PIC aplikasi induk. |
| `workflow_type` | `VARCHAR(10)` | `NOT NULL, CHECK (workflow_type IN ('AO', 'BPO'))` | Membedakan rantai persetujuan UAM (`AO`) vs UAR (`BPO`). |
| `step_order` | `INTEGER` | `NOT NULL, CHECK (step_order >= 1), UNIQUE(pic_config_id, workflow_type, step_order)` | Urutan berjenjang `1..N` (minimal 1 step per `workflow_type` divalidasi di service layer). |
| `approver_user_id` | `VARCHAR(64)` | `NOT NULL` | Logical FK ke WSO2IS SCIM2 User ID (tepat 1 user per step). |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Waktu penambahan step. |

#### 3. `PIC_CONFIG_AUDIT_LOGS`
Menyimpan jejak audit permanen perubahan struktur PIC aplikasi (menggantikan `history: PICChange[]` di `localStorage`).

| Nama Kolom | Tipe Data | Constraint | Deskripsi & Relasi |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK, NOT NULL` | Primary key log audit PIC. |
| `pic_config_id` | `UUID` | `FK → APPLICATION_PIC_CONFIG(id), NOT NULL` | Relasi ke konfigurasi PIC aplikasi. |
| `changed_by_user_id` | `VARCHAR(64)` | `NOT NULL` | WSO2IS User ID pelaku perubahan. |
| `old_snapshot` | `JSONB` | `NOT NULL` | Snapshot lama (`drafterUAM`, `drafterUAR`, `aoSteps`, `bpoSteps`, beserta label user). |
| `new_snapshot` | `JSONB` | `NOT NULL` | Snapshot baru setelah disimpan. |
| `changed_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Timestamp perubahan (ditampilkan dalam WIB di UI). |

#### 4. `POSITION_ROLE_MATRIX`
Menyimpan baseline pemetaan resmi **Jabatan (`Position`) ↔ Role Aplikasi (`Role`)** per aplikasi.

| Nama Kolom | Tipe Data | Constraint | Deskripsi & Relasi |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK, NOT NULL` | Primary key baris pemetaan matriks. |
| `tenant_domain` | `VARCHAR(128)` | `NOT NULL` | Domain tenant WSO2IS. |
| `wso2_app_id` | `VARCHAR(64)` | `NOT NULL` | Logical FK ke WSO2IS Application ID. |
| `position_id` | `VARCHAR(64)` | `NOT NULL, UNIQUE(tenant_domain, wso2_app_id, position_id, wso2_role_id)` | Kode/ID Jabatan dari HRIS (misal `POS-101`). |
| `position_name` | `VARCHAR(255)` | `NOT NULL` | Nama Jabatan (misal `Finance Analyst`). |
| `unit_name` | `VARCHAR(255)` | `NULL` | Nama unit/departemen terkait jabatan. |
| `wso2_role_id` | `VARCHAR(64)` | `NOT NULL` | Logical FK ke WSO2IS Role ID (`/scim2/v2/Roles`). |
| `role_name_snapshot` | `VARCHAR(255)` | `NOT NULL` | Nama role saat dipetakan. |
| `is_active` | `BOOLEAN` | `NOT NULL, DEFAULT TRUE` | Status aktif aturan matriks (soft delete untuk riwayat). |
| `updated_by` | `VARCHAR(64)` | `NOT NULL` | Pelaku pembaruan terakhir (atau ID tiket UAM terkait). |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Waktu pembaruan terakhir. |

#### 5. `UAM_REQUEST`
Menyimpan header tiket pengajuan UAM beserta progres persetujuan berjenjang AO.

| Nama Kolom | Tipe Data | Constraint | Deskripsi & Relasi |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK, NOT NULL` | Primary key internal tiket UAM. |
| `request_code` | `VARCHAR(50)` | `UNIQUE, NOT NULL` | Nomor tiket terbaca manusia (misal `UAM-2026-0001`). |
| `tenant_domain` | `VARCHAR(128)` | `NOT NULL` | Domain tenant WSO2IS. |
| `wso2_app_id` | `VARCHAR(64)` | `NOT NULL` | Logical FK ke WSO2IS Application ID. |
| `pic_config_id` | `UUID` | `FK → APPLICATION_PIC_CONFIG(id), NOT NULL` | Referensi konfigurasi PIC yang digunakan saat tiket dibuat. |
| `name` | `VARCHAR(255)` | `NOT NULL` | Judul/nama request UAM. |
| `request_type` | `VARCHAR(30)` | `NOT NULL, CHECK (request_type IN ('MATRIX_REVIEW', 'ACCESS_CHANGE'))` | Mendukung pengajuan review matriks `Position × Role` maupun pengajuan perubahan akses user spesifik. |
| `status` | `VARCHAR(25)` | `NOT NULL, CHECK (status IN ('Draft', 'Pending', 'Returned', 'Approved', 'Executed', 'Execution_Failed'))` | Status state machine tiket UAM. |
| `current_step_order` | `INTEGER` | `NOT NULL, DEFAULT 0` | Tahap AO yang sedang aktif (`0` saat Draft/Returned, `1..N` saat Pending). |
| `total_steps` | `INTEGER` | `NOT NULL, CHECK (total_steps >= 1)` | Total tahap AO yang disalin saat pengajuan. |
| `drafter_user_id` | `VARCHAR(64)` | `NOT NULL` | Logical FK ke WSO2IS User ID pembuat/Drafter UAM. |
| `due_date` | `DATE` | `NULL` | Tanggal jatuh tempo SLA (dipakai untuk metrik `isOverdue` di Executive Summary). |
| `return_count` | `INTEGER` | `NOT NULL, DEFAULT 0` | Jumlah kejadian *Return* (dipakai untuk KPI `returnEvents` di Executive Summary). |
| `submitted_at` | `TIMESTAMPTZ` | `NULL` | Waktu submit terakhir ke AO. |
| `approved_at` | `TIMESTAMPTZ` | `NULL` | Waktu persetujuan AO terakhir. |
| `executed_at` | `TIMESTAMPTZ` | `NULL` | Waktu eksekusi provisioning/revocation selesai. |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Waktu pembuatan tiket. |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Waktu pembaruan terakhir. |

#### 6. `UAM_REQUEST_ITEMS`
Menyimpan detail baris matriks `Position × Role` atau daftar perubahan akses user-role dalam satu `UAM_REQUEST`.

| Nama Kolom | Tipe Data | Constraint | Deskripsi & Relasi |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK, NOT NULL` | Primary key item UAM. |
| `uam_request_id` | `UUID` | `FK → UAM_REQUEST(id) ON DELETE CASCADE, NOT NULL` | Relasi ke tiket UAM induk. |
| `item_type` | `VARCHAR(30)` | `NOT NULL, CHECK (item_type IN ('MATRIX_CELL', 'USER_ROLE_CHANGE'))` | Jenis detail item (sel matriks agregat vs aksi user-role individual). |
| `position_id` | `VARCHAR(64)` | `NULL` | ID Jabatan terkait (wajib untuk `MATRIX_CELL`). |
| `position_name` | `VARCHAR(255)` | `NULL` | Snapshot nama jabatan. |
| `target_user_id` | `VARCHAR(64)` | `NULL` | Logical FK ke WSO2IS User ID (wajib untuk `USER_ROLE_CHANGE`). |
| `wso2_role_id` | `VARCHAR(64)` | `NOT NULL` | Logical FK ke WSO2IS Role ID. |
| `role_name_snapshot` | `VARCHAR(255)` | `NOT NULL` | Snapshot nama role saat pengajuan. |
| `change_action` | `VARCHAR(20)` | `NOT NULL, CHECK (change_action IN ('GRANT', 'REVOKE', 'MODIFY', 'SNAPSHOT'))` | Aksi yang akan dieksekusi ke WSO2IS setelah `Approved`. |
| `user_count_snapshot` | `INTEGER` | `NULL` | Jumlah user unik pada sel matriks (`buildMatrix`) saat pengajuan. |
| `execution_status` | `VARCHAR(20)` | `NOT NULL, DEFAULT 'NOT_STARTED', CHECK (execution_status IN ('NOT_STARTED', 'SUCCESS', 'FAILED'))` | Status eksekusi SCIM2 per item. |
| `execution_message` | `TEXT` | `NULL` | Pesan hasil/error eksekusi dari API WSO2IS atau konektor target. |
| `executed_at` | `TIMESTAMPTZ` | `NULL` | Waktu eksekusi item. |

#### 7. `UAM_APPROVAL_LOGS`
Menyimpan riwayat persetujuan immutable untuk setiap transisi tiket UAM (menggantikan `ApprovalEvent[]`).

| Nama Kolom | Tipe Data | Constraint | Deskripsi & Relasi |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK, NOT NULL` | Primary key log UAM. |
| `uam_request_id` | `UUID` | `FK → UAM_REQUEST(id) ON DELETE CASCADE, NOT NULL` | Relasi ke tiket UAM. |
| `step_order` | `INTEGER` | `NOT NULL, DEFAULT 0` | `0` untuk Drafter/System, `1..N` untuk tahap AO. |
| `actor_user_id` | `VARCHAR(64)` | `NOT NULL` | Logical FK ke WSO2IS User ID pelaksana aksi. |
| `actor_role` | `VARCHAR(20)` | `NOT NULL, CHECK (actor_role IN ('DRAFTER_UAM', 'AO', 'SYSTEM'))` | Peran pelaksana saat aksi dicatat. |
| `action` | `VARCHAR(30)` | `NOT NULL` | Aksi (`SAVE_DRAFT`, `SUBMIT`, `RESUBMIT`, `APPROVE`, `RETURN`, `EXECUTE`). |
| `from_status` | `VARCHAR(25)` | `NULL` | Status sebelum transisi. |
| `to_status` | `VARCHAR(25)` | `NOT NULL` | Status sesudah transisi. |
| `remarks` | `TEXT` | `NULL` | Catatan AO (wajib diisi saat `action = 'RETURN'`). |
| `acted_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Timestamp aksi (UTC; diformat `Asia/Jakarta` di UI). |

#### 8. `UAR_CAMPAIGN`
Menyimpan header batch/campaign review akses periodik per aplikasi (menggantikan `ReviewRequestInterface`).

| Nama Kolom | Tipe Data | Constraint | Deskripsi & Relasi |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK, NOT NULL` | Primary key internal campaign UAR. |
| `campaign_code` | `VARCHAR(50)` | `UNIQUE, NOT NULL` | Nomor campaign terbaca manusia (misal `UAR-2026-001`). |
| `tenant_domain` | `VARCHAR(128)` | `NOT NULL` | Domain tenant WSO2IS. |
| `wso2_app_id` | `VARCHAR(64)` | `NOT NULL` | Logical FK ke WSO2IS Application ID. |
| `pic_config_id` | `UUID` | `FK → APPLICATION_PIC_CONFIG(id), NOT NULL` | Referensi konfigurasi PIC (Drafter UAR & BPO 1..N). |
| `name` | `VARCHAR(255)` | `NOT NULL` | Nama batch/campaign (misal `Review akses JULIET — Q4 2026`). |
| `review_year` | `VARCHAR(4)` | `NOT NULL` | Tahun periode review (misal `2026`). |
| `review_period` | `VARCHAR(32)` | `NOT NULL` | Periode review (misal `Q1`, `Q2`, `Q3`, `Q4`, `Semester II`). |
| `due_date` | `DATE` | `NULL` | Tanggal jatuh tempo penyelesaian sertifikasi. |
| `nde_number` | `VARCHAR(120)` | `NULL` | Nomor Nota Dinas Elektronik (`NDE`) pendukung audit. |
| `status` | `VARCHAR(25)` | `NOT NULL, CHECK (status IN ('Draft', 'Pending', 'Returned', 'Approved', 'Closed'))` | Status agregat campaign (selaras fungsi `requestStatus` + `Closed` pasca-remediation). |
| `total_bpo_steps` | `INTEGER` | `NOT NULL, CHECK (total_bpo_steps >= 1)` | Jumlah tahap BPO aktif saat campaign dibuat. |
| `drafter_user_id` | `VARCHAR(64)` | `NOT NULL` | Logical FK ke WSO2IS User ID Drafter UAR. |
| `return_count` | `INTEGER` | `NOT NULL, DEFAULT 0` | Total kejadian *Return* untuk metrik Executive Summary. |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Waktu pembuatan campaign. |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Waktu pembaruan terakhir. |

#### 9. `UAR_REVIEW_ITEM`
Menyimpan snapshot item akses individual (`User × Role`) yang direview dalam sebuah `UAR_CAMPAIGN` (menggantikan `AccessItemInterface`).

| Nama Kolom | Tipe Data | Constraint | Deskripsi & Relasi |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK, NOT NULL` | Primary key item review UAR. |
| `uar_campaign_id` | `UUID` | `FK → UAR_CAMPAIGN(id) ON DELETE CASCADE, NOT NULL` | Relasi ke campaign UAR induk. |
| `target_user_id` | `VARCHAR(64)` | `NOT NULL` | Logical FK ke WSO2IS SCIM2 User ID. |
| `user_name_snapshot` | `VARCHAR(255)` | `NOT NULL` | Snapshot nama lengkap / username saat *Populate*. |
| `email_snapshot` | `VARCHAR(255)` | `NOT NULL` | Snapshot email pengguna. |
| `unit_snapshot` | `VARCHAR(255)` | `NULL` | Snapshot unit/departemen. |
| `position_snapshot` | `VARCHAR(255)` | `NULL` | Snapshot jabatan saat ini. |
| `previous_position_snapshot` | `VARCHAR(255)` | `NULL` | Snapshot jabatan sebelumnya (deteksi mutasi/promosi). |
| `wso2_role_id` | `VARCHAR(64)` | `NOT NULL` | Logical FK ke WSO2IS Role ID. |
| `role_name_snapshot` | `VARCHAR(255)` | `NOT NULL` | Snapshot nama role saat *Populate*. |
| `account_created_date` | `DATE` | `NULL` | Tanggal pembuatan akun (`createdDate`). |
| `last_login_at` | `TIMESTAMPTZ` | `NULL` | Waktu login terakhir (`lastLogin`, dasar deteksi dormant > 90 hari). |
| `criteria` | `VARCHAR(100)` | `NULL` | Kategori kondisi akun (misal `User active`, `Dormant > 90 days`). |
| `exception_name` | `VARCHAR(255)` | `NULL` | Nama pengecualian jika memilih `Request exception`. |
| `recommendation` | `VARCHAR(80)` | `NOT NULL` | Rekomendasi Drafter (12 nilai dari union type `Recommendation`). |
| `justification` | `TEXT` | `NULL` | Alasan bisnis Drafter (wajib terisi sebelum `Submit ke BPO`). |
| `reviewer_comment` | `TEXT` | `NULL` | Komentar tambahan Drafter/BPO (`comment`). |
| `status` | `VARCHAR(20)` | `NOT NULL, CHECK (status IN ('Draft', 'Pending', 'Returned', 'Approved'))` | Status item individual. |
| `current_bpo_step` | `INTEGER` | `NOT NULL, DEFAULT 0` | Step BPO yang sedang mereview item ini (`1..total_bpo_steps`). |
| `remediation_status` | `VARCHAR(20)` | `NOT NULL, DEFAULT 'NONE', CHECK (remediation_status IN ('NONE', 'PENDING', 'SUCCESS', 'FAILED'))` | Status eksekusi tindak lanjut (pencabutan/ubah role di WSO2IS). |
| `remediated_at` | `TIMESTAMPTZ` | `NULL` | Waktu remediation selesai. |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Waktu pembaruan terakhir item. |

*Catatan Index:* Disarankan menambahkan `UNIQUE (uar_campaign_id, target_user_id, wso2_role_id)` agar satu kombinasi user-role tidak terduplikasi dalam campaign yang sama.

#### 10. `UAR_APPROVAL_LOGS`
Menyimpan jejak audit persetujuan dan remediation UAR baik untuk aksi *bulk* maupun per item (menggantikan `HistoryInterface`).

| Nama Kolom | Tipe Data | Constraint | Deskripsi & Relasi |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK, NOT NULL` | Primary key log UAR. |
| `uar_campaign_id` | `UUID` | `FK → UAR_CAMPAIGN(id) ON DELETE CASCADE, NOT NULL` | Relasi ke campaign UAR. |
| `uar_review_item_id` | `UUID` | `FK → UAR_REVIEW_ITEM(id) ON DELETE SET NULL, NULL` | Opsional bila aksi menyasar satu item spesifik. |
| `step_order` | `INTEGER` | `NOT NULL, DEFAULT 0` | `0` untuk Drafter/System, `1..N` untuk tahap BPO. |
| `actor_user_id` | `VARCHAR(64)` | `NOT NULL` | Logical FK ke WSO2IS User ID pelaksana. |
| `actor_role` | `VARCHAR(20)` | `NOT NULL, CHECK (actor_role IN ('DRAFTER_UAR', 'BPO', 'SYSTEM'))` | Peran pelaksana aksi. |
| `action` | `VARCHAR(30)` | `NOT NULL` | Aksi (`POPULATE`, `SUBMIT`, `RESUBMIT`, `APPROVE`, `RETURN`, `REMEDIATE`). |
| `remarks` | `TEXT` | `NULL` | Catatan BPO/Drafter (wajib saat `RETURN`). |
| `affected_item_ids` | `JSONB` | `NOT NULL, DEFAULT '[]'` | Array UUID `UAR_REVIEW_ITEM` yang terdampak dalam satu aksi *bulk* (selaras `itemIds: string[]`). |
| `acted_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Timestamp kejadian audit. |

---

## 6. Rekomendasi Arsitektur Implementasi & Langkah Selanjutnya

### 6.1. Pola Arsitektur Target (*Hybrid BFF / Governance Orchestrator*)

Untuk menjaga keamanan, integritas *audit trail*, serta menghindari modifikasi kode inti (core) WSO2 Identity Server yang menyulitkan upgrade versi di masa depan, direkomendasikan pola **Governance Backend-for-Frontend (BFF) / Orchestrator Service**:

```mermaid
flowchart LR
    UI["WSO2 Console Frontend (apps/console: UAM, UAR, Dashboard, Tab UAM UAR)"]
    WSO2["WSO2 Identity Server v7.3.x (OAuth2/OIDC, SCIM2 Users/Roles/Groups, Applications API)"]
    BFF["IAM-Telin Governance API / Orchestrator (WSO2 MI / Spring Boot / Node.js)"]
    DB[("Governance Relational DB (PostgreSQL: PIC, UAM, UAR, Audit Logs)")]
    HRIS["HRIS / Employee Directory (Position, Unit, Mutasi, Pensiun)"]

    UI -- "1. Login OIDC + Live Search (useUsersList, useApplicationList)" --> WSO2
    UI -- "2. Governance CRUD & Approvals (Bearer JWT Token)" --> BFF
    BFF -- "3. Introspect / Verify JWT & Cek Otorisasi PIC" --> WSO2
    BFF -- "4. Persist PIC, UAM, UAR, Audit Trail" --> DB
    BFF -- "5. Provision / Revoke Role (PATCH /scim2/v3/Roles/id/Users) & Kill Session" --> WSO2
    BFF -- "6. Sinkronisasi Jabatan & Status Karyawan" --> HRIS
```

**Keunggulan Arsitektur Ini:**
1. **Upgrade-Safe terhadap WSO2IS:** Tidak menyentuh skema database internal WSO2IS (`IDENTITY_DB` / `UM_DB`) maupun core Java bundles yang rawan konflik saat patch WSO2IS v7.3.x+.
2. **Keamanan & Otorisasi Nyata:** BFF memvalidasi Bearer JWT token dari sesi `AsgardeoSPAClient` Console, mengambil identitas user login (`sub`), lalu memverifikasi hak akses langsung terhadap `APPLICATION_PIC_CONFIG` & `PIC_APPROVAL_STEPS` (menghapus ketergantungan pada dropdown simulasi peran di UI).
3. **Opsi Implementasi Orchestrator:**
   - **Opsi A (Ekosistem WSO2 Native):** **WSO2 Micro Integrator (MI)** + PostgreSQL sebagai *integration/orchestration layer* untuk menarik data HRIS, menyatukan API SCIM2, dan mengekspos REST API `/api/governance/v1/*` melalui WSO2 API Manager / reverse proxy.
   - **Opsi B (Microservice Khusus):** Layanan ringan **Spring Boot (Java)** atau **NestJS/Fastify (TypeScript)** dengan PostgreSQL + Flyway/Prisma migration untuk logika state machine UAM/UAR yang kompleks, penjadwalan campaign otomatis, dan notifikasi email/NDE.

---

### 6.2. Roadmap Migrasi Bertahap (Prototype → Production-Ready)

| Fase | Ruang Lingkup Migrasi | Titik Perubahan di Codebase Frontend | Kriteria Selesai (*Definition of Done*) |
| :--- | :--- | :--- | :--- |
| **Fase 1: Persistence & Otorisasi Tab UAM UAR (PIC)** | Migrasi `localStorage` ke REST API `/api/governance/v1/applications/{appId}/pic` (`APPLICATION_PIC_CONFIG`, `PIC_APPROVAL_STEPS`, `PIC_CONFIG_AUDIT_LOGS`). | Buat API hook baru di `features/admin.applications.v1/api/` dan ganti `window.localStorage` di `application-pic.tsx` (pertahankan `picStorageKey` & `readPICAssignment` sebagai *one-time import/fallback* selama masa transisi). | Konfigurasi Drafter/AO/BPO tersinkronisasi lintas browser, optimistic locking aktif, dan tombol edit terkunci otomatis berdasarkan permission WSO2IS nyata (tanpa `PICPermissionPreview`). |
| **Fase 2: Integrasi Live Roles & Persistence UAM** | Hubungkan matriks UAM ke role aplikasi nyata (`useGetApplicationRolesByAudience` → `/scim2/v2/Roles`) + backend `UAM_REQUEST` / `UAM_REQUEST_ITEMS` / `UAM_APPROVAL_LOGS`, termasuk eksekusi otomatis `PATCH /scim2/v3/Roles/{id}/Users`. | `apps/console/src/pages/uam/index.tsx` & `model.ts` (hapus simulasi `actor` & mock `applications`/`initialRequests`). | Drafter UAM dan `AO 1..N` dari Fase 1 benar-benar menggerakkan inbox approval UAM; persetujuan final otomatis meng-update role user di WSO2IS. |
| **Fase 3: Snapshot Engine, Campaign UAR & Remediation** | Hubungkan tombol *Populate* ke backend snapshot generator (gabungan WSO2IS Users + Roles + `lastLogin` + HRIS Position), persistence `UAR_*`, dan remediation otomatis (`PATCH /scim2/v3/Roles/{id}/Users` + `DELETE /api/users/v1/{id}/sessions`). | `apps/console/src/pages/uar/index.tsx` & `model.ts` (hapus simulasi `role`, `populateItems`, dan mock `applications`/`initialRequests`). | Campaign kuartalan tersimpan di DB, BPO 1..N dapat melakukan *partial approve/return*, dan item `Revoke` ter-remediasi dengan bukti audit CSV/PDF. |
| **Fase 4: Executive Summary Real-Time & Hardening** | Hubungkan Dashboard Executive Summary ke `/api/governance/v1/dashboard/summary` (berbasis user login via `/scim2/Me`), standardisasi i18n ke `@wso2is/i18n`, serta notifikasi email/pengingat overdue. | `apps/console/src/pages/executive-summary/index.tsx` & `model.ts` (hapus `REQUESTS` statis & `SNAPSHOT_DATE`). | Seluruh 8 widget KPI, overdue counter, dan kartu *My Application Account* menampilkan angka real-time sesuai aplikasi yang dimiliki user login. |
