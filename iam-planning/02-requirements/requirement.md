# Functional Requirement Specification (Menu-Driven FRS) & Analisa Rekonsiliasi ERD — IAM-Telin

> **Deliverable 2 (Menu-Driven FRS & Database Reconciliation)** — Proyek **IAM-Telin** (WSO2 Identity Server v7.3.x).
> Seluruh kebutuhan fungsional pada dokumen ini diturunkan secara sistematis dari setiap **Menu** aplikasi dan diselaraskan dengan [uam-uar-analysis.md](../01-analysis/uam-uar-analysis.md) serta file database eksisting tim [shared_added_table.sql](../database/existing/shared_added_table.sql).
>
> **Konteks Domain Wajib:** `AO` = **Application Owner**, `BPO` = **Business Process Owner**, batas workflow = **`Approved`** (eksekusi perubahan akses dilakukan manual oleh tim **IT Telin**), SoD Mutual Exclusion pada PIC, dan alur **Return berjenjang (`step - 1`)**.

---

## Bagian A — Functional Requirement Specification (FRS) Berbasis Turunan Menu

### Menu 1: Application Detail → Tab `UAM UAR`
- **(a) Nama & Lokasi Menu:** Tab **`UAM UAR`** pada halaman *Application Detail* (`/t/carbon.super/console/applications/:id#tab=application-pic`, komponen `features/admin.applications.v1/components/settings/application-pic.tsx`).
- **(b) Fungsi Menu:** Pusat konfigurasi tata kelola akses (*governance setup*) tingkat aplikasi untuk menetapkan penanggung jawab (**Drafter UAM**, rantai **Application Owner `AO 1..N`**, **Drafter UAR**, rantai **Business Process Owner `BPO 1..N`**), mengatur tipe periode jadwal (**Set Waktu**: `Quarterly` atau `Monthly` saja) secara terpisah untuk UAM dan UAR, serta merekam jejak perubahan konfigurasi PIC & tipe periode.
- **(c) Harapan (Expected Outcome):**
  - Setiap aplikasi memiliki struktur penanggung jawab yang bebas konflik kepentingan (*Segregation of Duties*: Drafter tidak pernah bisa menyetujui pengajuannya sendiri, dan tidak ada approver duplikat).
  - Jadwal review UAM dan UAR terukur secara independen per aplikasi sehingga sistem dapat menyaring daftar aplikasi yang siap pakai dan memicu notifikasi otomatis saat periode aktif berjalan.
  - Seluruh perubahan PIC dan jadwal tercatat persisten dan dapat diaudit.
- **(d) Turunan Functional Requirements (FRS):**

#### `FRS-M1-01`: Konfigurasi PIC Aplikasi Independen (Jalur UAM & Jalur UAR)
- **Aturan Bisnis:**
  1. Jalur **UAM** (1 **Drafter UAM** + urutan sekuensial `AO 1..N`, minimal 1 AO) dan jalur **UAR** (1 **Drafter UAR** + urutan sekuensial `BPO 1..N`, minimal 1 BPO) dapat dikonfigurasi secara independen pada suatu aplikasi.
  2. Seluruh user yang dipilih wajib merupakan user valid WSO2IS SCIM2 (`/scim2/Users`, bukan ID placeholder `demo-*`).
  3. Admin dapat menyisipkan step (`+`), menghapus step (`×`, minimal tersisa 1 step jika jalur aktif), dan menggeser urutan step (`← Geser kiri` / `Geser kanan →`).
  4. Identifier internal `#tab=application-pic`, `data-componentid="application-pic"`, dan `picStorageKey` wajib dijaga selama masa transisi menuju backend API.
- **Acceptance Criteria:**
  - [ ] Admin dapat mengonfigurasi jalur UAM saja, UAR saja, atau keduanya pada satu aplikasi.
  - [ ] Sistem menolak user kosong atau legacy ID `demo-*`.

#### `FRS-M1-02`: Validasi Mutual Exclusion (Segregation of Duties) Dua Arah pada PIC
- **Aturan Bisnis:**
  1. **Jalur UAM ($\text{Drafter UAM} \cap \{\text{AO}_1, \dots, \text{AO}_N\} = \varnothing$):**
     - Jika User A dipilih sebagai **Drafter UAM**, maka User A **tidak boleh muncul / tidak dapat dipilih** pada seluruh dropdown **Application Owner (`AO 1..N`)**.
     - **Sebaliknya:** jika User A sudah dipilih pada salah satu step **AO**, maka User A **tidak boleh muncul** pada dropdown **Drafter UAM** dan **tidak boleh dipilih ganda** pada step AO lainnya (`∀i ≠ j : AO_i ≠ AO_j`).
  2. **Jalur UAR ($\text{Drafter UAR} \cap \{\text{BPO}_1, \dots, \text{BPO}_N\} = \varnothing$):**
     - Jika User B dipilih sebagai **Drafter UAR**, maka User B **tidak boleh muncul / tidak dapat dipilih** pada seluruh dropdown **Business Process Owner (`BPO 1..N`)**.
     - **Sebaliknya:** jika User B sudah dipilih pada salah satu step **BPO**, maka User B **tidak boleh muncul** pada dropdown **Drafter UAR** dan **tidak boleh dipilih ganda** pada step BPO lainnya (`∀i ≠ j : BPO_i ≠ BPO_j`).
  3. **Pertahanan Berlapis (*Defense-in-Depth*):** Diterapkan sekaligus pada **UI Picker** (`excludeUserIds` menyembunyikan user yang sudah terpakai pada jalur terkait), **Validasi Backend API** (`422 Unprocessable Entity` / `400 Bad Request`), dan **Constraint Database** (`UNIQUE (pic_config_id, workflow_type, approver_user_id)` pada `pic_approval_steps`).
- **Acceptance Criteria:**
  - [ ] Memilih User A sebagai Drafter UAM langsung menghilangkan User A dari hasil pencarian seluruh dropdown AO `1..N`.
  - [ ] Memilih User A pada AO 1 langsung menghilangkan User A dari dropdown Drafter UAM dan seluruh dropdown AO `2..N`.
  - [ ] Aturan simetris 100% berlaku untuk Drafter UAR ↔ BPO `1..N` dan antar step BPO.
  - [ ] Pengiriman payload langsung ke API yang melanggar SoD ditolak dengan HTTP `400`/`422`.

#### `FRS-M1-03`: Pengaturan Tipe Periode (`Set Waktu`) Terpisah untuk UAM & UAR *(sebelumnya FR-01)*
- **Aturan Bisnis:**
  1. Masing-masing panel **UAM** dan **UAR** di Tab `UAM UAR` memiliki **satu kontrol pemilih Tipe Periode** independen: **`QUARTERLY`** (Quartal) atau **`MONTHLY`** (Bulanan).
  2. **Tidak ada input pemilihan kuartal spesifik (`Q1–Q4`) maupun bulan spesifik (`Januari–Desember`).** Penentuan periode aktif dilakukan otomatis oleh sistem dari tanggal kalender berjalan (`Asia/Jakarta`).
  3. Saat mode *read-only* (`!canUpdate`), tipe periode tampil tidak dapat diedit namun terbaca jelas.
- **Acceptance Criteria:**
  - [x] Admin dapat mengatur `uamPeriodType = MONTHLY` dan `uarPeriodType = QUARTERLY` secara independen pada aplikasi yang sama.
  - [x] Tidak ada dropdown/selector pilihan kuartal (`Q1–Q4`) maupun bulan (`Jan–Des`) di Tab `UAM UAR`.

#### `FRS-M1-04`: Riwayat Perubahan Konfigurasi PIC & Jadwal
- **Aturan Bisnis:** Setiap penyimpanan perubahan PIC maupun *Set Waktu* menghasilkan entri immutable pada `pic_config_audit_logs` (sebelumnya `PICChange[]`) berisi `old_snapshot`, `new_snapshot`, pelaku, dan waktu WIB, serta menggunakan *optimistic locking* (`version`).
- **Acceptance Criteria:**
  - [ ] Tabel *"Riwayat perubahan"* menampilkan histori perubahan Drafter, urutan AO/BPO, dan jadwal dalam format WIB.

---

### Menu 2: Sidebar Navigation (`UAM & UAR` Dropdown Group)
- **(a) Nama & Lokasi Menu:** Grup Dropdown **`UAM & UAR`** pada panel navigasi kiri WSO2 Console (`apps/console/src/layouts/dashboard-layout.tsx` & `apps/console/src/configs/routes.tsx`).
- **(b) Fungsi Menu:** Mengelompokkan seluruh halaman tata kelola akses IAM-Telin (**Executive Summary**, **UAM**, **UAR**) ke dalam satu menu induk *collapsible* agar sidebar Console tetap ringkas dan terstruktur.
- **(c) Harapan (Expected Outcome):** Pengguna dapat berpindah antar-modul tata kelola dengan mudah, dan dropdown otomatis terbuka serta menyorot sub-menu aktif saat halaman dibuka langsung maupun lewat navigasi.
- **(d) Turunan Functional Requirements (FRS):**

#### `FRS-M2-01`: Pengelompokan Dropdown Navigasi `UAM & UAR` *(sebelumnya FR-02 — Status: Implemented)*
- **Aturan Bisnis:**
  1. Menu induk **`UAM & UAR`** (`id: "uam-uar-governance"`) memuat 3 sub-menu terurut: `Executive Summary` (`/executive-summary`), `UAM` (`/uam`), dan `UAR` (`/uar`).
  2. Menggunakan komponen native Oxygen UI `CollapsibleNavbarItem` tanpa mengubah URL route maupun *route protection*.
  3. Otomatis *expanded* dan menandai sub-menu aktif saat salah satu dari ketiga rute dibuka.
- **Acceptance Criteria:**
  - [x] Grup dropdown `UAM & UAR` tampil di sidebar kiri dan auto-expand saat `/executive-summary`, `/uam`, atau `/uar` aktif.

---

### Menu 3: Menu `User Access Management (UAM)`
- **(a) Nama & Lokasi Menu:** **`UAM & UAR` → `UAM`** (`/t/carbon.super/console/uam`, halaman `apps/console/src/pages/uam/`).
- **(b) Fungsi Menu:** Mengelola dua model tata kelola akses per aplikasi secara berdampingan (*Dual Access Mapping Model*): (1) **Matriks X-Y `Position × Role`** & pengajuan perubahan role, serta (2) **Pemetaan Langsung `User ↔ Application`** untuk penonaktifan/pengaktifan user pada level aplikasi tanpa mengubah jabatan maupun role — seluruhnya melalui persetujuan berjenjang **Application Owner (`AO 1..N`)** hingga **`Approved`** sebagai dasar handover manual ke tim **IT Telin**.
- **(c) Harapan (Expected Outcome):**
  - Hanya aplikasi yang siap (sudah dikonfigurasi UAM) yang tampil sehingga bebas dari data kosong/tidak terkelola.
  - Drafter segera mengetahui bila periode aktif belum memiliki pengajuan melalui alert informatif.
  - Setiap revisi saat review mengalir tertib satu tingkat mundur (**Return berjenjang**) sehingga kontrol kualitas antar-tingkat AO tetap terjaga.
  - Penonaktifan user di satu aplikasi berjalan aman tanpa merusak jabatan (`hr_user`) maupun role (`position_role_matrix`/WSO2IS).
- **(d) Turunan Functional Requirements (FRS):**

#### `FRS-M3-01`: Filter Visibilitas Daftar Aplikasi Terkonfigurasi UAM *(sebelumnya FR-03)*
- **Aturan Bisnis:** Daftar aplikasi di halaman UAM **hanya menampilkan aplikasi** yang sudah memiliki konfigurasi UAM lengkap pada Tab `UAM UAR` (`drafter_uam_user_id` valid + minimal 1 step `AO` + jadwal UAM aktif). Aplikasi tanpa konfigurasi UAM disembunyikan.
- **Acceptance Criteria:**
  - [ ] Aplikasi baru WSO2IS tanpa konfigurasi UAM di Tab `UAM UAR` tidak muncul pada daftar aplikasi UAM.
  - [ ] Aplikasi yang hanya dikonfigurasi UAR tidak muncul pada daftar aplikasi UAM.

#### `FRS-M3-02`: Notifikasi `<Alert severity="info">` Berbasis Periode Kalender Berjalan UAM *(sebelumnya FR-05)*
- **Aturan Bisnis:** Pada halaman detail aplikasi UAM, sistem menghitung periode aktif secara otomatis dari tanggal berjalan sistem (*current date*, zona waktu `Asia/Jakarta`) berdasarkan `uam_period_type`:
  - Jika `uam_period_type = QUARTERLY`: mengecek apakah sudah ada `uam_request` pada **kuartal berjalan saat ini** (`Q1`/`Q2`/`Q3`/`Q4` pada tahun berjalan).
  - Jika `uam_period_type = MONTHLY`: mengecek apakah sudah ada `uam_request` pada **bulan berjalan saat ini** (`YYYY-MM`).
  - Jika belum ada pengajuan pada periode berjalan tersebut, tampilkan `<Alert severity="info">` di bagian atas detail aplikasi. Alert hilang otomatis begitu pengajuan periode berjalan dibuat.
- **Acceptance Criteria:**
  - [x] `<Alert severity="info">` tampil untuk mode `QUARTERLY` maupun `MONTHLY` bila belum ada tiket UAM pada periode kalender berjalan, dan otomatis hilang setelah tiket dibuat.

#### `FRS-M3-03`: Tabel Matriks X-Y Boolean (`Position` × `Role`) pada Detail Aplikasi UAM *(sebelumnya FR-04)*
- **Aturan Bisnis:** Menampilkan **Tabel Matriks X-Y RBAC** dengan sumbu Y (baris) = `Position` dari `public.hr_user` / `position_role_matrix` (beserta badge metadata *read-only* `userCount` per Position) dan sumbu X (kolom) = Application Roles resmi dari WSO2IS (`useGetApplication` + `useGetRolesList`). Setiap sel matriks adalah **status boolean (`Granted` / `Not Granted`)** yang diatur melalui kontrol **Checkbox** (bukan stepper angka `- / +`):
  1. Centang sel yang sebelumnya tidak tercentang menghasilkan item perubahan **`GRANT`** (`Ditambahkan`).
  2. Hapus centang sel yang sebelumnya tercentang menghasilkan item perubahan **`REVOKE`** (`Dicabut`).
  3. Sel yang tidak berubah tetap berstatus `UNCHANGED`; saat tiket masuk ke **AO `1..N`**, sistem menyorot perubahan `Ditambahkan` / `Dicabut` terhadap baseline dan mendukung ekspor CSV aman (*CSV-injection sanitized*).
- **Acceptance Criteria:**
  - [x] Detail aplikasi UAM menampilkan Matriks X-Y boolean dengan Checkbox, badge *read-only* jumlah user pada kolom Position, indikator diff `Ditambahkan` / `Dicabut` untuk review AO `1..N`, dan fitur unduh CSV.

#### `FRS-M3-04`: Direct `User ↔ Application` Mapping & Direct User Deactivation *(sebelumnya FR-06)*
- **Aturan Bisnis:**
  1. Detail aplikasi UAM menyediakan section/tab **Daftar User Aplikasi** berbasis tabel eksisting `public.iam_user_application_access` (`user_id`, `client_id`, `is_enabled`) lengkap dengan status `ACTIVE` / `INACTIVE`, jabatan, dan role user saat ini.
  2. Drafter UAM dapat mengajukan tiket bertipe `USER_APP_STATUS_CHANGE` (`item_type = 'USER_APP_STATUS'`, `change_action = 'DEACTIVATE_APP_USER' | 'ACTIVATE_APP_USER'`, `effective_date`, `reason`).
  3. **Isolasi Total `Position` & `Role`:** Pada item `USER_APP_STATUS`, kolom `position_code` dan `wso2_role_id` **wajib `NULL`** (dijaga database `CHECK` constraint). Menonaktifkan user di Aplikasi A **tidak boleh mengubah/menghapus** `public.hr_user`, `public.position_group_mapping`, `position_role_matrix`, Role WSO2IS, maupun status user di Aplikasi B.
- **Acceptance Criteria:**
  - [ ] Menonaktifkan user di Aplikasi A hanya memproses pasangan `(user_id, client_id)` Aplikasi A (`is_enabled = false`) dan mencatat `user_application_status_logs`, sementara `Position`, `Role`, dan akses di aplikasi lain tetap 100% utuh.

#### `FRS-M3-05`: Workflow Pengajuan, Approval Berjenjang `AO 1..N`, Return Berjenjang & Handover IT Telin
- **Aturan Bisnis:**
  1. **Alur Maju (Forward Approval):** `Draft (step 0)` → Drafter `SUBMIT` → `Pending (step 1: AO 1)` → `AO k APPROVE` → naik ke `step k + 1` → hingga `AO N APPROVE` → **`Approved` (Final)**.
  2. **Alur Return Berjenjang (*Step-by-Step Return*):**
     - Aksi `RETURN` **wajib menyertakan `remarks`** dan **tidak langsung melompat ke Drafter**.
     - Jika `current_step_order > 1` (misal di **`AO 2`**): aksi `RETURN` mengubah status menjadi **`Returned`**, menurunkan `current_step_order = current_step_order - 1` (**kembali ke `AO 1`**), serta mencatat `returned_from_step = 2` dan `returned_to_step = 1` pada tiket & `uam_approval_logs`.
     - Pada posisi `Returned` di **`AO 1`**, `AO 1` dapat meninjau catatan `AO 2`, lalu memilih: (a) **Teruskan kembali ke `AO 2`** (`APPROVE` / `RESUBMIT`, `status = Pending`, `current_step_order = 2`), atau (b) **Return lebih lanjut ke `Drafter UAM`** (`RETURN` + remarks wajib, `current_step_order = 0`, `returned_from_step = 1`, `returned_to_step = 0`).
     - Jika `current_step_order == 1` (`AO 1` melakukan `RETURN`): tiket kembali ke **`Drafter UAM` (`current_step_order = 0`)** untuk direvisi dan diajukan ulang (`RESUBMIT` ke `AO 1`).
  3. **Handover Manual IT Telin:** Setelah **`Approved`**, tiket tidak dieksekusi otomatis; laporan hasil akhir diekspor untuk eksekusi manual oleh tim IT Telin.
- **Acceptance Criteria:**
  - [ ] Return oleh `AO 2` memindahkan tiket ke inbox `AO 1` (`current_step_order = 1`, `returned_from_step = 2`, `returned_to_step = 1`), bukan langsung ke Drafter UAM.
  - [ ] Return oleh `AO 1` memindahkan tiket ke Drafter UAM (`current_step_order = 0`, `returned_from_step = 1`, `returned_to_step = 0`).
  - [ ] Return tanpa `remarks` ditolak di UI maupun API.

---

### Menu 4: Menu `User Access Review (UAR)`
- **(a) Nama & Lokasi Menu:** **`UAM & UAR` → `UAR`** (`/t/carbon.super/console/uar`, halaman `apps/console/src/pages/uar/`).
- **(b) Fungsi Menu:** Melaksanakan sertifikasi dan audit berkala (lanjutan dari baseline UAM) terhadap seluruh hak akses user per aplikasi untuk memastikan prinsip *Least Privilege*, kepatuhan matriks UAM, deteksi akun pensiun/mutasi/dormant, dan persetujuan berjenjang **Business Process Owner (`BPO 1..N`)** sebagai dasar eksekusi manual tim IT Telin.
- **(c) Harapan (Expected Outcome):**
  - Hanya aplikasi yang telah dikonfigurasi UAR yang muncul di daftar aplikasi UAR.
  - Baseline review selalu akurat karena memadukan hasil UAM (`position_role_matrix`), data HR (`hr_user`), status akses langsung (`iam_user_application_access` → `app_access_status`), dan Role WSO2IS.
  - Pengembalian (*Return*) item bermasalah berjalan berjenjang per tingkat BPO tanpa menghambat item lain yang sudah sah (*partial item workflow*).
- **(d) Turunan Functional Requirements (FRS):**

#### `FRS-M4-01`: Filter Visibilitas Daftar Aplikasi Terkonfigurasi UAR *(sebelumnya FR-03)*
- **Aturan Bisnis:** Daftar aplikasi di halaman UAR **hanya menampilkan aplikasi** yang sudah memiliki konfigurasi UAR lengkap di Tab `UAM UAR` (`drafter_uar_user_id` valid + minimal 1 step `BPO` + jadwal UAR aktif).
- **Acceptance Criteria:**
  - [ ] Aplikasi tanpa konfigurasi UAR di Tab `UAM UAR` tidak muncul pada daftar aplikasi UAR.

#### `FRS-M4-02`: Notifikasi `<Alert severity="info">` Berbasis Periode Kalender Berjalan UAR *(sebelumnya FR-05)*
- **Aturan Bisnis:** Pada halaman detail aplikasi UAR, sistem menghitung periode aktif otomatis dari tanggal berjalan sistem (`Asia/Jakarta`) berdasarkan `uar_period_type`: kuartal berjalan (`Q1..Q4` + tahun berjalan) untuk `QUARTERLY` atau bulan berjalan (`YYYY-MM`) untuk `MONTHLY`. Jika belum ada satu pun `uar_campaign` pada periode berjalan tersebut, tampilkan `<Alert severity="info">` di bagian atas detail aplikasi. Alert otomatis hilang setelah campaign periode berjalan dibuat.
- **Acceptance Criteria:**
  - [x] `<Alert severity="info">` muncul saat belum ada campaign UAR pada periode kalender berjalan (`QUARTERLY` maupun `MONTHLY`) dan hilang setelah campaign dibuat.

#### `FRS-M4-03`: Inisiasi Campaign & Populate Baseline Lanjutan dari UAM
- **Aturan Bisnis:** Drafter UAR membuat campaign (`name`, `review_year`, `review_period`, `due_date`, `nde_number`) dan menjalankan *Populate* yang menarik gabungan data: baseline UAM (`position_role_matrix` & `baseline_uam_request_id`), `public.hr_user` (`nik`, `position_code`, `position_effective_date`, `retirement_date`), `public.iam_user_application_access` (mengisi `app_access_status = 'ACTIVE' | 'INACTIVE'`), dan WSO2IS Roles (`/scim2/v2/Roles`).
- **Acceptance Criteria:**
  - [ ] Item hasil *Populate* menampilkan `app_access_status = 'INACTIVE'` untuk user yang sebelumnya dinonaktifkan via `FRS-M3-04` sementara `Position` & `Role` tetap terbaca utuh.

#### `FRS-M4-04`: Review 12 Rekomendasi, Approval Berjenjang `BPO 1..N`, Return Berjenjang & Handover IT Telin
- **Aturan Bisnis:**
  1. Drafter UAR memilih salah satu dari **12 rekomendasi** (`Retain`, `Revoke`, `Modify`, `User active`, `OK according to assignment`, `Delete due to retirement`, `Delete for not logging in > 90 days`, `Delete because it does not match UAM`, `Role modification`, `Delete role`, `Delete due to mutation and/or promotion`, `Request exception`), mengisi **justifikasi wajib**, komentar, serta nomor NDE, lalu melakukan *bulk/partial* `SUBMIT` ke **BPO Step 1**.
  2. **Alur Maju (Forward Approval per Item):** `Draft (step 0)` → `Pending (step 1: BPO 1)` → `BPO m APPROVE` → `step m + 1` → hingga `BPO N APPROVE` → item **`Approved`**. Status campaign dihitung agregat (`Approved` bila seluruh item `Approved`).
  3. **Alur Return Berjenjang per Item (`BPO N → BPO (N-1) → ... → BPO 1 → Drafter UAR`):**
     - Aksi `RETURN` atas subset `itemIds[]` **wajib menyertakan `remarks`**.
     - Jika `current_bpo_step > 1` (misal **`BPO 2`** me-return item terpilih): item berubah ke status **`Returned`**, `current_bpo_step` turun menjadi `current_bpo_step - 1` (**kembali ke `BPO 1`**), serta `returned_from_step = 2` dan `returned_to_step = 1` dicatat pada `uar_review_item` dan `uar_approval_logs`.
     - Pada posisi `Returned` di **`BPO 1`**, `BPO 1` dapat meninjau catatan `BPO 2` dan meneruskan kembali ke `BPO 2` (`APPROVE`) atau me-return lebih lanjut ke **`Drafter UAR`** (`current_bpo_step = 0`, `returned_from_step = 1`, `returned_to_step = 0`).
     - Jika `current_bpo_step == 1` (`BPO 1` melakukan `RETURN`): item kembali ke **`Drafter UAR` (`current_bpo_step = 0`)** untuk diperbaiki rekomendasi/justifikasinya dan di-`RESUBMIT` ke `BPO 1`.
  4. **Handover Manual IT Telin:** Setelah seluruh item dan campaign berstatus **`Approved`**, laporan CSV/Excel (beserta rekomendasi, `app_access_status`, NDE, dan riwayat approval) diekspor untuk eksekusi manual tim IT Telin.
- **Acceptance Criteria:**
  - [ ] Return item oleh `BPO 2` hanya mengembalikan item terpilih ke `BPO 1` (`current_bpo_step = 1`, `returned_from_step = 2`, `returned_to_step = 1`), tidak melompat ke Drafter UAR.
  - [ ] Return item oleh `BPO 1` mengembalikan item terpilih ke Drafter UAR (`current_bpo_step = 0`, `returned_from_step = 1`, `returned_to_step = 0`).
  - [ ] Campaign berstatus `Approved` baru tercapai setelah seluruh item disetujui `BPO N`.

---

### Menu 5: Menu `Executive Summary`
- **(a) Nama & Lokasi Menu:** **`UAM & UAR` → `Executive Summary`** (`/t/carbon.super/console/executive-summary`, halaman `apps/console/src/pages/executive-summary/`).
- **(b) Fungsi Menu:** Menyediakan dashboard pemantauan eksekutif terpusat untuk memantau KPI lintas aplikasi pada proses UAM dan UAR, antrean persetujuan AO/BPO, status kepatuhan jadwal aktif & keterlambatan (*overdue*), serta akses cepat laporan handover IT Telin.
- **(c) Harapan (Expected Outcome):** Manajemen, Drafter, AO, dan BPO memperoleh visibilitas real-time atas seluruh beban kerja, bottleneck return berjenjang, dan status penyelesaian tanpa harus membuka aplikasi satu per satu.
- **(d) Turunan Functional Requirements (FRS):**

#### `FRS-M5-01`: Monitoring KPI Agregat UAM & UAR Lintas Aplikasi
- **Aturan Bisnis:** Menampilkan 8 widget metrik berdasarkan identitas sesi login (`/scim2/Me`): *Pengajuan UAM Saya*, *Persetujuan UAM*, *Pengajuan UAR Saya*, *Persetujuan UAR*, *Draft*, *Returned* (termasuk yang sedang tertahan di step AO/BPO sebelumnya akibat return berjenjang), *Approved*, dan *Overdue*.
- **Acceptance Criteria:**
  - [ ] Mengklik tiap widget membuka dialog/daftar detail tiket yang sesuai dengan kategori dan peran user login.

#### `FRS-M5-02`: Tracking Periode Aktif, Overdue & Breakdown per Aplikasi
- **Aturan Bisnis:** Menampilkan kartu *"My Application Account"* dengan ringkasan jumlah tiket UAM/UAR, jumlah antrean persetujuan, status periode kalender berjalan (*Belum Diajukan* vs *Sudah Diajukan* sesuai `uam_period_type` & `uar_period_type` pada `application_pic_config`), dan indikator *overdue* (`due_date < CURRENT_DATE` dan `status <> 'Approved'`).
- **Acceptance Criteria:**
  - [ ] Aplikasi yang belum memiliki request pada periode aktif (Quarterly/Monthly) terdeteksi konsisten dengan `<Alert severity="info">` di UAM/UAR.

#### `FRS-M5-03`: Personalisasi Widget & Ekspor Laporan Handover IT Telin
- **Aturan Bisnis:** Pengguna dapat mengatur visibilitas widget melalui dialog *"Personalize My Stats"* serta mengekspor ringkasan status UAM/UAR (`Approved` / lintas status) ke format CSV yang aman terhadap CSV injection sebagai pelengkap dokumentasi audit & handover tim IT Telin.
- **Acceptance Criteria:**
  - [ ] Toggle personalisasi menyembunyikan/menampilkan widget dan tombol *Reset* mengembalikan seluruh widget.

---

## Bagian B — Analisa Rekonsiliasi Database, ERD & Data Dictionary

### 2.1. Audit File Existing: `iam-planning/database/existing/shared_added_table.sql`

Inspeksi langsung terhadap [shared_added_table.sql](../database/existing/shared_added_table.sql) (file ini **TIDAK DIUBAH**) menemukan **6 tabel eksisting** pada skema `public` PostgreSQL yang dimanfaatkan ulang secara penuh:

| No | Tabel Existing (`public.*`) | Primary Key | Kolom Kunci & Constraints / Triggers | Pemanfaatan Ulang (*Reuse*) pada UAM & UAR |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `public.hr_user` | `id` (`int8` identity) + `UNIQUE (nik)` | `nik`, `employee_name`, `email`, `supervisor_nik`, `job_roles`, `position_code`, `position_short_name`, `position_long_name`, `position_band`, `position_effective_date`, `unit_short_name`, `unit_long_name`, `division_short_name`, `division_long_name`, `retirement_date`, `year`, `month`; Trigger `trg_prepare_hr_user`. | **Master Karyawan & Position (Sumbu Y Matriks UAM & Enrichment UAR):** Sumber resmi `position_code`, nama jabatan, unit/divisi, deteksi pensiun (`retirement_date`), dan mutasi/promosi (`position_effective_date`). |
| 2 | `public.hr_entra_user_mapping` | `nik` (`text`) + `UNIQUE (entra_user_id)` | `nik` ↔ `entra_user_id` (`uuid`). | **Identity Bridge:** Menghubungkan `nik` pada `hr_user` dengan `entra_user_id` (identitas Entra ID & WSO2IS). |
| 3 | `public.hr_entra_sync_job` | `job_id` (`int8` identity) | `nik`, `operation` (`CREATE_USER`/`UPDATE_ATTRIBUTES`), `attributes` (`jsonb`), `status`, `claim_token`, `lease_until`. | **Operational Sync Pipeline (Read-Only Context):** Menjaga sinkronisasi atribut HR → Entra ID tetap mutakhir. |
| 4 | `public.iam_user_application_access` | `(user_id, client_id)` | `user_id` (`text`), `client_id` (`text`), `is_enabled` (`bool`), `remarks`, `updated_at`. | **Direct `User ↔ Application` Switch (`FRS-M3-04` + UAR):** Sumber kebenaran live untuk status keaktifan user per aplikasi (`is_enabled = true/false`) terpisah total dari `Position` & `Role`, sekaligus sumber `app_access_status` pada UAR. |
| 5 | `public.position_group_mapping` | `id` (`int8` identity) + `UNIQUE (position_code, group_id)` | `position_code`, `group_id`, `is_active`; Partial Unique Index `uq_position_one_active_group`; Triggers `trg_prepare_position_group_mapping` & `trg_position_group_mapping_history`. | **Bridge Position → IAM Group:** Sumber relasi eksisting antara `position_code` HRIS dan `group_id` IAM/WSO2IS. |
| 6 | `public.position_group_mapping_history` | `history_id` (`int8` identity) | `mapping_id`, `operation`, `old_data` (`jsonb`), `new_data` (`jsonb`), `changed_at`, `changed_by`. | **Audit Trail Mapping Position-Group:** Jejak historis otomatis dari trigger `position_group_mapping`. |

---

### 2.2. Gap Analysis Database (Existing vs Kebutuhan Terbaru IAM-Telin)

| Area Kebutuhan | Tercover di `shared_added_table.sql`? | Gap & Solusi Desain pada Tabel Baru |
| :--- | :---: | :--- |
| **Konfigurasi PIC + Validasi SoD Mutual Exclusion (`FRS-M1-01`, `FRS-M1-02`)** | Tidak | `application_pic_config`, `pic_approval_steps` (dengan **`UNIQUE (pic_config_id, workflow_type, approver_user_id)`** untuk mencegah duplikat approver antar step + validasi API mencegah irisan Drafter vs AO/BPO), dan `pic_config_audit_logs`. |
| **Set Waktu Terpisah UAM & UAR (`FRS-M1-03`, `FRS-M3-02`, `FRS-M4-02`)** | Tidak | Kolom **`uam_period_type`** & **`uar_period_type`** (`'QUARTERLY' | 'MONTHLY'`) langsung pada **`application_pic_config`** — tanpa kolom `selected_quarter`/`selected_month`/`selected_periods`; periode aktif dihitung otomatis dari tanggal kalender berjalan. |
| **Matriks X-Y `Position × Role` (`FRS-M3-03`)** | Parsial | Tabel **`position_role_matrix`** memetakan `(tenant_domain, wso2_app_id, position_code, wso2_role_id)`. |
| **Direct User-App Deactivation & History (`FRS-M3-04`)** | Parsial (`iam_user_application_access` menyimpan switch live) | Reuse `public.iam_user_application_access` + tabel **`user_application_status_logs`** + `uam_request_items` nullable `position_code`/`wso2_role_id` dengan `CHECK` isolasi. |
| **Hierarchical Return Tracking `step - 1` (`FRS-M3-05`, `FRS-M4-04`)** | Tidak | Kolom **`returned_from_step`** & **`returned_to_step`** pada `uam_request`, `uam_approval_logs`, `uar_review_item`, dan `uar_approval_logs` (dengan DB `CHECK`: bila `action = 'RETURN'`, maka `returned_from_step >= 1 AND returned_to_step = returned_from_step - 1`). |

---

### 2.3. Diagram ERD Lengkap (WSO2IS API + Existing `shared_added_table.sql` + 11 New Tables)

```mermaid
erDiagram
    %% (A) SUMBER MASTER WSO2IS API
    WSO2_APPLICATION_REF {
        varchar wso2_app_id PK "API: /api/server/v1/applications"
        varchar client_id "Bridge ke iam_user_application_access"
        varchar app_name "Live dari WSO2IS"
    }

    WSO2_USER_REF {
        varchar wso2_user_id PK "API: /scim2/Users"
        varchar user_name "Live dari WSO2IS"
        varchar nik_claim "Bridge ke hr_user.nik"
    }

    WSO2_ROLE_REF {
        varchar wso2_role_id PK "API: /scim2/v2/Roles"
        varchar wso2_app_id FK "audience.value"
        varchar role_name "Sumbu X Matriks UAM"
    }

    WSO2_GROUP_REF {
        varchar group_id PK "API: /scim2/Groups"
        varchar group_name "Bridge ke position_group_mapping"
    }

    %% (B) TABEL EXISTING (shared_added_table.sql)
    HR_USER {
        int8 id PK "EXISTING"
        text nik UK "Nomor Induk Karyawan"
        text employee_name "Nama Karyawan"
        text position_code "Sumbu Y Matriks UAM"
        text position_long_name "Nama Jabatan"
        date position_effective_date "Deteksi Mutasi/Promosi"
        date retirement_date "Deteksi Pensiun"
    }

    HR_ENTRA_USER_MAPPING {
        text nik PK "EXISTING"
        uuid entra_user_id UK "ID User Microsoft Entra"
    }

    HR_ENTRA_SYNC_JOB {
        int8 job_id PK "EXISTING - Outbox Sync"
        text nik "Ref HR_USER.nik"
        text status "PENDING..DONE"
    }

    IAM_USER_APPLICATION_ACCESS {
        text user_id PK "EXISTING - Live Direct Switch"
        text client_id PK "EXISTING - Client ID Aplikasi"
        bool is_enabled "ACTIVE(true) / INACTIVE(false)"
        text remarks "Catatan Status"
        timestamptz updated_at "Waktu Update"
    }

    POSITION_GROUP_MAPPING {
        int8 id PK "EXISTING"
        text position_code "Ref HR_USER.position_code"
        text group_id "Ref WSO2_GROUP_REF"
        bool is_active "1 Active Group per position_code"
    }

    POSITION_GROUP_MAPPING_HISTORY {
        int8 history_id PK "EXISTING - Trigger Audit"
        int8 mapping_id "Ref POSITION_GROUP_MAPPING.id"
        text operation "INSERT / UPDATE / DELETE"
    }

    %% (C) 11 TABEL BARU USULAN (NEW GOVERNANCE TABLES)
    APPLICATION_PIC_CONFIG {
        uuid id PK "NEW"
        varchar tenant_domain "Default carbon.super"
        varchar wso2_app_id "UNIQUE per tenant_domain"
        varchar drafter_uam_user_id "SoD: tidak boleh ada di AO steps"
        varchar drafter_uar_user_id "SoD: tidak boleh ada di BPO steps"
        varchar uam_period_type "QUARTERLY atau MONTHLY (FRS-M1-03)"
        varchar uar_period_type "QUARTERLY atau MONTHLY (FRS-M1-03)"
        int version "Optimistic locking"
    }

    PIC_APPROVAL_STEPS {
        uuid id PK "NEW - FRS-M1-02 SoD"
        uuid pic_config_id FK "Ref APPLICATION_PIC_CONFIG"
        varchar workflow_type "AO atau BPO"
        int step_order "Urutan 1..N (UNIQUE per config+type)"
        varchar approver_user_id "UNIQUE per config+type (SoD)"
    }

    PIC_CONFIG_AUDIT_LOGS {
        uuid id PK "NEW"
        uuid pic_config_id FK "Ref APPLICATION_PIC_CONFIG"
        varchar changed_by_user_id "Pelaku"
        jsonb old_snapshot "PIC + Schedule Lama"
        jsonb new_snapshot "PIC + Schedule Baru"
        timestamptz changed_at "Timestamp"
    }

    POSITION_ROLE_MATRIX {
        uuid id PK "NEW - FRS-M3-03"
        varchar tenant_domain "Tenant"
        varchar wso2_app_id "Ref WSO2_APPLICATION_REF"
        varchar position_code "Ref HR_USER.position_code"
        varchar wso2_role_id "Ref WSO2_ROLE_REF"
        boolean is_active "Boolean Granted(true)/Not Granted(false)"
    }

    UAM_REQUEST {
        uuid id PK "NEW - FRS-M3-05"
        varchar request_code UK "Misal UAM-2026-12-001"
        varchar wso2_app_id "Ref WSO2_APPLICATION_REF"
        uuid pic_config_id FK "Ref APPLICATION_PIC_CONFIG"
        varchar request_type "MATRIX_REVIEW, ACCESS_CHANGE, USER_APP_STATUS_CHANGE"
        varchar review_year "Tahun Periode Aktif"
        varchar review_period "Q1..Q4 atau 01..12"
        varchar status "Draft, Pending, Returned, Approved"
        int current_step_order "0=Drafter, 1..N=AO"
        int total_steps "Total Step AO"
        int returned_from_step "Step AO asal Return (nullable)"
        int returned_to_step "Step tujuan Return = from - 1 (nullable)"
        varchar drafter_user_id "Drafter UAM"
    }

    UAM_REQUEST_ITEMS {
        uuid id PK "NEW - FRS-M3-04"
        uuid uam_request_id FK "Ref UAM_REQUEST"
        varchar item_type "MATRIX_CELL, USER_ROLE_CHANGE, USER_APP_STATUS"
        varchar position_code "NULL wajib untuk USER_APP_STATUS"
        varchar target_user_id "Ref WSO2IS User"
        varchar wso2_role_id "NULL wajib untuk USER_APP_STATUS"
        varchar change_action "GRANT, REVOKE, MODIFY, SNAPSHOT, DEACTIVATE_APP_USER, ACTIVATE_APP_USER"
        date effective_date "Tanggal efektif (FR-06)"
        text reason "Alasan deaktivasi/aktivasi"
    }

    UAM_APPROVAL_LOGS {
        uuid id PK "NEW - Return Berjenjang"
        uuid uam_request_id FK "Ref UAM_REQUEST"
        int step_order "0=Drafter, 1..N=AO pelaksana"
        int returned_from_step "Diisi saat RETURN (k)"
        int returned_to_step "Diisi saat RETURN (k - 1)"
        varchar actor_user_id "Pelaku"
        varchar actor_role "DRAFTER_UAM atau AO"
        varchar action "SAVE_DRAFT, SUBMIT, RESUBMIT, APPROVE, RETURN"
        varchar from_status "Status Lama"
        varchar to_status "Status Baru"
        text remarks "Wajib saat RETURN"
        timestamptz acted_at "Timestamp"
    }

    USER_APPLICATION_STATUS_LOGS {
        uuid id PK "NEW - Audit Direct User-App"
        varchar wso2_app_id "Ref WSO2_APPLICATION_REF"
        varchar client_id "Ref IAM_USER_APPLICATION_ACCESS"
        varchar target_user_id "Ref IAM_USER_APPLICATION_ACCESS"
        uuid uam_request_id FK "Ref UAM_REQUEST Approved"
        varchar previous_status "ACTIVE atau INACTIVE"
        varchar new_status "ACTIVE atau INACTIVE"
        date effective_date "Tanggal efektif"
        text reason "Alasan"
    }

    UAR_CAMPAIGN {
        uuid id PK "NEW"
        varchar campaign_code UK "Misal UAR-2026-Q4-001"
        varchar wso2_app_id "Ref WSO2_APPLICATION_REF"
        uuid pic_config_id FK "Ref APPLICATION_PIC_CONFIG"
        uuid baseline_uam_request_id FK "Opsional Ref UAM Approved"
        varchar review_year "Tahun Periode Aktif"
        varchar review_period "Q1..Q4 atau 01..12"
        varchar nde_number "Referensi NDE"
        varchar status "Draft, Pending, Returned, Approved"
        int total_bpo_steps "Total Step BPO"
        varchar drafter_user_id "Drafter UAR"
    }

    UAR_REVIEW_ITEM {
        uuid id PK "NEW - Return Berjenjang"
        uuid uar_campaign_id FK "Ref UAR_CAMPAIGN"
        varchar target_user_id "Ref WSO2IS User"
        varchar nik_snapshot "Ref HR_USER.nik"
        varchar position_code_snapshot "Posisi Saat Review"
        varchar wso2_role_id "Ref WSO2_ROLE_REF"
        varchar app_access_status "ACTIVE atau INACTIVE"
        varchar recommendation "12 Opsi Rekomendasi UAR"
        varchar status "Draft, Pending, Returned, Approved"
        int current_bpo_step "0=Drafter, 1..N=BPO"
        int returned_from_step "Step BPO asal Return (nullable)"
        int returned_to_step "Step tujuan Return = from - 1 (nullable)"
    }

    UAR_APPROVAL_LOGS {
        uuid id PK "NEW - Return Berjenjang"
        uuid uar_campaign_id FK "Ref UAR_CAMPAIGN"
        uuid uar_review_item_id FK "Opsional Ref Item"
        int step_order "0=Drafter, 1..N=BPO pelaksana"
        int returned_from_step "Diisi saat RETURN (m)"
        int returned_to_step "Diisi saat RETURN (m - 1)"
        varchar actor_user_id "Pelaku"
        varchar actor_role "DRAFTER_UAR atau BPO"
        varchar action "POPULATE, SUBMIT, RESUBMIT, APPROVE, RETURN"
        text remarks "Wajib saat RETURN"
        jsonb affected_item_ids "Daftar UUID Item Bulk"
        timestamptz acted_at "Timestamp"
    }

    HR_USER ||--o| HR_ENTRA_USER_MAPPING : "nik"
    HR_USER ||--o{ HR_ENTRA_SYNC_JOB : "nik"
    HR_USER ||--o{ POSITION_GROUP_MAPPING : "position_code"
    POSITION_GROUP_MAPPING ||--o{ POSITION_GROUP_MAPPING_HISTORY : "mapping_id"
    WSO2_GROUP_REF ||--o{ POSITION_GROUP_MAPPING : "group_id"
    WSO2_USER_REF ||--o{ IAM_USER_APPLICATION_ACCESS : "user_id"
    WSO2_APPLICATION_REF ||--o{ IAM_USER_APPLICATION_ACCESS : "client_id"

    WSO2_APPLICATION_REF ||--o| APPLICATION_PIC_CONFIG : "wso2_app_id"
    WSO2_APPLICATION_REF ||--o{ WSO2_ROLE_REF : "audience"
    WSO2_APPLICATION_REF ||--o{ POSITION_ROLE_MATRIX : "wso2_app_id"
    HR_USER ||--o{ POSITION_ROLE_MATRIX : "position_code"
    WSO2_ROLE_REF ||--o{ POSITION_ROLE_MATRIX : "wso2_role_id"

    APPLICATION_PIC_CONFIG ||--|{ PIC_APPROVAL_STEPS : "AO 1..N & BPO 1..N (SoD)"
    APPLICATION_PIC_CONFIG ||--o{ PIC_CONFIG_AUDIT_LOGS : "riwayat PIC & tipe periode"
    APPLICATION_PIC_CONFIG ||--o{ UAM_REQUEST : "rantai AO"
    APPLICATION_PIC_CONFIG ||--o{ UAR_CAMPAIGN : "rantai BPO"

    UAM_REQUEST ||--|{ UAM_REQUEST_ITEMS : "matriks / role / status user"
    UAM_REQUEST ||--o{ UAM_APPROVAL_LOGS : "riwayat approval & return berjenjang"
    UAM_REQUEST ||--o{ USER_APPLICATION_STATUS_LOGS : "dasar switch status user-app"
    IAM_USER_APPLICATION_ACCESS ||--o{ USER_APPLICATION_STATUS_LOGS : "riwayat switch (user_id, client_id)"
    UAM_REQUEST ||--o{ UAR_CAMPAIGN : "baseline UAM ke UAR"

    UAR_CAMPAIGN ||--o{ UAR_REVIEW_ITEM : "item sertifikasi"
    UAR_CAMPAIGN ||--o{ UAR_APPROVAL_LOGS : "riwayat approval & return berjenjang"
    UAR_REVIEW_ITEM ||--o{ UAR_APPROVAL_LOGS : "jejak per item"
```

---

### 2.4. Katalog Lengkap 18 Tabel, Constraints & Contoh Data (Termasuk Skenario Return Berjenjang)

#### A. 6 Tabel Existing (`shared_added_table.sql`)

##### 1. `public.hr_user` — *[Existing - shared_added_table.sql]*
- **Kegunaan:** Master HRIS (sumber `position_code` sumbu Y Matriks UAM, `retirement_date`, `position_effective_date`).
- **Contoh Data:**

| id | nik | employee_name | email | position_code | position_long_name | unit_long_name | position_effective_date | retirement_date | year | month |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :-: | :-: |
| 101 | 901234 | Andi Pratama | andi.pratama@telin.net | POS-101 | Finance Analyst | Corporate Finance | 2024-03-01 | 2048-08-17 | 2026 | 12 |
| 102 | 901567 | Dina Putri | dina.putri@telin.net | POS-205 | Operations Supervisor | Service Operations | 2026-09-01 | 2045-04-10 | 2026 | 12 |

##### 2. `public.hr_entra_user_mapping` — *[Existing - shared_added_table.sql]*
- **Kegunaan:** Pemetaan 1-to-1 `nik` (HRIS) ↔ `entra_user_id` (Entra ID / WSO2IS).
- **Contoh Data:**

| nik | entra_user_id | created_at | updated_at |
| :--- | :--- | :--- | :--- |
| 901234 | 5f3a1c10-9e42-4b11-a211-889900112233 | 2025-01-10T02:00:00Z | 2026-11-01T03:00:00Z |

##### 3. `public.hr_entra_sync_job` — *[Existing - shared_added_table.sql]*
- **Kegunaan:** Antrean outbox sinkronisasi atribut HR → Entra ID (*read-only context* bagi UAM/UAR).
- **Contoh Data:**

| job_id | nik | operation | attributes | status | attempt_count | completed_at |
| :-: | :--- | :--- | :--- | :--- | :-: | :--- |
| 5001 | 901567 | UPDATE_ATTRIBUTES | `{"jobTitle":"Operations Supervisor"}` | DONE | 1 | 2026-09-01T01:02:11Z |

##### 4. `public.iam_user_application_access` — *[Existing - shared_added_table.sql]*
- **Kegunaan:** Switch live pemetaan langsung **`User ↔ Application`** (`is_enabled = true/false`) untuk `FRS-M3-04` (tanpa mengganggu `Position` & `Role`) dan input `app_access_status` pada UAR.
- **Contoh Data:**

| user_id | client_id | is_enabled | remarks | updated_at |
| :--- | :--- | :-: | :--- | :--- |
| u-wso2-901234 | client-juliet-prod | true | Aktif sesuai UAM Q3 2026 | 2026-09-30T08:00:00Z |
| u-wso2-901567 | client-juliet-prod | false | Dinonaktifkan sesuai UAM-2026-12-002 (Position & Role utuh) | 2026-12-05T07:00:00Z |

##### 5. `public.position_group_mapping` — *[Existing - shared_added_table.sql]*
- **Kegunaan:** Mapping eksisting `position_code` ↔ `group_id` (unik 1 grup aktif per `position_code`).
- **Contoh Data:**

| id | position_code | group_id | is_active | insert_date | update_date |
| :-: | :--- | :--- | :-: | :--- | :--- |
| 11 | POS-101 | grp-wso2-fin-analyst | true | 2026-01-05T03:00:00Z | 2026-01-05T03:00:00Z |

##### 6. `public.position_group_mapping_history` — *[Existing - shared_added_table.sql]*
- **Kegunaan:** Audit log otomatis via trigger `trg_position_group_mapping_history`.
- **Contoh Data:**

| history_id | mapping_id | operation | old_data | new_data | changed_at | changed_by |
| :-: | :-: | :--- | :--- | :--- | :--- | :--- |
| 301 | 11 | INSERT | `null` | `{"position_code":"POS-101","group_id":"grp-wso2-fin-analyst"}` | 2026-01-05T03:00:00Z | iam_svc |

---

#### B. 11 Tabel Baru Usulan (*New Governance Tables*)

##### 7. `application_pic_config` — *[New Table — FRS-M1-01, FRS-M1-03]*
- **Kegunaan:** Konfigurasi Drafter UAM, Drafter UAR, serta tipe periode jadwal (`uam_period_type` & `uar_period_type`: `'QUARTERLY' | 'MONTHLY'`) per aplikasi (`tenant_domain`, `wso2_app_id`). Tanpa kolom pilihan kuartal/bulan spesifik — periode aktif dievaluasi otomatis dari kalender berjalan. Aturan SoD `FRS-M1-02` memastikan `drafter_uam_user_id` tidak ada di `pic_approval_steps(AO)` dan `drafter_uar_user_id` tidak ada di `pic_approval_steps(BPO)`.
- **Contoh Data:**

| id | tenant_domain | wso2_app_id | drafter_uam_user_id | drafter_uar_user_id | uam_period_type | uar_period_type | version |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :-: |
| cfg-001 | carbon.super | app-juliet-01 | u-wso2-901234 | u-wso2-901567 | MONTHLY | QUARTERLY | 2 |
| cfg-002 | carbon.super | app-cls-02 | u-wso2-902001 | `null` | QUARTERLY | QUARTERLY | 1 |

##### 8. `pic_approval_steps` — *[New Table — FRS-M1-02 SoD]*
- **Kegunaan:** Rantai berjenjang **Application Owner (`AO 1..N`)** & **Business Process Owner (`BPO 1..N`)**. Dilengkapi `UNIQUE (pic_config_id, workflow_type, step_order)` dan **`UNIQUE (pic_config_id, workflow_type, approver_user_id)`** agar tidak ada approver duplikat antar step.
- **Contoh Data:**

| id | pic_config_id | workflow_type | step_order | approver_user_id |
| :--- | :--- | :--- | :-: | :--- |
| stp-001 | cfg-001 | AO | 1 | u-wso2-ao1 *(≠ drafter_uam)* |
| stp-002 | cfg-001 | AO | 2 | u-wso2-ao2 *(≠ drafter_uam, ≠ ao1)* |
| stp-003 | cfg-001 | BPO | 1 | u-wso2-bpo1 *(≠ drafter_uar)* |
| stp-004 | cfg-001 | BPO | 2 | u-wso2-bpo2 *(≠ drafter_uar, ≠ bpo1)* |

##### 9. `pic_config_audit_logs` — *[New Table]*
- **Kegunaan:** Audit trail perubahan PIC & tipe periode pada Tab `UAM UAR`.
- **Contoh Data:**

| id | pic_config_id | changed_by_user_id | old_snapshot | new_snapshot | changed_at |
| :--- | :--- | :--- | :--- | :--- | :--- |
| log-p1 | cfg-001 | u-admin-01 | `{"uamPeriodType":"QUARTERLY","uarPeriodType":"QUARTERLY"}` | `{"uamPeriodType":"MONTHLY","uarPeriodType":"QUARTERLY"}` | 2026-12-01T08:30:00Z |

##### 11. `position_role_matrix` — *[New Table — FRS-M3-03]*
- **Kegunaan:** Baseline Matriks X-Y boolean (`Granted` = `is_active = true` / `Not Granted` = `false`) antara `Position (hr_user.position_code)` × `Role (WSO2IS Application Role)` per aplikasi.
- **Contoh Data:**

| id | wso2_app_id | position_code | position_name_snapshot | wso2_role_id | role_name_snapshot | is_active |
| :--- | :--- | :--- | :--- | :--- | :--- | :-: |
| mtx-01 | app-juliet-01 | POS-101 | Finance Analyst | role-juliet-viewer | Viewer | true |
| mtx-02 | app-juliet-01 | POS-101 | Finance Analyst | role-juliet-editor | Editor | true |

##### 12. `uam_request` — *[New Table — FRS-M3-05 Return Berjenjang]*
- **Kegunaan:** Header tiket UAM (`MATRIX_REVIEW`, `ACCESS_CHANGE`, `USER_APP_STATUS_CHANGE`) dengan kolom pelacakan step aktif & return berjenjang (`current_step_order`, `returned_from_step`, `returned_to_step`).
- **Contoh Data (menunjukkan `uam-01` yang pernah di-return dari `AO 2` ke `AO 1`, lalu diteruskan hingga `Approved`, dan `uam-02` sedang berstatus `Returned` di `AO 1` hasil return dari `AO 2`):**

| id | request_code | request_type | review_year | review_period | status | current_step_order | total_steps | returned_from_step | returned_to_step | return_count |
| :--- | :--- | :--- | :-: | :-: | :--- | :-: | :-: | :-: | :-: | :-: |
| uam-01 | UAM-2026-12-001 | MATRIX_REVIEW | 2026 | 12 | Approved | 2 | 2 | `null` | `null` | 1 |
| uam-02 | UAM-2026-12-002 | USER_APP_STATUS_CHANGE | 2026 | 12 | Returned | 1 | 2 | 2 | 1 | 1 |

##### 13. `uam_request_items` — *[New Table — FRS-M3-03 & FRS-M3-04]*
- **Kegunaan:** Detail item perubahan tiket UAM (`MATRIX_CELL` dengan aksi `GRANT` / `REVOKE` untuk perubahan centang boolean, `USER_ROLE_CHANGE`, atau `USER_APP_STATUS`). Untuk `USER_APP_STATUS`, `position_code` & `wso2_role_id` wajib `NULL`.
- **Contoh Data:**

| id | uam_request_id | item_type | position_code | target_user_id | wso2_role_id | change_action | effective_date | reason |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| uami-1 | uam-01 | MATRIX_CELL | POS-101 | `null` | role-juliet-editor | GRANT | `null` | Penambahan hak akses Editor untuk Finance Analyst |
| uami-2 | uam-02 | USER_APP_STATUS | `null` | u-wso2-901567 | `null` | DEACTIVATE_APP_USER | 2026-12-06 | Cuti panjang 3 bulan; Position & Role tetap utuh |

##### 14. `uam_approval_logs` — *[New Table — Skenario Return Berjenjang `AO 2 → AO 1 → AO 2`]*
- **Kegunaan:** Log audit immutable dengan pelacakan `step_order`, `returned_from_step`, `returned_to_step` (`CHECK: action <> 'RETURN' OR (returned_from_step = step_order AND returned_to_step = step_order - 1)`).
- **Contoh Data (Demonstrasi Return Berjenjang `AO 2 → AO 1`, kemudian `AO 1` memproses ulang & meneruskan ke `AO 2` hingga `Approved`):**

| id | uam_request_id | step_order | actor_user_id | actor_role | action | from_status | to_status | returned_from_step | returned_to_step | remarks | acted_at |
| :--- | :--- | :-: | :--- | :--- | :--- | :--- | :--- | :-: | :-: | :--- | :--- |
| uaml-1 | uam-01 | 0 | u-wso2-901234 | DRAFTER_UAM | SUBMIT | Draft | Pending | `null` | `null` | Pengajuan matriks Desember | 2026-12-03T03:00:00Z |
| uaml-2 | uam-01 | 1 | u-wso2-ao1 | AO | APPROVE | Pending | Pending | `null` | `null` | Diverifikasi AO 1 | 2026-12-03T05:00:00Z |
| uaml-3 | uam-01 | 2 | u-wso2-ao2 | AO | **RETURN** | Pending | **Returned** | **2** | **1** | **Mohon klarifikasi pemberian (GRANT) role Editor pada POS-101 di AO 1** | 2026-12-03T07:00:00Z |
| uaml-4 | uam-01 | 1 | u-wso2-ao1 | AO | APPROVE | Returned | Pending | `null` | `null` | Sudah dikonfirmasi sesuai matriks kewenangan, diteruskan kembali ke AO 2 | 2026-12-03T09:15:00Z |
| uaml-5 | uam-01 | 2 | u-wso2-ao2 | AO | APPROVE | Pending | **Approved** | `null` | `null` | Final approved untuk handover IT Telin | 2026-12-04T02:00:00Z |

##### 15. `user_application_status_logs` — *[New Table — FRS-M3-04 Audit Direct User ↔ Application]*
- **Kegunaan:** Riwayat permanen perubahan status `ACTIVE ↔ INACTIVE` sebagai pendamping `public.iam_user_application_access`.
- **Contoh Data:**

| id | wso2_app_id | client_id | target_user_id | uam_request_id | previous_status | new_status | effective_date | reason | changed_by_user_id |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| uasl-1 | app-juliet-01 | client-juliet-prod | u-wso2-901567 | uam-02 | ACTIVE | INACTIVE | 2026-12-06 | Cuti panjang 3 bulan; Position & Role utuh | u-it-telin-01 |

##### 16. `uar_campaign` — *[New Table]*
- **Kegunaan:** Header campaign sertifikasi periodik (lanjutan dari baseline UAM), berakhir pada `Approved` untuk handover IT Telin.
- **Contoh Data:**

| id | campaign_code | wso2_app_id | baseline_uam_request_id | name | review_year | review_period | nde_number | status | total_bpo_steps |
| :--- | :--- | :--- | :--- | :--- | :-: | :-: | :--- | :--- | :-: |
| uar-01 | UAR-2026-Q4-001 | app-juliet-01 | uam-01 | Review Akses JULIET Q4 2026 | 2026 | Q4 | NDE-088/IAM/2026 | Returned | 2 |

##### 17. `uar_review_item` — *[New Table — FRS-M4-04 Return Berjenjang per Item]*
- **Kegunaan:** Item akses `User × Role` dengan `app_access_status` (`ACTIVE`/`INACTIVE`) serta kolom `current_bpo_step`, `returned_from_step`, dan `returned_to_step` untuk melacak return berjenjang `BPO N → ... → BPO 1 → Drafter UAR`.
- **Contoh Data (menunjukkan `uari-2` di-return oleh `BPO 2` ke `BPO 1`, dan `uari-3` di-return oleh `BPO 1` ke `Drafter UAR`):**

| id | uar_campaign_id | target_user_id | role_name_snapshot | app_access_status | recommendation | status | current_bpo_step | returned_from_step | returned_to_step |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :-: | :-: | :-: |
| uari-1 | uar-01 | u-wso2-901234 | Viewer | ACTIVE | OK according to assignment | Approved | 2 | `null` | `null` |
| uari-2 | uar-01 | u-wso2-901567 | Editor | INACTIVE | Retain | Returned | **1** | **2** | **1** |
| uari-3 | uar-01 | u-wso2-901888 | Approver | ACTIVE | Delete because it does not match UAM | Returned | **0** | **1** | **0** |

##### 18. `uar_approval_logs` — *[New Table — Skenario Return Berjenjang `BPO 2 → BPO 1 → Drafter UAR`]*
- **Kegunaan:** Jejak audit persetujuan dan return berjenjang UAR (bulk maupun per item) dengan `returned_from_step` & `returned_to_step`.
- **Contoh Data:**

| id | uar_campaign_id | step_order | actor_user_id | actor_role | action | returned_from_step | returned_to_step | remarks | affected_item_ids | acted_at |
| :--- | :--- | :-: | :--- | :--- | :--- | :-: | :-: | :--- | :--- | :--- |
| uarl-1 | uar-01 | 0 | u-wso2-901567 | DRAFTER_UAR | SUBMIT | `null` | `null` | Pengajuan review Q4 | `["uari-1","uari-2","uari-3"]` | 2026-12-04T03:00:00Z |
| uarl-2 | uar-01 | 1 | u-wso2-bpo1 | BPO | APPROVE | `null` | `null` | Teruskan item 1 & 2 ke BPO 2 | `["uari-1","uari-2"]` | 2026-12-04T05:00:00Z |
| uarl-3 | uar-01 | 1 | u-wso2-bpo1 | BPO | **RETURN** | **1** | **0** | **Lengkapi bukti mutasi item 3 di Drafter** | `["uari-3"]` | 2026-12-04T05:05:00Z |
| uarl-4 | uar-01 | 2 | u-wso2-bpo2 | BPO | APPROVE | `null` | `null` | Final approve item 1 | `["uari-1"]` | 2026-12-04T07:00:00Z |
| uarl-5 | uar-01 | 2 | u-wso2-bpo2 | BPO | **RETURN** | **2** | **1** | **Konfirmasi ulang alasan Retain pada user INACTIVE (kembali ke BPO 1)** | `["uari-2"]` | 2026-12-04T07:05:00Z |
