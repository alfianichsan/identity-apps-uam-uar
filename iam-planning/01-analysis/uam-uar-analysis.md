# Analisa Proses Bisnis & Arsitektur Flow UAM dan UAR — IAM-Telin

> **Deliverable 1 (Analysis)** — Proyek **IAM-Telin** berbasis kustomisasi **WSO2 Identity Server v7.3.x** (`apps/console` & `features/admin.applications.v1`).
> Dokumen ini memuat analisa **High-Level** dan **Low-Level Detail** dengan menjadikan [Highlight_Guidelines_UAM_UAR_Technical.pdf](../references/Highlight_Guidelines_UAM_UAR_Technical.pdf) **hanya sebagai referensi alur proses untuk Bagian E (UAM) dan Bagian F (UAR)**, serta rekonsiliasi terhadap database eksisting [shared_added_table.sql](../database/existing/shared_added_table.sql).

---

## 1. Executive Overview & Domain Context (IAM-Telin)

Proyek **IAM-Telin** menambahkan modul tata kelola akses (*Access Governance*) di atas **WSO2 Identity Server v7.3.x Admin Console** (`/t/carbon.super/console/...`) guna memenuhi kebutuhan kontrol akses internal, kepatuhan audit, dan transparansi siklus hidup hak akses karyawan pada seluruh aplikasi perusahaan.

### Batasan Scope Eksekusi Fase Saat Ini
- **Batas Akhir Workflow = Status `Approved`:** Seluruh alur persetujuan pada modul **UAM** maupun **UAR** berjalan secara digital dari tahap penyusunan (`Draft`), pengajuan (`Pending`), pengembalian/revisi (`Returned`), hingga persetujuan final berjenjang (**`Approved`**).
- **Eksekusi Manual oleh Tim IT Telin (Manual Handover):** Pada fase implementasi saat ini, **belum terdapat mekanisme *auto-provisioning* maupun *auto-revocation*** langsung ke aplikasi target ataupun perubahan role otomatis pasca-approval. Hasil akhir tiket UAM dan campaign UAR yang berstatus **`Approved`** (berupa laporan/ekspor CSV beserta riwayat approval dan NDE) menjadi **dokumen otorisasi resmi** bagi tim **IT Telin** untuk mengeksekusi penambahan, modifikasi, atau pencabutan hak akses secara manual pada aplikasi target / WSO2IS.

---

## 1B. Referensi Proses Bisnis UAM & UAR (Bagian E & Bagian F)

Dokumen [Highlight_Guidelines_UAM_UAR_Technical.pdf](../references/Highlight_Guidelines_UAM_UAR_Technical.pdf) digunakan **sebatas referensi alur proses bisnis untuk Bagian E (UAM) dan Bagian F (UAR)**. Seluruh ruang lingkup di luar Bagian E dan Bagian F berada di luar cakupan sistem IAM-Telin.

### 1B.1. Ketentuan Proses UAM — Referensi Bagian E
1. **Siklus & SLA Pelaporan:** Siklus baku UAM mengikuti konfigurasi periode aplikasi (**Triwulanan / *Quarterly*** atau **Bulanan / *Monthly***) dengan batas pelaporan SLA **tanggal 15 bulan N+1** setelah periode berakhir (mis. Q1 → 15 April, Q4 → 15 Januari tahun berikutnya).
2. **Tampilan Detail Aplikasi UAM (*History-First*, Sticky Matriks Minimalis, Ellipsis Tooltip & Numeric Pagination `10` Baris):** Saat pengguna membuka detail aplikasi di halaman UAM, tampilan pertama hanya menampilkan **Tabel History UAM** (`Request`, `Periode`, `SLA Pelaporan`, `Tahap Approval`, `Status`, `Aksi`) dengan padding standar Console dan pagination bernomor dengan elipsis (`Previous 1 2 3 ... n Next`, default `10` baris); **Matriks Boolean `Position × Role`** ditampilkan langsung secara minimalis pada form pembuatan/pengajuan request dan halaman detail request (tanpa teks pengantar, tanpa chip mode edit, tanpa legenda, kolom **`Position` sticky** berlebar ringkas `max-width: 220px` + `13px` dengan pemotongan `...` maks. `28` karakter + hover `Tooltip` nama lengkap live dari `hr_user`, pagination bernomor default `10` baris terintegrasi Search Position tanpa kehilangan state matriks lintas halaman, serta badge `+ Ditambahkan` / `− Dicabut` langsung di dalam sel berubah). Setiap transaksi UAM menyimpan `baselineMatrix` *immutable* sehingga diff selalu terlihat akurat pada seluruh data riwayat (termasuk yang sudah `Approved`).
3. **Active-Holder Editing (`Drafter` & `AO 1..N`):** Hak edit matriks `Position × Role` mengikuti pemegang giliran step aktif — **Drafter UAM** saat step `0` (`Draft`/`Returned`), dan **`AO k`** saat step `k` (`Pending`/`Returned`) apabila AO perlu mengoreksi langsung sebelum `Approve` atau `Return` (setiap revisi AO otomatis dicatat ke riwayat approval). Non-pemegang giliran dan tiket `Approved` selalu *read-only*.
4. **Prinsip Independensi Final Approver:** Penyetuju akhir (*final approver*) tidak boleh memiliki user akses aktif pada aplikasi yang sedang disetujui; bila memiliki akses, persetujuan akhir dieskalasi ke pejabat satu tingkat lebih tinggi.

### 1B.2. Ketentuan Proses UAR, Granularitas 1 Baris per `User × Role` & 9 Opsi Tindak Lanjut Dinamis — Referensi Bagian F
1. **Siklus, SLA & Batas Workflow:** UAR dilaksanakan **Bulanan (*Monthly*)** dengan SLA pelaporan **tanggal 15 bulan N+1**. Alur persetujuan berhenti pada status akhir **`Approved`** oleh BPO sebagai dasar eksekusi manual tim IT Telin.
2. **Granularitas Tabel Review (`1 Baris = 1 Pasangan User × Role`):** Apabila seorang user memiliki lebih dari satu role pada aplikasi yang sama (misal User A memiliki 3 role), maka tabel review UAR menampilkan **baris sejumlah role yang dimiliki user tersebut (3 baris terpisah)** agar Drafter UAR dan BPO dapat menentukan tindak lanjut secara spesifik per role.
3. **Klasifikasi Status User:** Item user diklasifikasikan menjadi **`User Active`** dan **`User Review`**. Untuk `User Review` yang dipertahankan sesuai penugasan (`OK_ACCORDING_TO_ASSIGNMENT`) maupun pengecualian (`REQUEST_EXCEPTION`), wajib melampirkan Berita Acara (BA) dengan masa berlaku maks. 1 tahun.
4. **9 Opsi Tindak Lanjut UAR Bersumber Dinamis dari API (*List of Value*):**
   - Pilihan tindak lanjut UAR **tidak di-*hardcode* di frontend**, melainkan dimuat secara dinamis dari API *List of Value* (`GET /api/uam-uar/v1/variables?entityGroup=UAR_FOLLOW_UP_ACTION&activeOnly=true`) yang bersumber dari tabel master general variable (**`M_GENERAL_VARIABLE`**).
   - Terdiri dari **9 opsi bersih** (8 opsi merujuk Bagian F.4 poin `a`–`h` + 1 opsi hapus/nonaktifkan user dari aplikasi langsung):

| No | Kode (`variable_code`) | Label Tindak Lanjut (`variable_label`) | Dampak Akses | Syarat Metadata / Dokumen Pendukung (`extra_config`) |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `OK_ACCORDING_TO_ASSIGNMENT` | **OK according to assignment** | Akses tetap aktif | Untuk `User Review` wajib **BA Penugasan** (berlaku maks. 1 tahun). |
| 2 | `ROLE_MODIFICATION` | **Role Modification** | Modifikasi role oleh tim IT Telin | Wajib **Role Tujuan** + **Berita Acara**. |
| 3 | `REQUEST_EXCEPTION` | **Request Exception** | Pengecualian khusus | Wajib **NDE** + **BA Exception** (berlaku maks. 1 tahun). |
| 4 | `DELETE_ROLE` | **Delete Role** | Hapus role tertentu pada baris ini saja | User tetap dapat mempertahankan role lainnya. |
| 5 | `DELETE_RETIREMENT` | **Delete due to retirement** | Hapus seluruh akses user pada aplikasi | Eksekusi manual tim IT Telin pasca-Approved. |
| 6 | `DELETE_INACTIVE_90_DAYS` | **Delete for not logging in > 90 days** | Hapus seluruh akses user pada aplikasi | Eksekusi manual tim IT Telin pasca-Approved. |
| 7 | `DELETE_MISMATCH_UAM` | **Delete because it doesn't match UAM** | Hapus seluruh akses user pada aplikasi | Eksekusi manual tim IT Telin pasca-Approved. |
| 8 | `DELETE_MUTATION_PROMOTION` | **Delete due to mutation and/or promotion** | Hapus seluruh akses user pada aplikasi | Eksekusi manual tim IT Telin pasca-Approved. |
| 9 | `DELETE_USER_FROM_APPLICATION` | **Delete User from Application** | Nonaktifkan/hapus akses langsung user pada aplikasi (`iam_user_application_access`) | `Position` & `Role` user tetap utuh; eksekusi manual tim IT Telin pasca-Approved. |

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

Salah satu klarifikasi domain paling krusial pada IAM-Telin adalah pemisahan batas tanggung jawab yang tegas antara modul **UAM** dan modul **UAR**:

#### Domain UAM — Role-Based Matrix Mapping (`Position × Role` per Aplikasi)
1. **Pembuatan & Registrasi Role Aplikasi (Level WSO2IS — BUKAN di Modul UAM):**
   - Definisi teknis **Role Aplikasi** (*Application Roles* dengan `audience.type = APPLICATION` atau `ORGANIZATION` yang diasosiasikan ke aplikasi) dibuat dan dikelola pada menu **Applications → Detail Aplikasi → Tab Roles** di WSO2IS (`GET /api/server/v1/applications/{id}` + `GET /scim2/v2|v3/Roles?filter=audience.value eq {appId}`).
   - Modul UAM **tidak menciptakan ulang definisi role dari nol**, melainkan **membaca/mensinkronkan** daftar Role resmi aplikasi dari WSO2IS sebagai sumbu X (kolom) matriks.
2. **Master Position / Jabatan & Mapping Group (Sumber HRIS & Tabel Existing `shared_added_table.sql`):**
   - Data karyawan, jabatan (`position_code`, `position_short_name`, `position_long_name`), unit/divisi, tanggal efektif jabatan (`position_effective_date`), dan tanggal pensiun (`retirement_date`) sudah tersedia pada tabel eksisting **`public.hr_user`**.
   - Relasi jabatan ke IAM Group sudah tersedia pada tabel eksisting **`public.position_group_mapping`** (`position_code` ↔ `group_id`) beserta audit trigger **`public.position_group_mapping_history`**.
3. **Peran Modul UAM untuk Matriks X-Y Boolean RBAC:**
   - Memetakan **Position (sumbu Y / baris dari `hr_user.position_code`, dengan metadata *read-only* `userCount`)** terhadap **Role Aplikasi (sumbu X / kolom dari WSO2IS Application Roles)** dalam bentuk **Tabel Matriks X-Y berbasis Checkbox (`Granted` / `Not Granted`)** — bukan pengatur jumlah angka.
   - Drafter UAM mencentang (`GRANT` / `Ditambahkan`) atau menghapus centang (`REVOKE` / `Dicabut`) hak akses role per Position untuk ditinjau secara visual (diff terhadap baseline) dan disetujui secara berjenjang oleh **Application Owner (`AO 1..N`)**. Setelah berstatus **`Approved`**, mapping boolean inilah yang menjadi **baseline resmi (`position_role_matrix`)** yang ditarik ke modul **UAR** serta dasar handover ke tim IT Telin.

#### Domain UAR — Review Berkala & Direct User-to-Application Activation / Deactivation (`User ↔ Application`)
- Selain melaksanakan sertifikasi berkala atas baseline matriks UAM, modul **UAR** adalah tempat **Drafter UAR** meninjau daftar user pada suatu aplikasi dan **mengaktifkan (`Activate`) atau menonaktifkan (`Deactivate`) akses user secara langsung pada aplikasi tersebut (`User ↔ Application`)** berbasis tabel eksisting **`public.iam_user_application_access`** (`user_id`, `client_id`, `is_enabled`, `remarks`, `updated_at`).
- **Tujuan Operasional (*Direct User Activation / Deactivation* di UAR):** Memungkinkan Drafter UAR mengajukan penonaktifan atau pengaktifan ulang status akses user pada satu aplikasi tertentu (`ACTIVE` ↔ `INACTIVE` / `is_enabled = false | true`) — misalnya saat review berkala, cuti panjang, atau pembatasan sementara pada Aplikasi A — **tanpa mengubah, menghapus, atau menginterupsi data `Position` (jabatan di `hr_user`) maupun `Role` (di WSO2IS / `position_role_matrix`)** milik user tersebut, dan **tanpa memengaruhi akses user pada aplikasi lain**.
- Proses aktivasi/deaktivasi langsung ini berjalan dalam tata kelola UAR (**Drafter UAR → Approval berjenjang Business Process Owner `BPO 1..N` dengan Return berjenjang → Final `Approved` → Handover Manual ke tim IT Telin** untuk mengubah `is_enabled` di `public.iam_user_application_access` dan mencatat riwayat di `user_application_status_logs`).

```text
[WSO2IS App Roles] ────┐
[public.hr_user]       ├─► [MODUL UAM: Matriks Boolean Position x Role]
[position_group_map] ──┘       │ (Drafter UAM -> AO 1..N -> Approved)
                               ▼
                 [Baseline UAM Approved (position_role_matrix)]
                               │
[public.iam_user_              ▼
 application_access] ────► [MODUL UAR: Review Akses & Direct User Activate/Deactivate]
  (User <-> App switch         │ (Drafter UAR -> BPO 1..N -> Approved;
   tanpa ubah Position/Role)   │  Position & Role tetap utuh saat Deactivate/Activate)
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
   - **Pengelolaan Status `ACTIVE` / `INACTIVE` User per Aplikasi di UAR:** Di dalam modul **UAR**, Drafter UAR meninjau status `app_access_status` (`ACTIVE` / `INACTIVE` dari `public.iam_user_application_access`) dan dapat langsung mengajukan aksi **`DEACTIVATE_APP_USER`** atau **`ACTIVATE_APP_USER`** pada satu aplikasi tanpa mengubah `Position` maupun `Role` user. Keputusan tersebut disetujui berjenjang oleh **BPO (`BPO 1..N`)** hingga `Approved` sebagai dasar handover manual tim IT Telin.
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

### 3.2. Flow 2: Siklus End-to-End UAM (Filter → Tabel History UAM → Form/Detail Matriks X-Y → AO 1..N → Handover IT Telin)

> **Pola UI Halaman Detail Aplikasi UAM & UAR:** Ketika pengguna memilih sebuah aplikasi di menu UAM, tampilan pertama yang muncul **hanya Tabel History UAM** (riwayat pengajuan per periode, SLA tanggal 15 bulan N+1, tahap approval, serta status; padding standar Console & pagination bernomor default `10` baris). **Tabel Matriks Boolean `Position × Role`** (sumbu Y master unik live `SELECT DISTINCT TRIM(position_short_name) FROM public.hr_user`, input **Search Position** real-time + pagination bernomor `Previous 1 2 3 ... n Next` default `10` baris, warna header seragam, dan kolom `Position` *sticky* `max-width: 220px` berfont `13px` dengan elipsis `...` + hover `Tooltip` nama lengkap) hanya tampil di dalam form **Buat Request UAM** dan **Detail Request UAM**. Demikian pula pada modul **UAR**, Tabel Daftar Campaign UAR dan Tabel Item Review (`User × Role`) menerapkan padding standar Console yang seragam serta pagination bernomor default `10` baris (`10/25/50`) dengan pelestarian state input & *bulk action* lintas halaman.

#### Flowchart — Flow 2 (UAM)

```mermaid
flowchart TD
    Start(["Drafter UAM / AO membuka Sidebar: UAM & UAR -> UAM"]) --> FilterApp["Filter Daftar Aplikasi: Hanya Aplikasi dengan Konfigurasi UAM Lengkap"]
    FilterApp --> SelectApp["Pilih Aplikasi -> Tampil Halaman Awal: HANYA Tabel History UAM"]
    SelectApp --> CheckSched{"Sudah Ada Request UAM pada Periode Kalender Berjalan?"}
    CheckSched -- "Belum Ada" --> ShowAlert["Tampilkan Alert severity=info + SLA Tgl 15 Bulan N+1"]
    CheckSched -- "Sudah Ada" --> HistoryTable["Tampilkan Tabel History UAM (Request, Periode, SLA, Tahap Approval, Status)"]
    ShowAlert --> HistoryTable
    HistoryTable --> ActionChoice{"Aksi Pengguna"}
    ActionChoice -- "Klik Lihat Detail" --> DetailView["Buka Detail Request: Snapshot Matriks Position x Role + Diff + Riwayat Approval"]
    ActionChoice -- "Klik Buat Request UAM" --> FormMatrix["Buka Form Request: Isi Nama Request & Centang Checkbox Matriks Position x Role"]
    FormMatrix --> Submit{"Simpan Draft atau Submit ke AO?"}
    Submit -- "Simpan Draft" --> StatusDraft["Status: Draft (Kembali Tercatat di Tabel History UAM)"]
    Submit -- "Submit ke AO" --> PendingAO["Status: Pending (Kirim ke AO Step k, mulai k=1)"]
    DetailView --> PendingAO
    PendingAO --> EditAO["Active-Holder Editing: AO Step k Dapat Mengoreksi Matriks (Otomatis Dicatat di Log)"]
    EditAO --> DecisionAO{"Keputusan Application Owner (AO Step k)"}
    DecisionAO -- "Return (Wajib Remarks)" --> CheckReturnAO{"Apakah k > 1?"}
    CheckReturnAO -- "Ya (k > 1)" --> ReturnPrevAO["Status: Returned ke AO Step k-1 (current_step = k-1)"]
    ReturnPrevAO --> ReviewPrevAO{"Tindakan AO Step k-1"}
    ReviewPrevAO -- "Teruskan Ulang (Approve / Resubmit)" --> PendingAO
    ReviewPrevAO -- "Return Lebih Lanjut (Wajib Remarks)" --> CheckReturnAO
    CheckReturnAO -- "Tidak (k == 1)" --> StatusReturn["Status: Returned ke Drafter UAM (current_step = 0)"]
    StatusReturn --> FormMatrix
    DecisionAO -- "Approve" --> CheckLastAO{"Apakah k == N (AO Terakhir — Non-User Aplikasi)?"}
    CheckLastAO -- "Tidak (k < N)" --> NextAO["Naik ke AO Step k+1"]
    NextAO --> PendingAO
    CheckLastAO -- "Ya (k == N)" --> Approved["Status: Approved (Update Baseline Matriks)"]
    Approved --> Handover["Export CSV -> Handover Manual IT Telin"]
    Handover --> End(["Selesai"])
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
    AO1->>UI: Review (+ opsional koreksi matriks AO 1 -> log Revisi Matriks) & Approve (Step 1 -> Step 2)
    UI->>API: POST /uam/requests/{id}/actions (action=APPROVE, matrixUpdates?)
    API->>DB: Update matrix & changeItems (baselineMatrix tetap immutable) + current_step=2, status=Pending + log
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

### 3.3. Flow 3: Siklus End-to-End UAR (Lanjutan UAM → Filter → Alert Jadwal → Review & Activate/Deactivate User → BPO 1..N → Handover IT Telin)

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
    Create --> ReviewItem["Drafter Evaluasi Tiap Item: Pilih Tindak Lanjut UAR (dari API LoV) + Isi Justifikasi + NDE"]
    ReviewItem --> SubmitBPO["Bulk / Partial Submit Item Terpilih ke BPO (Item Status: Pending)"]
    SubmitBPO --> EditBPO["Active-Holder Editing: BPO Step m Dapat Mengoreksi Item & Bulk Action (Otomatis Dicatat di Log)"]
    EditBPO --> ReviewBPO{"Keputusan Business Process Owner (BPO Step m)"}
    ReviewBPO -- "Return (Wajib Remarks)" --> CheckReturnBPO{"Apakah m > 1?"}
    CheckReturnBPO -- "Ya (m > 1)" --> ItemReturnPrev["Item Status: Returned ke BPO Step m-1 (current_bpo_step = m-1)"]
    ItemReturnPrev --> ReviewPrevBPO{"Tindakan BPO Step m-1 (Bisa Edit Item)"}
    ReviewPrevBPO -- "Teruskan Ulang (Approve)" --> EditBPO
    ReviewPrevBPO -- "Return Lebih Lanjut (Wajib Remarks)" --> CheckReturnBPO
    CheckReturnBPO -- "Tidak (m == 1)" --> ItemReturn["Item Status: Returned ke Drafter UAR (current_bpo_step = 0)"]
    ItemReturn --> ReviewItem
    ReviewBPO -- "Approve" --> CheckLastBPO{"Apakah m == N (BPO Terakhir)?"}
    CheckLastBPO -- "Tidak (m < N)" --> NextBPO["Lanjut ke BPO Step m+1"]
    NextBPO --> EditBPO
    CheckLastBPO -- "Ya (m == N)" --> ItemApproved["Item Status: Approved"]
    ItemApproved --> CheckAll{"Seluruh Item dalam Campaign Approved?"}
    CheckAll -- "Belum" --> EditBPO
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
    BPO1->>UI: Review (+ opsional koreksi item/bulk action BPO 1 -> log Revisi Item UAR) & Approve -> BPO 2
    UI->>API: POST /uar/campaigns/{id}/actions (action=APPROVE, itemIds, itemUpdates?)
    API->>DB: Update revisi item + log Revisi Item UAR (BPO 1) + status=Pending, current_bpo_step=2
    alt Return Berjenjang oleh BPO 2 (m > 1)
        BPO2->>UI: Opsional koreksi item + Return item terpilih + Remarks wajib
        UI->>API: POST /uar/campaigns/{id}/actions (action=RETURN, itemIds, remarks, itemUpdates?)
        API->>DB: Update revisi item (bila ada) + status=Returned, current_bpo_step=1, returned_from_step=2, returned_to_step=1 + log
        Note over BPO1,UI: Item kembali ke BPO 1 (BUKAN langsung ke Drafter UAR); BPO 1 dapat mengedit item aktif
        alt BPO 1 meneruskan kembali ke BPO 2
            BPO1->>UI: Opsional koreksi item + Approve / Teruskan item ke BPO 2
            UI->>API: POST /uar/campaigns/{id}/actions (action=APPROVE, itemIds, itemUpdates?)
            API->>DB: Update revisi item + status=Pending, current_bpo_step=2 + log
        else BPO 1 me-return ke Drafter UAR (m == 1)
            BPO1->>UI: Return + Remarks wajib
            UI->>API: POST /uar/campaigns/{id}/actions (action=RETURN, itemIds, remarks, itemUpdates?)
            API->>DB: Update status=Returned, current_bpo_step=0, returned_from_step=1, returned_to_step=0 + log
            Drafter->>UI: Revisi item & Resubmit ke BPO 1
        end
    else Final Approve oleh BPO N
        BPO2->>UI: Opsional koreksi item + Approve item (Step N)
        UI->>API: POST /uar/campaigns/{id}/actions (action=APPROVE, itemIds, itemUpdates?)
        API->>DB: Validasi BA/Role/NDE + Item -> Approved; jika semua item Approved -> Campaign status=Approved (Read-Only)
    end
    Drafter->>UI: Download CSV (Excel) Laporan UAR Approved
    Drafter->>IT: Handover Laporan UAR Approved & NDE untuk eksekusi manual IT Telin
```

### 3.3B. Flow 3B (di dalam UAR): Penonaktifan / Pengaktifan User Langsung pada Level Aplikasi (*Direct User Activation / Deactivation*)

Use case ini berada di dalam modul **UAR** agar **Drafter UAR** dapat menonaktifkan (`Deactivate`) atau mengaktifkan kembali (`Activate`) akses seorang user secara langsung pada satu aplikasi spesifik **tanpa mengubah atau menghapus `Position` maupun `Role` user tersebut**, melalui persetujuan berjenjang **Business Process Owner (`BPO 1..N`)**.

#### Flowchart — Flow 3B (Direct User Activation / Deactivation di UAR)

```mermaid
flowchart TD
    Start(["Drafter UAR membuka Detail Aplikasi UAR -> Daftar User Aplikasi"]) --> SelectUser["Pilih User Target (Status ACTIVE / INACTIVE di public.iam_user_application_access)"]
    SelectUser --> CreateItem["Ajukan Aksi UAR: DEACTIVATE_APP_USER atau ACTIVATE_APP_USER (Effective Date, Reason)"]
    CreateItem --> Guard["Validasi Isolasi: Position (hr_user) & Role (WSO2IS / position_role_matrix) Tetap Utuh"]
    Guard --> SubmitBPO["Submit ke Business Process Owner (BPO Step 1 -> Status: Pending)"]
    SubmitBPO --> DecisionBPO{"Keputusan Business Process Owner (BPO Step m)"}
    DecisionBPO -- "Return (Wajib Remarks)" --> ReturnStepB{"Apakah m > 1?"}
    ReturnStepB -- "Ya (m > 1)" --> PrevBPOB["Status: Returned ke BPO Step m-1 (mundur 1 tahap)"]
    PrevBPOB --> DecisionBPO
    ReturnStepB -- "Tidak (m == 1)" --> Returned["Status: Returned ke Drafter UAR (step = 0)"]
    Returned --> CreateItem
    DecisionBPO -- "Approve" --> CheckLast{"Apakah m == N (BPO Terakhir)?"}
    CheckLast -- "Tidak (m < N)" --> NextBPO["Lanjut ke BPO Step m+1"]
    NextBPO --> DecisionBPO
    CheckLast -- "Ya (m == N)" --> Approved["Status: Approved (Final)"]
    Approved --> Handover["Handover Manual ke Tim IT Telin (Laporan UAR Approved + Target User & Client ID)"]
    Handover --> ManualExec["IT Telin Update public.iam_user_application_access (is_enabled = false/true) + Catat user_application_status_logs"]
    ManualExec --> Intact["Hasil: Status User pada Aplikasi A Diperbarui; Position & Role Tetap Utuh"]
    Intact --> End(["Selesai"])
```

#### State Transition Status User per Aplikasi (`User ↔ Application` pada UAR)

```mermaid
stateDiagram-v2
    [*] --> ACTIVE : Mapping awal (iam_user_application_access.is_enabled = true)
    ACTIVE --> DEACTIVATION_PENDING : Drafter UAR submit DEACTIVATE_APP_USER (Role & Position utuh)
    DEACTIVATION_PENDING --> ACTIVE : BPO Return / Batal
    DEACTIVATION_PENDING --> INACTIVE : BPO 1..N Final Approved + Eksekusi Manual IT Telin (is_enabled = false)
    INACTIVE --> ACTIVATION_PENDING : Drafter UAR submit ACTIVATE_APP_USER
    ACTIVATION_PENDING --> INACTIVE : BPO Return / Batal
    ACTIVATION_PENDING --> ACTIVE : BPO 1..N Final Approved + Eksekusi Manual IT Telin (is_enabled = true)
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

*Catatan UAR & Active-Holder Editing:* Pada UAR, transisi status & `current_bpo_step` terjadi pada **level item (`uar_review_item`)** secara individual/bulk, sedangkan status level campaign (`uar_campaign`) dihitung secara agregat (`Approved` jika semua item `Approved`, `Returned` jika minimal satu item `Returned`, `Pending` jika minimal satu item `Pending`, selain itu `Draft`). Pemegang giliran aktif (`Drafter UAR` di step `0` saat `Draft`/`Returned`, atau `BPO k` di step `k` saat `Pending`/`Returned`) dapat mengedit item & *bulk action* secara langsung (otomatis tercatat sebagai `Revisi Item UAR`), sementara aktor non-pemegang step dan status `Approved` bersifat *read-only*.

---

### 4.2. Matrix Interaksi Antar Modul IAM-Telin

| Modul Sumber | Modul Tujuan | Jenis Interaksi / Kontrak Data |
| :--- | :--- | :--- |
| **Sidebar Dropdown (`UAM & UAR`)** | Executive Summary, UAM, UAR | Menyediakan navigasi terpadu yang otomatis *expanded* dan menyorot sub-menu aktif saat salah satu rute (`/executive-summary`, `/uam`, `/uar`) dibuka. |
| **Application Detail → Tab `UAM UAR` (`#tab=application-pic`)** | Modul UAM | Menentukan: (1) apakah aplikasi tampil di daftar UAM (FR-03), (2) siapa Drafter UAM & rantai `AO 1..N`, dan (3) jadwal aktif UAM (Quarterly/Monthly) pemicu `<Alert severity="info">` (FR-01, FR-05). |
| **Application Detail → Tab `UAM UAR` (`#tab=application-pic`)** | Modul UAR | Menentukan: (1) apakah aplikasi tampil di daftar UAR (FR-03), (2) siapa Drafter UAR & rantai `BPO 1..N`, dan (3) jadwal aktif UAR (Quarterly/Monthly) pemicu `<Alert severity="info">` (FR-01, FR-05). |
| **Modul UAM** | Modul UAR | Matriks `Position × Role` (`position_role_matrix`), status akses langsung user-aplikasi (`public.iam_user_application_access` → `ACTIVE`/`INACTIVE`), dan tiket UAM `Approved` menjadi baseline perbandingan kepatuhan akses saat Drafter UAR melakukan *Populate* dan evaluasi item. |
| **Modul UAM & Modul UAR** | **Executive Summary** | Menyediakan statistik real-time jumlah pengajuan, antrean persetujuan AO/BPO, status `Draft`/`Returned`/`Approved`, kepatuhan jadwal (belum dibuat / overdue), tipe periode (`Quarterly` / `Monthly`) per aplikasi, serta breakdown per aplikasi. |
| **Modul UAM & Modul UAR (`Approved`)** | **Tim IT Telin (Eksternal / Manual)** | Laporan hasil akhir (CSV/Excel, rincian rekomendasi, instruksi penonaktifan/pengaktifan user aplikasi pada `iam_user_application_access`, riwayat approval, NDE) diserahkan untuk eksekusi manual perubahan hak akses di aplikasi target. |
