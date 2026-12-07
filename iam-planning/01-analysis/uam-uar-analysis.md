# Analisa Proses Bisnis & Arsitektur Flow UAM dan UAR — IAM-Telin

> **Deliverable 1 (Analysis)** — Proyek **IAM-Telin** berbasis kustomisasi **WSO2 Identity Server v7.3.x** (`apps/console` & `features/admin.applications.v1`).
> Dokumen ini memuat analisa **High-Level** dan **Low-Level Detail** dengan mengadopsi koreksi domain terbaru IAM-Telin serta rekonsiliasi terhadap database eksisting [shared_added_table.sql](../database/existing/shared_added_table.sql).

---

## 1. Executive Overview & Domain Context (IAM-Telin)

Proyek **IAM-Telin** menambahkan modul tata kelola akses (*Access Governance*) di atas **WSO2 Identity Server v7.3.x Admin Console** (`/t/carbon.super/console/...`) guna memenuhi kebutuhan kontrol akses internal, kepatuhan audit, dan transparansi siklus hidup hak akses karyawan pada seluruh aplikasi perusahaan.

### Batasan Scope Eksekusi Fase Saat Ini
- **Batas Akhir Workflow = Status `Approved`:** Seluruh alur persetujuan pada modul **UAM** maupun **UAR** berjalan secara digital dari tahap penyusunan (`Draft`), pengajuan (`Pending`), pengembalian/revisi (`Returned`), hingga persetujuan final berjenjang (**`Approved`**).
- **Eksekusi Manual oleh Tim IT Telin (Manual Handover):** Pada fase implementasi saat ini, **belum terdapat mekanisme *auto-provisioning* maupun *auto-revocation*** langsung ke aplikasi target ataupun perubahan role otomatis pasca-approval. Hasil akhir tiket UAM dan campaign UAR yang berstatus **`Approved`** (berupa laporan/ekspor CSV beserta riwayat approval dan NDE) menjadi **dokumen otorisasi resmi** bagi tim **IT Telin** untuk mengeksekusi penambahan, modifikasi, atau pencabutan hak akses secara manual pada aplikasi target / WSO2IS.

---

## 2. Klarifikasi & Koreksi Konsep Bisnis

### 2.1. Definisi Aktor & Tanggung Jawab

| Aktor | Kepanjangan / Peran | Ruang Lingkup & Tanggung Jawab |
| :--- | :--- | :--- |
| **Admin IAM** | Administrator Console WSO2IS | Menetapkan konfigurasi PIC (Drafter, AO, BPO) dan **Set Waktu (Schedule)** UAM/UAR pada *Application Detail → Tab `UAM UAR`* (`#tab=application-pic`), serta mengelola katalog aplikasi & Application Roles di WSO2IS. |
| **Drafter UAM** | Inisiator UAM Aplikasi | Menyusun pengajuan matriks `Position × Role` dan/atau perubahan akses user pada aplikasi yang telah terkonfigurasi UAM, memperbaiki tiket bila berstatus `Returned`, serta mengajukan ke AO. |
| **AO (`AO 1..N`)** | **Application Owner** *(koreksi dari istilah sebelumnya "Approval Officer")* | Pemilik aplikasi yang melakukan review dan persetujuan berjenjang (`AO 1 → AO 2 → ... → AO N`) atas pengajuan UAM; berhak menyetujui (`Approve`) atau mengembalikan ke Drafter (`Return` wajib catatan/remarks). |
| **Drafter UAR** | Inisiator / Koordinator UAR Aplikasi | Menginisiasi campaign sertifikasi akses berkala (Quarterly/Monthly) per aplikasi, menarik baseline akses dari UAM & data eksisting, mengisi rekomendasi & justifikasi per item, melampirkan referensi NDE, dan mengajukan ke BPO. |
| **BPO (`BPO 1..N`)** | **Business Process Owner** | Pemilik proses bisnis yang mensertifikasi ulang kelayakan hak akses aktif secara berjenjang (`BPO 1 → BPO 2 → ... → BPO N`); berhak menyetujui (`Approve`) atau mengembalikan item tertentu ke Drafter UAR (`Return` wajib remarks). |
| **IT Telin Executor** | Tim Operasional IT Telin | Menerima hasil final UAM dan UAR yang telah berstatus **`Approved`** (beserta laporan ekspor/NDE) dan mengeksekusi perubahan hak akses (*provisioning/modification/revocation*) secara manual pada sistem target. |

---

### 2.2. Koreksi Arsitektur: Dual Access Mapping Model di UAM (Role-Based vs Direct User-Application)

Salah satu klarifikasi domain paling krusial pada IAM-Telin adalah bahwa modul **UAM** mengelola **dua model pemetaan akses secara berdampingan (*Dual Access Mapping Model*)** yang saling melengkapi namun **terisolasi secara operasional**:

#### Model 1 — Role-Based Mapping (`User ↔ Position ↔ Role ↔ Application`)
1. **Pembuatan & Registrasi Role Aplikasi (Level WSO2IS — BUKAN di Modul UAM):**
   - Definisi teknis **Role Aplikasi** (*Application Roles* dengan `audience.type = APPLICATION` dan `audience.value = <applicationId>`) secara arsitektur WSO2IS v7.3.x dibuat dan dikelola pada menu **Application / Roles** di WSO2IS (`GET /scim2/v2/Roles?filter=audience.value eq {appId}`).
   - Modul UAM **tidak menciptakan ulang definisi role dari nol**, melainkan **membaca/mensinkronkan** daftar Role resmi aplikasi dari WSO2IS sebagai sumbu X (kolom) matriks.
2. **Master Position / Jabatan & Mapping Group (Sumber HRIS & Tabel Existing `shared_added_table.sql`):**
   - Data karyawan, jabatan (`position_code`, `position_short_name`, `position_long_name`), unit/divisi, tanggal efektif jabatan (`position_effective_date`), dan tanggal pensiun (`retirement_date`) sudah tersedia pada tabel eksisting **`public.hr_user`**.
   - Relasi jabatan ke IAM Group sudah tersedia pada tabel eksisting **`public.position_group_mapping`** (`position_code` ↔ `group_id`) beserta audit trigger **`public.position_group_mapping_history`**.
3. **Peran Modul UAM untuk Matriks X-Y Boolean RBAC:**
   - Memetakan **Position (sumbu Y / baris dari `hr_user.position_code`, dengan metadata *read-only* `userCount`)** terhadap **Role Aplikasi (sumbu X / kolom dari WSO2IS Application Roles)** dalam bentuk **Tabel Matriks X-Y berbasis Checkbox (`Granted` / `Not Granted`)** — bukan pengatur jumlah angka.
   - Drafter UAM mencentang (`GRANT` / `Ditambahkan`) atau menghapus centang (`REVOKE` / `Dicabut`) hak akses role per Position untuk ditinjau secara visual (diff terhadap baseline) dan disetujui secara berjenjang oleh **Application Owner (`AO 1..N`)**. Setelah berstatus **`Approved`**, mapping boolean inilah yang menjadi **baseline resmi (`position_role_matrix`)** yang ditarik ke modul **UAR** untuk mendeteksi kesesuaian akses user (`OK according to assignment` vs `Delete because it does not match UAM`).

#### Model 2 — Direct Application User Mapping (`User ↔ Application`)
- Selain pemetaan lewat jabatan dan role, entitas **User juga ter-mapping secara langsung dengan Application** pada tabel eksisting **`public.iam_user_application_access`** (`user_id`, `client_id`, `is_enabled`, `remarks`, `updated_at`).
- **Tujuan Operasional (*Direct User Deactivation / Activation*):** Memungkinkan Drafter UAM mengajukan **penonaktifan (atau pengaktifan ulang) status user pada satu aplikasi tertentu secara langsung** (`ACTIVE` ↔ `INACTIVE` / `is_enabled = false`) — misalnya saat cuti panjang, suspensi operasional, atau pembatasan sementara pada Aplikasi A — **tanpa mengganggu, menghapus, atau menginterupsi data `Position` (jabatan di `hr_user`) maupun `Role` (di WSO2IS / `position_role_matrix`)** yang dimiliki user tersebut, dan **tanpa memengaruhi akses user pada aplikasi lain**.
- Proses penonaktifan langsung ini tetap wajib melewati tata kelola UAM (**Drafter UAM → Approval berjenjang `AO 1..N` → Final `Approved` → Handover Manual ke tim IT Telin** untuk mengubah flag `is_enabled` di `public.iam_user_application_access` dan mencatat riwayat di `user_application_status_logs`).

```text
                       ┌── [Model 1: Role-Based Mapping] ─────────────────────────────────┐
[WSO2IS App Roles] ────┤   Sumbu X (Role) x Sumbu Y (hr_user.position_code)               │
[public.hr_user]       │   -> Matriks Position x Role (position_role_matrix)              │
[position_group_map]   └──────────────────────────────────────────────────────┐           │
                                                                              ▼           │
                       ┌── [Model 2: Direct User-App Mapping] ──────────> [MODUL UAM]     │
[public.iam_user_      │   User <-> Application (is_enabled: true/false)      │           │
 application_access] ──┤   Deactivate/Activate User TANPA ubah Position/Role  │ (AO 1..N) │
                       └──────────────────────────────────────────────────────┘           │
                                                                              ▼
                                                            [Baseline UAM Approved (Matriks + Status User-App)]
                                                                              │
                                                                              ▼
                                                          [MODUL UAR: Sertifikasi Periodik (BPO 1..N)]
                                                                              │ (Final Approved + Laporan Export)
                                                                              ▼
                                                          [Handover Manual -> Tim IT Telin Executor]
```

---

### 2.3. Keterkaitan Alur Data: UAR sebagai Proses Lanjutan dari UAM

**UAR bukan proses yang terpisah dari UAM**, melainkan **siklus lanjutan (*downstream governance*)** yang mengaudit efektivitas implementasi UAM:
1. **Input dari UAM ke UAR:** Matriks `Position × Role` dan riwayat pengajuan UAM yang telah `Approved` menjadi **baseline kepatuhan** untuk mengecek apakah role yang saat ini dipegang seorang user di aplikasi masih sesuai dengan jabatannya.
2. **Enrichment dari Data Eksisting (`shared_added_table.sql` & WSO2IS):** Saat Drafter UAR memulai campaign, sistem menggabungkan:
   - Daftar akses aktif dari WSO2IS Roles (`/scim2/v2/Roles`, `/scim2/v3/Roles/{id}`) dan **status mapping langsung User ↔ Aplikasi** dari `public.iam_user_application_access` (`is_enabled = true` → `ACTIVE`, `is_enabled = false` → `INACTIVE`),
   - Data kepegawaian terkini dari `public.hr_user` (`position_code`, `position_effective_date`, `unit_long_name`, `retirement_date`),
   - Baseline matriks UAM (`position_role_matrix`) untuk mendeteksi penyimpangan (`Delete because it does not match UAM`, `Delete due to retirement`, `Delete due to mutation and/or promotion`).
   - **Dampak Status `INACTIVE` dari Direct User Deactivation terhadap UAR:** Jika seorang user sebelumnya dinonaktifkan secara langsung pada Aplikasi A melalui UAM (`is_enabled = false`), data `Position` dan `Role` user tersebut tetap utuh. Saat campaign UAR berikutnya ditarik, `uar_review_item` tetap memunculkan user tersebut dengan penanda eksplisit **`app_access_status = INACTIVE`** agar Drafter UAR dan **BPO (`BPO 1..N`)** dapat menilai secara akurat apakah status nonaktif dipertahankan, akses role perlu dicabut permanen (`Revoke` / `Delete role`), atau perlu diajukan pengaktifan kembali melalui UAM.
3. **Output UAR ke IT Telin:** Setelah disetujui seluruh rantai **BPO (`BPO 1..N`)**, hasil sertifikasi (item `Retain`, `Revoke`, `Modify`, `Request exception`, dll., lengkap dengan status `app_access_status`) diekspor sebagai dasar eksekusi manual tim IT Telin, dan temuan perubahan matriks dapat menjadi pemicu pembaruan pada siklus UAM berikutnya.

### 2.4. Aturan Validasi & Segregation of Duties (SoD) pada Konfigurasi PIC

Untuk mencegah konflik kepentingan (*self-approval*), konfigurasi penanggung jawab pada *Application Detail → Tab `UAM UAR`* (`#tab=application-pic`) wajib menerapkan **Mutual Exclusion (Segregation of Duties)** dua arah di level **UI Picker**, **Backend API**, dan **Database**:

1. **Aturan SoD Jalur UAM:**
   - $\text{Drafter UAM} \cap \{\text{AO}_1, \text{AO}_2, \dots, \text{AO}_N\} = \varnothing$.
   - Jika User A sudah dipilih sebagai **Drafter UAM**, maka User A **tidak boleh muncul / tidak dapat dipilih** pada seluruh dropdown **Application Owner (`AO 1..N`)**.
   - **Sebaliknya:** jika User A sudah dipilih pada salah satu step **AO**, maka User A **tidak boleh muncul** pada dropdown **Drafter UAM** dan **tidak boleh dipilih ganda** pada step AO lainnya (`∀i ≠ j : AO_i ≠ AO_j`).
2. **Aturan SoD Jalur UAR (Simetris):**
   - $\text{Drafter UAR} \cap \{\text{BPO}_1, \text{BPO}_2, \dots, \text{BPO}_N\} = \varnothing$.
   - Jika User B sudah dipilih sebagai **Drafter UAR**, maka User B **tidak boleh muncul / tidak dapat dipilih** pada seluruh dropdown **Business Process Owner (`BPO 1..N`)**.
   - **Sebaliknya:** jika User B sudah dipilih pada salah satu step **BPO**, maka User B **tidak boleh muncul** pada dropdown **Drafter UAR** dan **tidak boleh dipilih ganda** pada step BPO lainnya (`∀i ≠ j : BPO_i ≠ BPO_j`).

---

## 3. End-to-End Business Process Flow (High-Level & Detail)

### 3.1. Flow 1: Konfigurasi UAM & UAR di Application Detail (`#tab=application-pic`)

Admin IAM mengatur PIC dan **Set Waktu (Schedule)** secara terpisah antara jalur **UAM** dan jalur **UAR** di *Application Detail → Tab `UAM UAR`*. Konfigurasi inilah yang menjadi *gatekeeper* visibilitas aplikasi di menu UAM/UAR (FR-03) dan pemicu notifikasi `<Alert severity="info">` berbasis jadwal (FR-05).

#### Flowchart — Flow 1 (Setup PIC & Set Waktu)

```mermaid
flowchart TD
    Start(["Admin IAM membuka Application Detail -> Tab UAM UAR"]) --> Load["Muat konfigurasi PIC & Schedule aplikasi"]
    Load --> ConfigUAM["Bagian UAM: Pilih Drafter UAM + Urutan AO 1..N (SCIM2 User Picker)"]
    ConfigUAM --> SchedUAM["Bagian UAM: Pilih Tipe Periode (Quarterly atau Monthly)"]
    SchedUAM --> ConfigUAR["Bagian UAR: Pilih Drafter UAR + Urutan BPO 1..N (SCIM2 User Picker)"]
    ConfigUAR --> SchedUAR["Bagian UAR: Pilih Tipe Periode (Quarterly atau Monthly)"]
    SchedUAR --> Validate{"Validasi User SCIM2, SoD Mutual Exclusion (Drafter vs AO/BPO), Min 1 Step & Tipe Periode?"}
    Validate -- "Tidak" --> Err["Tampilkan Pesan Validasi"]
    Err --> ConfigUAM
    Validate -- "Ya" --> Save["Simpan Konfigurasi PIC + Tipe Periode + Catat Riwayat Perubahan"]
    Save --> Unlock["Aplikasi Muncul di Daftar UAM dan/atau UAR Sesuai Modul Terkonfigurasi"]
    Unlock --> End(["Selesai"])
```

#### Sequence Diagram — Flow 1

```mermaid
sequenceDiagram
    actor Admin as Admin IAM
    participant UI as Tab UAM UAR (#tab=application-pic)
    participant WSO2 as WSO2IS SCIM2 Users API
    participant API as IAM-Telin Governance API
    participant DB as Governance DB

    Admin->>UI: Buka Application Detail -> Tab UAM UAR
    UI->>API: GET /applications/{appId}/pic (termasuk uamPeriodType & uarPeriodType)
    API->>DB: Query application_pic_config, pic_approval_steps
    DB-->>API: Konfigurasi saat ini + version
    API-->>UI: Render Drafter, AO 1..N, BPO 1..N, Tipe Periode UAM & UAR
    Admin->>UI: Cari user Drafter / AO / BPO
    UI->>WSO2: GET /scim2/Users?filter=userName co "..."
    WSO2-->>UI: Daftar user SCIM2 valid
    Admin->>UI: Pilih Tipe Periode UAM & UAR (Quarterly / Monthly) lalu Simpan
    UI->>API: PUT /applications/{appId}/pic (PIC + uamPeriodType + uarPeriodType + version)
    API->>DB: Simpan atomik + Insert pic_config_audit_logs
    DB-->>API: Sukses (version + 1)
    API-->>UI: 200 OK & perbarui tabel Riwayat Perubahan
```

---

### 3.2. Flow 2: Siklus End-to-End UAM (Filter → Alert Jadwal → Matriks X-Y → AO 1..N → Handover IT Telin)

#### Flowchart — Flow 2 (UAM)

```mermaid
flowchart TD
    Start(["Drafter UAM / AO membuka Sidebar: UAM & UAR -> UAM"]) --> FilterApp["Filter Daftar Aplikasi: Hanya Aplikasi dengan Konfigurasi UAM Lengkap"]
    FilterApp --> SelectApp["Pilih Aplikasi -> Buka Detail Aplikasi UAM"]
    SelectApp --> CheckSched{"Sudah Ada Request UAM pada Periode Kalender Berjalan (Kuartal saat ini jika Quarterly / YYYY-MM saat ini jika Monthly)?"}
    CheckSched -- "Belum Ada" --> ShowAlert["Tampilkan Alert severity=info di Bagian Atas Halaman Detail Aplikasi"]
    CheckSched -- "Sudah Ada" --> RenderMatrix["Tampilkan Tabel Matriks X-Y Boolean (Checkbox Position x Role WSO2IS)"]
    ShowAlert --> RenderMatrix
    RenderMatrix --> Draft["Drafter UAM Centang / Hapus Centang Role per Position (Diff: Ditambahkan / Dicabut)"]
    Draft --> Submit{"Simpan Draft atau Submit ke AO?"}
    Submit -- "Simpan Draft" --> StatusDraft["Status: Draft"]
    StatusDraft --> Draft
    Submit -- "Submit ke AO" --> PendingAO["Status: Pending (Kirim ke AO Step k, mulai k=1)"]
    PendingAO --> DecisionAO{"Keputusan Application Owner (AO Step k)"}
    DecisionAO -- "Return (Wajib Remarks)" --> CheckReturnAO{"Apakah k > 1?"}
    CheckReturnAO -- "Ya (k > 1)" --> ReturnPrevAO["Status: Returned ke AO Step k-1 (current_step = k-1)"]
    ReturnPrevAO --> ReviewPrevAO{"Tindakan AO Step k-1"}
    ReviewPrevAO -- "Teruskan Ulang (Approve / Resubmit)" --> PendingAO
    ReviewPrevAO -- "Return Lebih Lanjut (Wajib Remarks)" --> CheckReturnAO
    CheckReturnAO -- "Tidak (k == 1)" --> StatusReturn["Status: Returned ke Drafter UAM (current_step = 0)"]
    StatusReturn --> Draft
    DecisionAO -- "Approve" --> CheckLastAO{"Apakah k == N (AO Terakhir)?"}
    CheckLastAO -- "Tidak (k < N)" --> NextAO["Naik ke AO Step k+1"]
    NextAO --> PendingAO
    CheckLastAO -- "Ya (k == N)" --> Approved["Status: Approved (Final)"]
    Approved --> Handover["Export Laporan / Matriks Approved -> Handover Manual ke Tim IT Telin"]
    Handover --> End(["Selesai (Eksekusi Manual oleh IT Telin)"])
```

#### Sequence Diagram — Flow 2 (UAM dengan Return Berjenjang)

```mermaid
sequenceDiagram
    actor Drafter as Drafter UAM (Step 0)
    actor AO1 as Application Owner 1 (Step 1)
    actor AO2 as Application Owner 2 (Step 2)
    actor IT as Tim IT Telin
    participant UI as Halaman UAM (/console/uam)
    participant API as IAM-Telin Governance API
    participant DB as Governance DB + Existing HR/Mapping Tables

    Drafter->>UI: Buka Detail Aplikasi -> Buat Request UAM & Submit
    UI->>API: POST /uam/requests (submitImmediately=true)
    API->>DB: Insert uam_request (Pending, current_step=1) + log
    AO1->>UI: Review & Approve (Step 1 -> Step 2)
    UI->>API: POST /uam/requests/{id}/actions (action=APPROVE)
    API->>DB: Update current_step=2, status=Pending + log
    alt Return Berjenjang oleh AO 2 (k > 1)
        AO2->>UI: Return + Remarks wajib
        UI->>API: POST /uam/requests/{id}/actions (action=RETURN, remarks)
        API->>DB: Update status=Returned, current_step=1, returned_from_step=2, returned_to_step=1 + log
        Note over AO1,UI: Tiket kembali ke AO 1 (BUKAN langsung ke Drafter)
        alt AO 1 meneruskan kembali ke AO 2
            AO1->>UI: Periksa & Teruskan (APPROVE / RESUBMIT)
            UI->>API: POST /uam/requests/{id}/actions (action=APPROVE)
            API->>DB: Update status=Pending, current_step=2 + log
        else AO 1 me-return ke Drafter (k == 1)
            AO1->>UI: Return + Remarks wajib
            UI->>API: POST /uam/requests/{id}/actions (action=RETURN, remarks)
            API->>DB: Update status=Returned, current_step=0, returned_from_step=1, returned_to_step=0 + log
            Drafter->>UI: Revisi & Resubmit ke AO 1
        end
    else Final Approve oleh AO N
        AO2->>UI: Approve (Step N)
        UI->>API: POST /uam/requests/{id}/actions (action=APPROVE)
        API->>DB: Update status=Approved + log
    end
    Drafter->>UI: Unduh CSV / Laporan UAM Approved
    Drafter->>IT: Handover dokumen UAM Approved untuk eksekusi manual
```

---

### 3.2B. Flow 2B: Penonaktifan / Pengaktifan User Langsung pada Level Aplikasi (*Direct User Deactivation*)

Use case ini berjalan di dalam modul **UAM** untuk menonaktifkan (atau mengaktifkan kembali) status user secara langsung pada satu aplikasi spesifik **tanpa mengubah atau menghapus `Position` maupun `Role` user tersebut**.

#### Flowchart — Flow 2B (Direct User Deactivation on Application)

```mermaid
flowchart TD
    Start(["Drafter UAM membuka Detail Aplikasi UAM -> Daftar User Aplikasi"]) --> SelectUser["Pilih User Target dengan Status Aktif (is_enabled = true)"]
    SelectUser --> CreateReq["Buat UAM Request Tipe USER_APP_STATUS_CHANGE (Aksi: DEACTIVATE_APP_USER, Effective Date, Reason)"]
    CreateReq --> Guard["Validasi Sistem: position_code = NULL & wso2_role_id = NULL (Position & Role Tidak Diubah)"]
    Guard --> SubmitAO["Submit ke Application Owner (AO Step 1 -> Status: Pending)"]
    SubmitAO --> DecisionAO{"Keputusan Application Owner (AO Step k)"}
    DecisionAO -- "Return (Wajib Remarks)" --> ReturnStepB{"Apakah k > 1?"}
    ReturnStepB -- "Ya (k > 1)" --> PrevAOB["Status: Returned ke AO Step k-1 (mundur 1 tahap)"]
    PrevAOB --> DecisionAO
    ReturnStepB -- "Tidak (k == 1)" --> Returned["Status: Returned ke Drafter UAM (step = 0)"]
    Returned --> CreateReq
    DecisionAO -- "Approve" --> CheckLast{"Apakah k == N (AO Terakhir)?"}
    CheckLast -- "Tidak (k < N)" --> NextAO["Lanjut ke AO Step k+1"]
    NextAO --> DecisionAO
    CheckLast -- "Ya (k == N)" --> Approved["Status: Approved (Final)"]
    Approved --> Handover["Handover Manual ke Tim IT Telin (Laporan Approved + Target User & Client ID)"]
    Handover --> ManualExec["IT Telin Update public.iam_user_application_access (is_enabled = false) + Catat user_application_status_logs"]
    ManualExec --> Intact["Hasil: User INACTIVE di Aplikasi A; Position di hr_user & Role WSO2IS Tetap Utuh"]
    Intact --> End(["Selesai (Tercermin sebagai app_access_status=INACTIVE pada UAR Berikutnya)"])
```

#### State Transition Status User per Aplikasi (`User ↔ Application`)

```mermaid
stateDiagram-v2
    [*] --> ACTIVE : Mapping awal (iam_user_application_access.is_enabled = true)
    ACTIVE --> DEACTIVATION_PENDING : Drafter UAM submit DEACTIVATE_APP_USER (Role & Position utuh)
    DEACTIVATION_PENDING --> ACTIVE : AO Return / Batal
    DEACTIVATION_PENDING --> INACTIVE : AO 1..N Final Approved + Eksekusi Manual IT Telin (is_enabled = false)
    INACTIVE --> ACTIVATION_PENDING : Drafter UAM submit ACTIVATE_APP_USER
    ACTIVATION_PENDING --> INACTIVE : AO Return / Batal
    ACTIVATION_PENDING --> ACTIVE : AO 1..N Final Approved + Eksekusi Manual IT Telin (is_enabled = true)
```

---

### 3.3. Flow 3: Siklus End-to-End UAR (Lanjutan UAM → Filter → Alert Jadwal → Review → BPO 1..N → Handover IT Telin)

#### Flowchart — Flow 3 (UAR)

```mermaid
flowchart TD
    Start(["Drafter UAR / BPO membuka Sidebar: UAM & UAR -> UAR"]) --> FilterApp["Filter Daftar Aplikasi: Hanya Aplikasi dengan Konfigurasi UAR Lengkap"]
    FilterApp --> SelectApp["Pilih Aplikasi -> Buka Detail Aplikasi UAR"]
    SelectApp --> CheckSched{"Sudah Ada Campaign UAR pada Periode Kalender Berjalan (Kuartal saat ini jika Quarterly / YYYY-MM saat ini jika Monthly)?"}
    CheckSched -- "Belum Ada" --> ShowAlert["Tampilkan Alert severity=info di Bagian Atas Halaman Detail Aplikasi"]
    CheckSched -- "Sudah Ada" --> ListCampaign["Tampilkan Daftar Campaign UAR Aplikasi"]
    ShowAlert --> ListCampaign
    ListCampaign --> Create["Drafter UAR Buat Campaign & Populate Baseline dari UAM + WSO2IS + hr_user"]
    Create --> ReviewItem["Drafter Evaluasi Tiap Item: Pilih 12 Rekomendasi + Isi Justifikasi + NDE"]
    ReviewItem --> SubmitBPO["Bulk / Partial Submit Item Terpilih ke BPO (Item Status: Pending)"]
    SubmitBPO --> ReviewBPO{"Keputusan Business Process Owner (BPO Step m)"}
    ReviewBPO -- "Return (Wajib Remarks)" --> CheckReturnBPO{"Apakah m > 1?"}
    CheckReturnBPO -- "Ya (m > 1)" --> ItemReturnPrev["Item Status: Returned ke BPO Step m-1 (current_bpo_step = m-1)"]
    ItemReturnPrev --> ReviewPrevBPO{"Tindakan BPO Step m-1"}
    ReviewPrevBPO -- "Teruskan Ulang (Approve)" --> ReviewBPO
    ReviewPrevBPO -- "Return Lebih Lanjut (Wajib Remarks)" --> CheckReturnBPO
    CheckReturnBPO -- "Tidak (m == 1)" --> ItemReturn["Item Status: Returned ke Drafter UAR (current_bpo_step = 0)"]
    ItemReturn --> ReviewItem
    ReviewBPO -- "Approve" --> CheckLastBPO{"Apakah m == N (BPO Terakhir)?"}
    CheckLastBPO -- "Tidak (m < N)" --> NextBPO["Lanjut ke BPO Step m+1"]
    NextBPO --> ReviewBPO
    CheckLastBPO -- "Ya (m == N)" --> ItemApproved["Item Status: Approved"]
    ItemApproved --> CheckAll{"Seluruh Item dalam Campaign Approved?"}
    CheckAll -- "Belum" --> ReviewBPO
    CheckAll -- "Ya" --> CampaignApproved["Status Campaign: Approved (Final)"]
    CampaignApproved --> Handover["Export Laporan UAR Approved (CSV/Excel + NDE) -> Handover Manual ke Tim IT Telin"]
    Handover --> End(["Selesai (Eksekusi Revoke/Modify Manual oleh IT Telin)"])
```

#### Sequence Diagram — Flow 3 (UAR dengan Return Berjenjang)

```mermaid
sequenceDiagram
    actor Drafter as Drafter UAR (Step 0)
    actor BPO1 as Business Process Owner 1 (Step 1)
    actor BPO2 as Business Process Owner 2 (Step 2)
    actor IT as Tim IT Telin
    participant UI as Halaman UAR (/console/uar)
    participant API as IAM-Telin Governance API
    participant DB as Governance DB + shared_added_table.sql

    Drafter->>UI: Buat Campaign UAR & Populate (baseline UAM + hr_user + iam_user_application_access)
    UI->>API: POST /uar/campaigns (year, period, dueDate, nde)
    API->>DB: Insert uar_campaign + snapshot uar_review_item (status=Draft, step=0)
    Drafter->>UI: Isi Recommendation + Justification lalu Submit ke BPO 1
    UI->>API: POST /uar/campaigns/{id}/actions (action=SUBMIT, itemIds)
    API->>DB: Update item status=Pending, current_bpo_step=1
    BPO1->>UI: Approve item -> lanjut ke BPO 2
    UI->>API: POST /uar/campaigns/{id}/actions (action=APPROVE, itemIds)
    API->>DB: Update item status=Pending, current_bpo_step=2
    alt Return Berjenjang oleh BPO 2 (m > 1)
        BPO2->>UI: Return item terpilih + Remarks wajib
        UI->>API: POST /uar/campaigns/{id}/actions (action=RETURN, itemIds, remarks)
        API->>DB: Update item status=Returned, current_bpo_step=1, returned_from_step=2, returned_to_step=1 + log
        Note over BPO1,UI: Item kembali ke BPO 1 (BUKAN langsung ke Drafter UAR)
        alt BPO 1 meneruskan kembali ke BPO 2
            BPO1->>UI: Approve / Teruskan item ke BPO 2
            UI->>API: POST /uar/campaigns/{id}/actions (action=APPROVE, itemIds)
            API->>DB: Update item status=Pending, current_bpo_step=2 + log
        else BPO 1 me-return ke Drafter UAR (m == 1)
            BPO1->>UI: Return + Remarks wajib
            UI->>API: POST /uar/campaigns/{id}/actions (action=RETURN, itemIds, remarks)
            API->>DB: Update item status=Returned, current_bpo_step=0, returned_from_step=1, returned_to_step=0 + log
            Drafter->>UI: Revisi item & Resubmit ke BPO 1
        end
    else Final Approve oleh BPO N
        BPO2->>UI: Approve item (Step N)
        UI->>API: POST /uar/campaigns/{id}/actions (action=APPROVE, itemIds)
        API->>DB: Item -> Approved; jika semua item Approved -> Campaign status=Approved
    end
    Drafter->>UI: Download CSV (Excel) Laporan UAR Approved
    Drafter->>IT: Handover Laporan UAR Approved & NDE untuk eksekusi manual IT Telin
```

---

## 4. State Machine & Matrix Interaksi Antar Modul

### 4.1. State Machine & Tabel Transisi Return Berjenjang (UAM & UAR)

```mermaid
stateDiagram-v2
    [*] --> Draft : Drafter membuat request / campaign (step = 0)
    Draft --> Pending : Drafter SUBMIT ke Step 1 (AO 1 / BPO 1)
    Pending --> Pending : Step k APPROVE (k < N -> step = k+1)
    Pending --> Returned_PrevStep : Step k RETURN dengan remarks (k > 1 -> step = k-1)
    Returned_PrevStep --> Pending : Step k-1 APPROVE / RESUBMIT ulang (step = k)
    Returned_PrevStep --> Returned_PrevStep : Step j RETURN lagi (j > 1 -> step = j-1)
    Returned_PrevStep --> Returned_Drafter : Step 1 RETURN dengan remarks (step = 0)
    Pending --> Returned_Drafter : Step 1 RETURN dengan remarks (step = 0)
    Returned_Drafter --> Pending : Drafter revisi & RESUBMIT ke Step 1
    Pending --> Approved : Step N (terakhir) APPROVE
    Approved --> Handover_IT_Telin : Export laporan final & eksekusi manual IT Telin
    Handover_IT_Telin --> [*]
```

#### Tabel Aturan Transisi `current_step` & `RETURN` Berjenjang

| Kondisi Awal (`status`, `current_step`) | Aktor yang Berwenang | Aksi | Kondisi Hasil (`status`, `current_step`) | Tracking Log (`returned_from_step` → `returned_to_step`) |
| :--- | :--- | :--- | :--- | :--- |
| `Draft`, `step = 0` | Drafter UAM / UAR | `SUBMIT` | `Pending`, `step = 1` | `null → null` |
| `Pending`, `step = k` (`k < N`) | `AO k` / `BPO k` | `APPROVE` | `Pending`, `step = k + 1` | `null → null` |
| `Pending`, `step = N` (terakhir) | `AO N` / `BPO N` | `APPROVE` | **`Approved`**, `step = N` | `null → null` |
| `Pending` atau `Returned`, `step = k` (`k > 1`) | `AO k` / `BPO k` | `RETURN` *(wajib remarks)* | **`Returned`**, `step = k - 1` | **`k → k - 1`** *(mundur 1 tingkat)* |
| `Returned`, `step = k` (`1 ≤ k < N`) | `AO k` / `BPO k` | `APPROVE` / `RESUBMIT` | `Pending`, `step = k + 1` | `null → null` *(maju kembali setelah tinjauan)* |
| `Pending` atau `Returned`, `step = 1` | `AO 1` / `BPO 1` | `RETURN` *(wajib remarks)* | **`Returned`**, `step = 0` | **`1 → 0`** *(kembali ke Drafter)* |
| `Returned`, `step = 0` | Drafter UAM / UAR | `RESUBMIT` | `Pending`, `step = 1` | `null → null` *(mulai lagi dari Step 1)* |

*Catatan UAR:* Pada UAR, transisi status & `current_bpo_step` terjadi pada **level item (`uar_review_item`)** secara individual/bulk, sedangkan status level campaign (`uar_campaign`) dihitung secara agregat (`Approved` jika semua item `Approved`, `Returned` jika minimal satu item `Returned`, `Pending` jika minimal satu item `Pending`, selain itu `Draft`).

---

### 4.2. Matrix Interaksi Antar Modul IAM-Telin

| Modul Sumber | Modul Tujuan | Jenis Interaksi / Kontrak Data |
| :--- | :--- | :--- |
| **Sidebar Dropdown (`UAM & UAR`)** | Executive Summary, UAM, UAR | Menyediakan navigasi terpadu yang otomatis *expanded* dan menyorot sub-menu aktif saat salah satu rute (`/executive-summary`, `/uam`, `/uar`) dibuka. |
| **Application Detail → Tab `UAM UAR` (`#tab=application-pic`)** | Modul UAM | Menentukan: (1) apakah aplikasi tampil di daftar UAM (FR-03), (2) siapa Drafter UAM & rantai `AO 1..N`, dan (3) jadwal aktif UAM (Quarterly/Monthly) pemicu `<Alert severity="info">` (FR-01, FR-05). |
| **Application Detail → Tab `UAM UAR` (`#tab=application-pic`)** | Modul UAR | Menentukan: (1) apakah aplikasi tampil di daftar UAR (FR-03), (2) siapa Drafter UAR & rantai `BPO 1..N`, dan (3) jadwal aktif UAR (Quarterly/Monthly) pemicu `<Alert severity="info">` (FR-01, FR-05). |
| **Modul UAM** | Modul UAR | Matriks `Position × Role` (`position_role_matrix`), status akses langsung user-aplikasi (`public.iam_user_application_access` → `ACTIVE`/`INACTIVE`), dan tiket UAM `Approved` menjadi baseline perbandingan kepatuhan akses saat Drafter UAR melakukan *Populate* dan evaluasi item. |
| **Modul UAM & Modul UAR** | **Executive Summary** | Menyediakan statistik real-time jumlah pengajuan (termasuk tiket `USER_APP_STATUS_CHANGE`), antrean persetujuan AO/BPO, status `Draft`/`Returned`/`Approved`, kepatuhan jadwal (belum dibuat / overdue), serta breakdown per aplikasi. |
| **Modul UAM & Modul UAR (`Approved`)** | **Tim IT Telin (Eksternal / Manual)** | Laporan hasil akhir (CSV/Excel, rincian rekomendasi, instruksi penonaktifan/pengaktifan user aplikasi pada `iam_user_application_access`, riwayat approval, NDE) diserahkan untuk eksekusi manual perubahan hak akses di aplikasi target. |
