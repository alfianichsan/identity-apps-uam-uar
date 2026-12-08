# Functional Requirement Specification (Menu-Driven FRS) & Analisa Rekonsiliasi ERD — IAM-Telin

> **Deliverable 2 (Menu-Driven FRS & Database Reconciliation)** — Proyek **IAM-Telin** (WSO2 Identity Server v7.3.x).
> Seluruh kebutuhan fungsional pada dokumen ini diturunkan secara sistematis dari setiap **Menu** aplikasi dengan menjadikan [Highlight_Guidelines_UAM_UAR_Technical.pdf](../references/Highlight_Guidelines_UAM_UAR_Technical.pdf) **hanya sebagai referensi alur proses Bagian E (UAM) dan Bagian F (UAR)**, selaras dengan [uam-uar-analysis.md](../01-analysis/uam-uar-analysis.md) serta file database eksisting tim [shared_added_table.sql](../database/existing/shared_added_table.sql).
>
> **Konteks Domain Wajib:** `AO` = **Application Owner**, `BPO` = **Business Process Owner**, SLA pelaporan **tanggal 15 bulan N+1**, batas workflow = **`Approved`** (sebagai dasar handover manual IT Telin), SoD Mutual Exclusion + independensi final approver (tidak memiliki akses user pada aplikasi terkait), daftar **9 opsi Tindak Lanjut UAR** dinamis dari API *List of Value* (**`M_GENERAL_VARIABLE`**), granularitas tabel UAR **1 baris per `User × Role`**, dan alur **Return berjenjang (`step - 1`)**.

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
  3. Admin dapat menyisipkan step (`+`), menghapus step (`×`, minimal tersisa 1 step jika jalur aktif), dan menggeser urutan step (`← Geser kiri` / `Geser kanan →`). Tampilan konfigurasi dijaga ringkas tanpa teks banner ringkasan *"Alur persetujuan: Drafter → ..."*.
  4. Identifier internal `#tab=application-pic`, `data-componentid="application-pic"`, dan `picStorageKey` wajib dijaga selama masa transisi menuju backend API.
- **Acceptance Criteria:**
  - [ ] Admin dapat mengonfigurasi jalur UAM saja, UAR saja, atau keduanya pada satu aplikasi.
  - [ ] Sistem menolak user kosong atau legacy ID `demo-*`.

#### `FRS-M1-02`: Validasi Mutual Exclusion (SoD) & Independensi Final Approver
- **Aturan Bisnis:**
  1. **Jalur UAM ($\text{Drafter UAM} \cap \{\text{AO}_1, \dots, \text{AO}_N\} = \varnothing$):**
     - Jika User A dipilih sebagai **Drafter UAM**, maka User A **tidak boleh muncul / tidak dapat dipilih** pada seluruh dropdown **Application Owner (`AO 1..N`)**.
     - **Sebaliknya:** jika User A sudah dipilih pada salah satu step **AO**, maka User A **tidak boleh muncul** pada dropdown **Drafter UAM** dan **tidak boleh dipilih ganda** pada step AO lainnya (`∀i ≠ j : AO_i ≠ AO_j`).
  2. **Jalur UAR ($\text{Drafter UAR} \cap \{\text{BPO}_1, \dots, \text{BPO}_N\} = \varnothing$):**
     - Jika User B dipilih sebagai **Drafter UAR**, maka User B **tidak boleh muncul / tidak dapat dipilih** pada seluruh dropdown **Business Process Owner (`BPO 1..N`)**.
     - **Sebaliknya:** jika User B sudah dipilih pada salah satu step **BPO**, maka User B **tidak boleh muncul** pada dropdown **Drafter UAR** dan **tidak boleh dipilih ganda** pada step BPO lainnya (`∀i ≠ j : BPO_i ≠ BPO_j`).
  3. **Independensi Final Approver (Referensi Bagian E & F):** Penyetuju akhir (*final approver* pada step terakhir) **tidak boleh memiliki user akses aktif pada aplikasi terkait**; bila memiliki akses pada aplikasi tersebut, persetujuan akhir wajib dieskalasi ke pejabat satu tingkat lebih tinggi.
  4. **Pertahanan Berlapis (*Defense-in-Depth*):** Diterapkan sekaligus pada **UI Picker** (`excludeUserIds`), **Validasi Backend API** (`422` / `400`, termasuk pengecekan akses aktif final approver di `iam_user_application_access` / WSO2IS), dan **Constraint Database** (`UNIQUE (pic_config_id, workflow_type, approver_user_id)` pada `pic_approval_steps`).
- **Acceptance Criteria:**
  - [x] Memilih User A sebagai Drafter UAM langsung menghilangkan User A dari seluruh dropdown AO `1..N`, dan sebaliknya (simetris untuk UAR/BPO).
  - [ ] Backend memvalidasi bahwa final approver (step N) tidak memiliki akun aktif pada aplikasi terkait.

#### `FRS-M1-03`: Pengaturan Tipe Periode (`Set Waktu`) UAM & UAR *(sebelumnya FR-01)*
- **Aturan Bisnis:**
  1. **Tipe Periode Independen & SLA Tanggal 15 Bulan N+1:**
     - **UAM (Referensi Bagian E):** Tipe periode default **`QUARTERLY`** (dapat dipilih `QUARTERLY` atau `MONTHLY`); SLA pelaporan jatuh pada **tanggal 15 bulan N+1** setelah periode berakhir.
     - **UAR (Referensi Bagian F):** Tipe periode default **`MONTHLY`** (dapat dipilih `QUARTERLY` atau `MONTHLY`) dengan SLA pelaporan jatuh pada **tanggal 15 bulan N+1**.
  2. Masing-masing panel **UAM** dan **UAR** hanya menampilkan satu pemilih Tipe Periode (`QUARTERLY` / `MONTHLY`) — **tanpa** selector kuartal `Q1–Q4` maupun bulan `Jan–Des`.
- **Acceptance Criteria:**
  - [x] Admin dapat mengatur `uamPeriodType` dan `uarPeriodType` secara independen tanpa selector kuartal/bulan spesifik, dan sistem menghitung SLA pelaporan otomatis pada tanggal 15 bulan N+1.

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
- **(b) Fungsi Menu:** Berfokus pada pengelolaan **Matriks X-Y Boolean `Position × Role`** untuk setiap aplikasi (menentukan role apa saja yang melekat pada setiap posisi/jabatan melalui aksi `GRANT` / `REVOKE`) — melalui persetujuan berjenjang **Application Owner (`AO 1..N`)** hingga **`Approved`** sebagai baseline akses & dasar handover manual ke tim **IT Telin**. *(Pengaktifan/penonaktifan langsung status akses user per aplikasi `User ↔ Application` berada pada Menu 4: UAR).*
- **(c) Harapan (Expected Outcome):**
  - Hanya aplikasi yang siap (sudah dikonfigurasi UAM) yang tampil sehingga bebas dari data kosong/tidak terkelola.
  - Drafter segera mengetahui bila periode kalender berjalan belum memiliki pengajuan melalui alert informatif.
  - Setiap revisi saat review mengalir tertib satu tingkat mundur (**Return berjenjang**) sehingga kontrol kualitas antar-tingkat AO tetap terjaga.
  - Baseline matriks `Position × Role` yang telah disetujui menjadi acuan tunggal bagi siklus review di modul UAR.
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

#### `FRS-M3-03`: Tampilan Awal Detail Aplikasi = Tabel History UAM, Sticky Matriks `Position × Role`, & Visibilitas Diff Persisten *(sebelumnya FR-04)*
- **Aturan Bisnis:**
  1. **Tampilan Awal Detail Aplikasi UAM (History-First):** Saat pengguna mengklik sebuah aplikasi pada halaman UAM, tampilan pertama **hanya menampilkan Tabel History UAM** (`Request`, `Periode`, `SLA Pelaporan` tgl 15 bulan N+1, `Tahap Approval`, `Status`, dan aksi *Lihat Detail*) beserta tombol **"Buat Request UAM"** (dan `<Alert severity="info">` bila periode berjalan belum diajukan). **Tabel Matriks `Position × Role` tidak dirender pada halaman awal detail aplikasi.**
  2. **Sticky Kolom `Position` Minimalis, Max-Width + Ellipsis Tooltip, Padding Default Console & Numeric Pagination (`10` Baris Default):** Pada tabel Matriks `Position × Role` (baik pada form *Buat Request* maupun *Detail Request*), kolom paling kiri (**`Position`**) beserta header-nya bersifat **sticky (`position: sticky; left: 0`)** dengan lebar ringkas (`width: 220px; min-width: 180px; max-width: 220px`), warna header seragam (`grey[100]`), latar isi solid (`background.paper`), dan `z-index` tepat di dalam container `overflow-x: auto`. Sel isi kolom `Position` hanya menampilkan `position_short_name` live dari `public.hr_user` (via `GET /api/uam-uar/v1/uam/positions`, tanpa fallback dummy) dengan tipografi proporsional (`0.8125rem` / `13px`, `fontWeight: 500`, `lineHeight: 1.4`), dipotong otomatis dengan elipsis **`...`** (maks. `28` karakter + CSS `text-overflow: ellipsis; white-space: nowrap`), dan dilengkapi **hover `Tooltip`** native Oxygen UI yang menampilkan teks lengkap aslinya. Seluruh tabel UAM mempertahankan padding sel bawaan standar Oxygen UI/Console yang lega dengan border & hover seragam, serta **`TablePaginationBar` bernomor dengan elipsis (`Previous 1 2 3 ... 8 9 n Next`)** default `10` baris (`10/25/50` + info rentang `Menampilkan X–Y dari Z data` sejajar simetris); mengetik pada **Search Position** memfilter seluruh daftar terlebih dahulu lalu mereset ke halaman `1`, sementara perubahan checkbox lintas halaman tetap tersimpan utuh pada state matriks lengkap. Area sebelum tabel matriks dijaga bersih tanpa teks pengantar, tanpa chip `"Mode Edit Aktif"`, dan tanpa legenda perubahan.
  3. **Badge Perubahan (`+ Ditambahkan` / `− Dicabut`) Persisten di Setiap Riwayat:**
     - Setiap objek `UAMRequest` menyimpan **snapshot `baselineMatrix` yang *immutable*** (kondisi sebelum request dibuat) bersama **`matrix` usulan/terkini** dan `changeItems`.
     - Sel yang berubah dibanding `baselineMatrix` selalu menampilkan warna latar kontras dan badge **`+ Ditambahkan`** (hijau) atau **`− Dicabut`** (merah), baik saat proses pengajuan maupun ketika membuka detail riwayat request berstatus `Draft`, `Pending`, `Returned`, hingga `Approved`.
  4. **Form Buat Request UAM Sederhana:** Form hanya memuat **Nama Request** (tanpa input jenis siklus, memo perbandingan, maupun referensi dokumen SoD) dan **Tabel Matriks Boolean `Position × Role`** (sumbu X live dari WSO2IS Application Roles, sumbu Y nama `Position`).
- **Acceptance Criteria:**
  - [x] Mengklik aplikasi di UAM hanya menampilkan **Tabel History UAM** dalam 6 kolom ringkas (`Request`, `Periode`, `SLA Pelaporan`, `Tahap Approval`, `Status`, `Aksi`).
  - [x] Kolom **`Position`** tetap menempel (*sticky*) dengan lebar ringkas (`max-width: 220px`), teks panjang terpotong `...` dengan hover `Tooltip` nama lengkap, tipografi `13px`, serta padding sel standar Console yang nyaman.
  - [x] Tabel History UAM dan Tabel Matriks `Position × Role` mendukung pagination bernomor dengan elipsis (`Previous 1 2 3 ... n Next`, default `10` baris, opsi `10/25/50`), mereset ke halaman `1` saat pencarian berubah, dan menjaga state checkbox matriks utuh lintas halaman.
  - [x] Area sebelum tabel matriks bersih tanpa teks pengantar, tanpa label `"Mode Edit Aktif"`, dan tanpa legenda, sementara sel yang berubah tetap menampilkan badge `+ Ditambahkan` / `− Dicabut` pada seluruh status (`Draft`, `Pending`, `Returned`, `Approved`).

#### `FRS-M3-04`: Workflow Pengajuan Matriks, Active-Holder Editing (`Drafter` & `AO 1..N`), Return Berjenjang & Handover IT Telin *(sebelumnya FRS-M3-05)*
- **Aturan Bisnis:**
  1. **Active-Holder Editing (Hak Edit Sesuai Pemegang Posisi Aktif):**
     - **Step `0` (`Draft` atau `Returned` ke Drafter):** Hanya **Drafter UAM** yang dapat mencentang/menghapus centang sel matriks, menyimpan revisi matriks, dan melakukan `Submit` / `Resubmit` ke `AO 1`.
     - **Step `k` (`Pending` atau `Returned` ke `AO k`, `1 ≤ k ≤ N`):** **`AO k` yang sedang memegang giliran aktif dapat mengedit langsung matriks `Position × Role`** bila diperlukan koreksi sebelum menekan `Approve` atau `Return`. Setiap perubahan matriks dicatat sebagai entri audit **`Revisi Matriks (AO k)`** pada `uam_approval_logs` (baik melalui tombol *Simpan Perubahan Matriks* maupun otomatis tercatat saat menekan *Approve*/*Return*), sementara `baselineMatrix` tetap *immutable*.
     - **Read-Only:** Jika peran aktif **bukan** pemegang step tiket saat ini atau status tiket sudah **`Approved`**, seluruh checkbox matriks bersifat *disabled* (`Mode Lihat`).
  2. **Alur Maju (Forward Approval):** `Draft (step 0)` → Drafter `SUBMIT` → `Pending (step 1: AO 1)` → `AO k APPROVE` → naik ke `step k + 1` → hingga `AO N APPROVE` → **`Approved` (Final)**.
  3. **Alur Return Berjenjang (*Step-by-Step Return*):**
     - Aksi `RETURN` **wajib menyertakan `remarks`** dan **tidak langsung melompat ke Drafter**.
     - Jika `current_step_order > 1` (misal di **`AO 2`**): aksi `RETURN` mengubah status menjadi **`Returned`**, menurunkan `current_step_order = current_step_order - 1` (**kembali ke `AO 1`**), serta mencatat `returned_from_step = 2` dan `returned_to_step = 1` pada tiket & `uam_approval_logs`.
     - Pada posisi `Returned` di **`AO 1`**, `AO 1` dapat meninjau catatan `AO 2` (dan mengoreksi matriks bila perlu), lalu memilih: (a) **Teruskan kembali ke `AO 2`** (`APPROVE`, `status = Pending`, `current_step_order = 2`), atau (b) **Return lebih lanjut ke `Drafter UAM`** (`RETURN` + remarks wajib, `current_step_order = 0`, `returned_from_step = 1`, `returned_to_step = 0`).
     - Jika `current_step_order == 1` (`AO 1` melakukan `RETURN`): tiket kembali ke **`Drafter UAM` (`current_step_order = 0`)** untuk direvisi dan diajukan ulang (`RESUBMIT` ke `AO 1`).
  4. **Handover Manual IT Telin:** Setelah **`Approved`**, baseline matriks aplikasi (`position_role_matrix`) diperbarui mengikuti `matrix` akhir (tanpa menimpa `baselineMatrix` historis pada tiket tersebut) dan laporan hasil akhir diekspor untuk eksekusi manual tim IT Telin.
- **Acceptance Criteria:**
  - [x] Pada step `0` (`Draft`/`Returned`), hanya Drafter UAM yang dapat mengedit matriks; pada step `k` (`Pending`/`Returned`), hanya `AO k` yang dapat mengedit matriks dan revisinya tercatat otomatis pada riwayat approval.
  - [x] Non-pemegang giliran dan tiket berstatus `Approved` selalu tampil dalam mode *read-only*.
  - [x] Return oleh `AO 2` memindahkan tiket ke inbox `AO 1` (`current_step_order = 1`, `returned_from_step = 2`, `returned_to_step = 1`), dan Return oleh `AO 1` memindahkan tiket ke Drafter UAM (`current_step_order = 0`).
  - [x] Return tanpa `remarks` ditolak di UI maupun API.

---

### Menu 4: Menu `User Access Review (UAR)`
- **(a) Nama & Lokasi Menu:** **`UAM & UAR` → `UAR`** (`/t/carbon.super/console/uar`, halaman `apps/console/src/pages/uar/`).
- **(b) Fungsi Menu:** Melaksanakan peninjauan berkala (lanjutan dari baseline UAM) serta **pengelolaan status akses user secara langsung pada level aplikasi (`User ↔ Application` — `Activate` / `Deactivate` tanpa mengubah `Position` maupun `Role`)** melalui persetujuan berjenjang **Business Process Owner (`BPO 1..N`)** sebagai dasar eksekusi manual tim IT Telin.
- **(c) Harapan (Expected Outcome):**
  - Hanya aplikasi yang telah dikonfigurasi UAR yang muncul di daftar aplikasi UAR.
  - Baseline review selalu akurat karena memadukan hasil UAM (`position_role_matrix`), data HR (`hr_user`), status akses langsung (`iam_user_application_access` → `app_access_status`), dan Role WSO2IS.
  - Drafter UAR dapat mengajukan penonaktifan (`DEACTIVATE_APP_USER`) maupun pengaktifan ulang (`ACTIVATE_APP_USER`) user pada satu aplikasi secara aman tanpa merusak jabatan (`hr_user`) maupun role (`position_role_matrix`/WSO2IS).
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
- **Aturan Bisnis:** Drafter UAR membuat campaign (`name`, `review_year`, `review_period`, `due_date`, `nde_number`) dan menjalankan *Populate* yang menarik gabungan data: baseline UAM (`position_role_matrix` & `baseline_uam_request_id`), `public.hr_user` (`nik`, `position_code`, `position_effective_date`, `retirement_date`), `public.iam_user_application_access` (mengisi `app_access_status = 'ACTIVE' | 'INACTIVE'`), dan WSO2IS Roles (`/scim2/v2|v3/Roles`).
- **Acceptance Criteria:**
  - [x] Item hasil *Populate* menampilkan `app_access_status = 'ACTIVE' | 'INACTIVE'` sesuai `public.iam_user_application_access` sementara `Position` & `Role` tetap terbaca utuh.

#### `FRS-M4-04`: Direct `User ↔ Application` Activation & Deactivation pada UAR *(dipindahkan dari UAM)*
- **Aturan Bisnis:**
  1. Di dalam modul UAR, Drafter UAR dapat meninjau daftar user pada aplikasi berbasis `public.iam_user_application_access` (`user_id`, `client_id`, `is_enabled`) lengkap dengan status `ACTIVE` / `INACTIVE`, jabatan, dan role saat ini.
  2. Drafter UAR dapat mengajukan aksi item **`DEACTIVATE_APP_USER`** atau **`ACTIVATE_APP_USER`** pada `uar_review_item` (`action_type`, `effective_date`, `reason`) untuk disetujui berjenjang oleh **BPO `1..N`** (dengan Return berjenjang `BPO N → ... → BPO 1 → Drafter UAR`) hingga **`Approved`** sebagai dasar handover manual tim IT Telin.
  3. **Isolasi Total `Position` & `Role`:** Aksi `DEACTIVATE_APP_USER` / `ACTIVATE_APP_USER` hanya mengubah status akses pada pasangan `(user_id, client_id)` aplikasi terkait (`is_enabled = false | true`) dan mencatat `user_application_status_logs` — **tidak boleh mengubah/menghapus** `public.hr_user`, `public.position_group_mapping`, `position_role_matrix`, Role WSO2IS, maupun akses user pada aplikasi lain.
- **Acceptance Criteria:**
  - [ ] Menonaktifkan/mengaktifkan user di Aplikasi A melalui UAR hanya memproses `(user_id, client_id)` Aplikasi A setelah BPO `1..N` `Approved` dan mencatat `user_application_status_logs`, sementara `Position`, `Role`, dan akses di aplikasi lain tetap 100% utuh.

#### `FRS-M4-05`: Granularitas 1 Baris per `User × Role`, 9 Opsi Dynamic LoV Tindak Lanjut UAR (API) & Approval `BPO 1..N` *(Referensi Bagian F)*
- **Aturan Bisnis:**
  1. **Granularitas Tabel Review (`1 Baris = 1 Pasangan User × Role`):**
     - Setiap baris pada tabel review UAR merepresentasikan kombinasi unik `(target_user_id, role_id)`. Jika seorang user memiliki $K$ role pada aplikasi tersebut, sistem merender tepat **$K$ baris terpisah** untuk user tersebut sehingga Drafter UAR & BPO dapat memilih tindak lanjut berbeda per role (misal *Delete Role* pada 1 role dan *OK according to assignment* pada role lainnya).
  2. **Pembagian Status User:**
     - Seluruh baris item diklasifikasikan menjadi **`User Active`** atau **`User Review`**. Untuk `User Review` yang memilih **`OK_ACCORDING_TO_ASSIGNMENT`** atau **`REQUEST_EXCEPTION`**, wajib melampirkan Berita Acara (BA) dengan masa berlaku maksimal 1 tahun.
  3. **9 Opsi Dynamic *List of Value* (LoV) Tindak Lanjut UAR dari API (`M_GENERAL_VARIABLE`):**
     - Daftar opsi tindak lanjut UAR **tidak di-*hardcode* di frontend**, melainkan dimuat dinamis melalui endpoint **`GET /api/uam-uar/v1/variables?entityGroup=UAR_FOLLOW_UP_ACTION&activeOnly=true`** dari tabel general variable **`m_general_variable`**.
     - Memuat **9 opsi resmi berbahasa Inggris** (8 opsi dari Bagian F.4 + 1 opsi hapus/nonaktifkan user dari aplikasi langsung), dengan label bersih tanpa prefix kode bab:
       1. **`OK_ACCORDING_TO_ASSIGNMENT`** — *OK according to assignment* (wajib BA Penugasan ≤ 1 thn untuk `User Review`)
       2. **`ROLE_MODIFICATION`** — *Role Modification* (wajib Role Tujuan + BA)
       3. **`REQUEST_EXCEPTION`** — *Request Exception* (wajib NDE + BA Exception ≤ 1 thn)
       4. **`DELETE_ROLE`** — *Delete Role*
       5. **`DELETE_RETIREMENT`** — *Delete due to retirement*
       6. **`DELETE_INACTIVE_90_DAYS`** — *Delete for not logging in > 90 days*
       7. **`DELETE_MISMATCH_UAM`** — *Delete because it doesn't match UAM*
       8. **`DELETE_MUTATION_PROMOTION`** — *Delete due to mutation and/or promotion*
       9. **`DELETE_USER_FROM_APPLICATION`** — *Delete User from Application* (`action_type = DEACTIVATE_APP_USER`, `Position` & `Role` tetap utuh)
     - Metadata aturan validasi per aksi (`requiresBa`, `requiresBaForUserReview`, `maxBaOneYear`, `requiresTargetRole`, `requiresNde`, `fullDeactivate`, `directAppUserRemoval`) disimpan di kolom **`extra_config` (`JSONB`)** pada `m_general_variable`.
  4. **SLA Pelaporan & Batas Workflow (`Approved`):** Campaign UAR mencatat SLA **tanggal 15 bulan N+1** dan berakhir pada status persetujuan akhir **`Approved`** oleh BPO sebagai dasar eksekusi manual tim IT Telin.
  5. **Alur Maju, Return Berjenjang & Hak Edit Active-Holder (`BPO N → BPO (N-1) → ... → BPO 1 → Drafter UAR`):**
     - **Hak Edit Active-Holder (`canEditUARItem` / `canEditUARRequest`):**
       - **Step `0` (`Draft` atau `Returned` ke Drafter):** Hanya **Drafter UAR** yang dapat mengubah 9 opsi Tindak Lanjut UAR, dokumen pendukung/role tujuan, justifikasi, menggunakan *bulk action*, menyimpan revisi, dan menekan **Submit ke BPO 1**.
       - **Step `k` (`Pending` atau `Returned` ke `BPO k`):** **`BPO k`** pemegang giliran aktif dapat langsung mengedit item review (ubah 9 opsi Tindak Lanjut UAR, dokumen pendukung/role tujuan, justifikasi, dan *bulk action*). Validasi BA ≤ 1 tahun, Role Tujuan (`Role Modification`), dan NDE (`Request Exception`) tetap ditegakkan saat `APPROVE`; seluruh revisi otomatis dicatat sebagai `Revisi Item UAR (BPO k)` pada riwayat saat Simpan Revisi, `APPROVE`, maupun `RETURN`.
       - **Read-Only:** Aktor non-pemegang step aktif maupun item/campaign berstatus **`Approved`** bersifat sepenuhnya *read-only* (tanpa chip/banner teks status mode tambahan di atas tabel).
     - Aksi `RETURN` atas subset `itemIds[]` **wajib menyertakan `remarks`** dan mundur tepat satu tingkat (`current_bpo_step - 1`), mencatat `returned_from_step` & `returned_to_step`.
     - Final approver tidak memiliki user akses aktif pada aplikasi terkait.
  6. **Standar Tabel Console & Pagination Bernomor (`10` Baris Default):** Baik **Tabel Daftar Campaign UAR** maupun **Tabel Item Review UAR (`User × Role`)** mempertahankan padding sel standar Oxygen UI/Console yang simetris dengan UAM serta **`TablePaginationBar` bernomor dengan elipsis (`Previous 1 2 3 ... 8 9 n Next`)** default `10` baris (`10/25/50` + info rentang `Menampilkan X–Y dari Z data`). Perubahan filter/pencarian mereset halaman aktif ke halaman `1`, sementara perubahan dropdown 9 opsi Tindak Lanjut UAR, dokumen pendukung/role tujuan, justifikasi, dan seleksi *Bulk Action* tetap tersimpan utuh lintas halaman.
- **Acceptance Criteria:**
  - [x] User dengan $K$ role tampil sebagai $K$ baris terpisah `(user, role)` pada tabel review UAR, dan baik Tabel Daftar Campaign UAR maupun Tabel Item Review UAR menggunakan gaya tabel standar Console serta pagination bernomor dengan elipsis (`Previous 1 2 3 ... n Next`, default `10` baris) tanpa menghilangkan state edit/seleksi lintas halaman.
  - [x] Dropdown Tindak Lanjut UAR memuat **9 opsi** dari struktur LoV `entity_group = 'UAR_FOLLOW_UP_ACTION'` (Fase 1 seed lokal selaras kontrak API; Fase 2 live fetch `GET /api/uam-uar/v1/variables`).
  - [x] Validasi form/API menolak `ROLE_MODIFICATION` tanpa role tujuan + BA, `REQUEST_EXCEPTION` tanpa NDE + BA ≤ 1 tahun, serta `OK_ACCORDING_TO_ASSIGNMENT` bagi `USER_REVIEW` tanpa BA ≤ 1 tahun (baik saat `SUBMIT` maupun `APPROVE`).
  - [x] Active-Holder Editing UAR berjalan penuh: `Drafter UAR` mengedit pada step `0`, `BPO k` aktif dapat langsung mengedit item & *bulk action* pada step `k` dengan pencatatan `Revisi Item UAR (BPO k)` di riwayat saat Simpan/Approve/Return, sementara non-pemegang step dan status `Approved` terkunci *read-only*.
  - [x] Return item oleh `BPO 2` mengembalikan item ke `BPO 1` (`step - 1`), dan Return oleh `BPO 1` mengembalikan item ke `Drafter UAR`.
  - [x] Alur UAR berhenti pada status **`Approved`** (tanpa tahap pasca-approval tambahan) sebagai dasar eksekusi manual tim IT Telin.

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

#### `FRS-M5-02`: Tracking Periode Aktif, Tipe Periode, Overdue & Breakdown per Aplikasi
- **Aturan Bisnis:** Menampilkan widget/kartu *"Status Aplikasi"* berisi **Nama Aplikasi**, **Tipe Periode** (`Quarterly` / `Monthly` mengikuti sumber konfigurasi `uam_period_type` & `uar_period_type` di Tab `UAM UAR`, selaras dengan daftar aplikasi di halaman UAM), ringkasan jumlah tiket UAM/UAR, status periode kalender berjalan (*Belum Diajukan* vs *Aktif*), indikator *overdue* (`due_date < CURRENT_DATE` dan `status <> 'Approved'`), serta tombol aksi **`"Lihat Ringkasan"`**.
- **Acceptance Criteria:**
  - [x] Setiap kartu aplikasi pada Executive Summary menampilkan **Nama Aplikasi**, **Tipe Periode** (`Quarterly`/`Monthly`), status periode berjalan, dan tombol **`"Lihat Ringkasan"`**.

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
| **Matriks X-Y `Position × Role` (`FRS-M3-03`)** | Parsial | Tabel **`position_role_matrix`** memetakan `(tenant_domain, application_id, position_short_name, role_id)` dengan sumber sumbu Y dari `SELECT DISTINCT TRIM(position_short_name) FROM public.hr_user WHERE position_short_name IS NOT NULL AND TRIM(position_short_name) <> '' ORDER BY position_short_name ASC`. |
| **Direct User-App Activation/Deactivation & History (`FRS-M4-04`, di UAR)** | Parsial (`iam_user_application_access` menyimpan switch live) | Reuse `public.iam_user_application_access` + tabel **`user_application_status_logs`** (ref `uar_campaign_id`) + kolom `action_type` (`CERTIFY`, `DEACTIVATE_APP_USER`, `ACTIVATE_APP_USER`), `effective_date`, dan `reason` pada **`uar_review_item`** (tanpa mengubah `Position` & `Role`). |
| **Dynamic List of Value (LoV) Tindak Lanjut UAR & Konfigurasi Umum (`FRS-M4-05`)** | Tidak | Tabel serbaguna **`m_general_variable`** dengan kolom pengelompokan **`entity_group`** (misal `'UAR_FOLLOW_UP_ACTION'`, `'APP_PERIOD_TYPE'`, `'SYSTEM_SLA_CONFIG'`), `variable_code`, `variable_label`, `description`, `sort_order`, `extra_config` (`JSONB`), dan `is_active` sehingga API dapat mengembalikan LoV dinamis tanpa *hardcode* di frontend. |
| **Hierarchical Return Tracking `step - 1` (`FRS-M3-04`, `FRS-M4-05`)** | Tidak | Kolom **`returned_from_step`** & **`returned_to_step`** pada `uam_request`, `uam_approval_logs`, `uar_review_item`, dan `uar_approval_logs` (dengan DB `CHECK`: bila `action = 'RETURN'`, maka `returned_from_step >= 1 AND returned_to_step = returned_from_step - 1`). |

---

### 2.3. Diagram ERD Lengkap (WSO2IS API + Existing `shared_added_table.sql` + 12 New Tables)

```mermaid
erDiagram
    %% (A) SUMBER MASTER IDENTITY PROVIDER API
    APPLICATION_REF {
        varchar application_id PK "API: /api/server/v1/applications"
        varchar client_id "Bridge ke iam_user_application_access"
        varchar app_name "Live dari Identity Provider"
    }

    USER_REF {
        varchar user_id PK "API: /scim2/Users"
        varchar user_name "Live dari Identity Provider"
        varchar nik_claim "Bridge ke hr_user.nik"
    }

    ROLE_REF {
        varchar role_id PK "API: /scim2/v2/Roles"
        varchar application_id FK "audience.value"
        varchar role_name "Sumbu X Matriks UAM"
    }

    GROUP_REF {
        varchar group_id PK "API: /scim2/Groups"
        varchar group_name "Bridge ke position_group_mapping"
    }

    %% (B) TABEL EXISTING (shared_added_table.sql)
    HR_USER {
        int8 id PK "EXISTING"
        text nik UK "Nomor Induk Karyawan"
        text employee_name "Nama Karyawan"
        text position_code "Kode Jabatan HRIS"
        text position_short_name "Master DISTINCT Sumbu Y Matriks UAM"
        text position_long_name "Nama Jabatan Lengkap"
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
        text group_id "Ref GROUP_REF"
        bool is_active "1 Active Group per position_code"
    }

    POSITION_GROUP_MAPPING_HISTORY {
        int8 history_id PK "EXISTING - Trigger Audit"
        int8 mapping_id "Ref POSITION_GROUP_MAPPING.id"
        text operation "INSERT / UPDATE / DELETE"
    }

    %% (C) 12 TABEL BARU USULAN (NEW GOVERNANCE & MASTER PARAMETER TABLES)
    M_GENERAL_VARIABLE {
        uuid id PK "NEW - Multi-Purpose Config / LoV Table"
        varchar entity_group "Pengelompokan: UAR_FOLLOW_UP_ACTION, SYSTEM_SLA_CONFIG, dll."
        varchar variable_code "Kode unik per entity_group (UNIQUE entity_group+variable_code)"
        varchar variable_label "Label tampilan UI (9 opsi Tindak Lanjut UAR, dll.)"
        text description "Deskripsi singkat fungsi parameter/opsi"
        int sort_order "Urutan tampilan pada dropdown/UI"
        jsonb extra_config "Aturan dinamis (requiresBa, maxBaOneYear, requiresTargetRole, directAppUserRemoval)"
        boolean is_active "Flag aktif untuk filter API LoV"
        timestamptz created_at "Audit waktu buat"
        timestamptz updated_at "Audit waktu ubah"
    }

    APPLICATION_PIC_CONFIG {
        uuid id PK "NEW"
        varchar tenant_domain "Default carbon.super"
        varchar application_id "UNIQUE per tenant_domain"
        varchar drafter_uam_user_id "SoD: tidak boleh ada di AO steps"
        varchar drafter_uar_user_id "SoD: tidak boleh ada di BPO steps"
        varchar uam_period_type "QUARTERLY atau MONTHLY (default QUARTERLY)"
        varchar uar_period_type "QUARTERLY atau MONTHLY (default MONTHLY)"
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
        varchar application_id "Ref APPLICATION_REF"
        varchar position_short_name "Ref DISTINCT HR_USER.position_short_name"
        varchar position_code "Opsional kode HRIS"
        varchar role_id "Ref ROLE_REF"
        boolean is_active "Boolean Granted(true)/Not Granted(false)"
    }

    UAM_REQUEST {
        uuid id PK "NEW - FRS-M3-03 & FRS-M3-04"
        varchar request_code UK "Misal UAM-2026-Q4-001"
        varchar application_id "Ref APPLICATION_REF"
        uuid pic_config_id FK "Ref APPLICATION_PIC_CONFIG"
        varchar request_type "MATRIX_REVIEW, ACCESS_CHANGE"
        varchar review_year "Tahun Periode Aktif"
        varchar review_period "Q1..Q4 atau 01..12"
        date sla_due_date "Tgl 15 bulan N+1 (Bagian E)"
        varchar status "Draft, Pending, Returned, Approved"
        int current_step_order "0=Drafter, 1..N=AO"
        int total_steps "Total Step AO"
        int returned_from_step "Step AO asal Return (nullable)"
        int returned_to_step "Step tujuan Return = from - 1 (nullable)"
        varchar drafter_user_id "Drafter UAM"
    }

    UAM_REQUEST_ITEMS {
        uuid id PK "NEW - FRS-M3-03"
        uuid uam_request_id FK "Ref UAM_REQUEST"
        varchar item_type "MATRIX_CELL, USER_ROLE_CHANGE"
        varchar position_short_name "Ref DISTINCT HR_USER.position_short_name"
        varchar position_code "Opsional kode HRIS"
        varchar target_user_id "Opsional Ref USER_REF"
        varchar role_id "Ref ROLE_REF"
        varchar change_action "GRANT, REVOKE, MODIFY, SNAPSHOT"
        text reason "Catatan perubahan matriks"
    }

    UAM_APPROVAL_LOGS {
        uuid id PK "NEW - Active-Holder & Return Berjenjang"
        uuid uam_request_id FK "Ref UAM_REQUEST"
        int step_order "0=Drafter, 1..N=AO pelaksana"
        int returned_from_step "Diisi saat RETURN (k)"
        int returned_to_step "Diisi saat RETURN (k - 1)"
        varchar actor_user_id "Pelaku"
        varchar actor_role "DRAFTER_UAM atau AO"
        varchar action "SAVE_DRAFT, REVISE, SUBMIT, RESUBMIT, APPROVE, RETURN"
        varchar from_status "Status Lama"
        varchar to_status "Status Baru"
        text remarks "Wajib saat RETURN"
        timestamptz acted_at "Timestamp"
    }

    USER_APPLICATION_STATUS_LOGS {
        uuid id PK "NEW - FRS-M4-04 Audit Direct User-App (UAR)"
        varchar application_id "Ref APPLICATION_REF"
        varchar client_id "Ref IAM_USER_APPLICATION_ACCESS"
        varchar target_user_id "Ref IAM_USER_APPLICATION_ACCESS"
        uuid uar_campaign_id FK "Ref UAR_CAMPAIGN Approved"
        varchar previous_status "ACTIVE atau INACTIVE"
        varchar new_status "ACTIVE atau INACTIVE"
        date effective_date "Tanggal efektif"
        text reason "Alasan aktivasi/deaktivasi"
    }

    UAR_CAMPAIGN {
        uuid id PK "NEW - Referensi Bagian F (Berakhir di Approved)"
        varchar campaign_code UK "Misal UAR-2026-12-001"
        varchar application_id "Ref APPLICATION_REF"
        uuid pic_config_id FK "Ref APPLICATION_PIC_CONFIG"
        uuid baseline_uam_request_id FK "Opsional Ref UAM Approved"
        varchar review_year "Tahun Periode Aktif"
        varchar review_period "01..12 (Monthly) atau Q1..Q4"
        date sla_due_date "Tgl 15 bulan N+1 (Bagian F)"
        varchar nde_number "Referensi NDE"
        varchar status "Draft, Pending, Returned, Approved"
        int total_bpo_steps "Total Step BPO"
        varchar drafter_user_id "Drafter UAR"
        timestamptz approved_at "Waktu Final Approved"
    }

    UAR_REVIEW_ITEM {
        uuid id PK "NEW - 1 Baris per User x Role & 9 Opsi Dynamic LoV"
        uuid uar_campaign_id FK "Ref UAR_CAMPAIGN"
        varchar target_user_id "Ref USER_REF (UNIQUE campaign+user+role)"
        varchar nik_snapshot "Ref HR_USER.nik"
        varchar position_code_snapshot "Posisi Saat Review (Utuh)"
        varchar role_id "Ref ROLE_REF (1 baris per role milik user)"
        varchar app_access_status "ACTIVE atau INACTIVE"
        varchar user_category "USER_ACTIVE atau USER_REVIEW"
        varchar follow_up_action_code "Ref M_GENERAL_VARIABLE (9 opsi entity_group='UAR_FOLLOW_UP_ACTION')"
        varchar action_type "CERTIFY, DEACTIVATE_APP_USER, ACTIVATE_APP_USER"
        date effective_date "Tanggal efektif aktivasi/deaktivasi (opsional)"
        varchar target_role_name "Role tujuan (wajib utk ROLE_MODIFICATION)"
        varchar supporting_doc_ref "Ref BA Penugasan / BA Role / NDE + BA Exception"
        date supporting_doc_valid_until "Masa berlaku BA (maks. 1 tahun)"
        varchar recommendation "Snapshot label tindak lanjut saat review"
        varchar status "Draft, Pending, Returned, Approved"
        int current_bpo_step "0=Drafter, 1..N=BPO"
        int returned_from_step "Step BPO asal Return (nullable)"
        int returned_to_step "Step tujuan Return = from - 1 (nullable)"
    }

    UAR_APPROVAL_LOGS {
        uuid id PK "NEW - Active-Holder & Return Berjenjang"
        uuid uar_campaign_id FK "Ref UAR_CAMPAIGN"
        uuid uar_review_item_id FK "Opsional Ref Item"
        int step_order "0=Drafter, 1..N=BPO pelaksana"
        int returned_from_step "Diisi saat RETURN (m)"
        int returned_to_step "Diisi saat RETURN (m - 1)"
        varchar actor_user_id "Pelaku"
        varchar actor_role "DRAFTER_UAR atau BPO"
        varchar action "POPULATE, REVISE, SUBMIT, RESUBMIT, APPROVE, RETURN"
        text remarks "Wajib saat RETURN"
        jsonb affected_item_ids "Daftar UUID Item Bulk"
        timestamptz acted_at "Timestamp"
    }

    HR_USER ||--o| HR_ENTRA_USER_MAPPING : "nik"
    HR_USER ||--o{ HR_ENTRA_SYNC_JOB : "nik"
    HR_USER ||--o{ POSITION_GROUP_MAPPING : "position_code"
    POSITION_GROUP_MAPPING ||--o{ POSITION_GROUP_MAPPING_HISTORY : "mapping_id"
    GROUP_REF ||--o{ POSITION_GROUP_MAPPING : "group_id"
    USER_REF ||--o{ IAM_USER_APPLICATION_ACCESS : "user_id"
    APPLICATION_REF ||--o{ IAM_USER_APPLICATION_ACCESS : "client_id"

    APPLICATION_REF ||--o| APPLICATION_PIC_CONFIG : "application_id"
    APPLICATION_REF ||--o{ ROLE_REF : "audience"
    APPLICATION_REF ||--o{ POSITION_ROLE_MATRIX : "application_id"
    HR_USER ||--o{ POSITION_ROLE_MATRIX : "position_short_name"
    ROLE_REF ||--o{ POSITION_ROLE_MATRIX : "role_id"

    APPLICATION_PIC_CONFIG ||--|{ PIC_APPROVAL_STEPS : "AO 1..N & BPO 1..N (SoD)"
    APPLICATION_PIC_CONFIG ||--o{ PIC_CONFIG_AUDIT_LOGS : "riwayat PIC & tipe periode"
    APPLICATION_PIC_CONFIG ||--o{ UAM_REQUEST : "rantai AO"
    APPLICATION_PIC_CONFIG ||--o{ UAR_CAMPAIGN : "rantai BPO"

    UAM_REQUEST ||--|{ UAM_REQUEST_ITEMS : "perubahan matriks Position x Role"
    UAM_REQUEST ||--o{ UAM_APPROVAL_LOGS : "riwayat approval & return berjenjang"
    UAM_REQUEST ||--o{ UAR_CAMPAIGN : "baseline UAM ke UAR"

    M_GENERAL_VARIABLE ||--o{ UAR_REVIEW_ITEM : "entity_group='UAR_FOLLOW_UP_ACTION' -> follow_up_action_code"
    UAR_CAMPAIGN ||--o{ UAR_REVIEW_ITEM : "item sertifikasi & direct activate/deactivate"
    UAR_CAMPAIGN ||--o{ USER_APPLICATION_STATUS_LOGS : "dasar switch status user-app"
    IAM_USER_APPLICATION_ACCESS ||--o{ USER_APPLICATION_STATUS_LOGS : "riwayat switch (user_id, client_id)"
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

#### B. 12 Tabel Baru Usulan (*New Governance & Master Parameter Tables*)

##### 7. `m_general_variable` — *[New Table — FRS-M4-05 Multi-Purpose Master Config & Dynamic LoV]*
- **Kegunaan:** Tabel master parameter umum serbaguna (*multi-purpose config table*) yang menyimpan berbagai macam konfigurasi dan *List of Value* (LoV) aplikasi yang berbeda-beda dalam **satu tabel**, dipisahkan menggunakan kolom pengelompokan **`entity_group`** (misalnya `'UAR_FOLLOW_UP_ACTION'` untuk 9 opsi Tindak Lanjut UAR, hidup berdampingan dengan grup konfigurasi lain seperti `'APP_PERIOD_TYPE'` atau `'SYSTEM_SLA_CONFIG'`). API memfilter berdasarkan `entity_group` dan `is_active = true` serta mengurutkan berdasarkan `sort_order`.
- **Struktur Kolom & Constraints:**
  - `id` (`UUID` PK), `entity_group` (`VARCHAR(100)` NOT NULL), `variable_code` (`VARCHAR(100)` NOT NULL), `variable_label` (`VARCHAR(255)` NOT NULL), `description` (`TEXT`), `sort_order` (`INT` NOT NULL DEFAULT 0), `extra_config` (`JSONB` NOT NULL DEFAULT `'{}'`), `is_active` (`BOOLEAN` NOT NULL DEFAULT TRUE), `created_at`, `updated_at`, `created_by`, `updated_by`.
  - Constraint: `UNIQUE (entity_group, variable_code)`, Index: `idx_m_general_variable_group_active (entity_group, is_active, sort_order)`.
- **Contoh Data (*Sample Rows* — 9 opsi `UAR_FOLLOW_UP_ACTION` berdampingan dengan grup konfigurasi aplikasi lain):**

| entity_group | variable_code | variable_label | sort_order | extra_config (`JSONB`) | is_active |
| :--- | :--- | :--- | :-: | :--- | :-: |
| **`UAR_FOLLOW_UP_ACTION`** | `OK_ACCORDING_TO_ASSIGNMENT` | OK according to assignment | 1 | `{"requiresBaForUserReview":true,"maxBaOneYear":true}` | `true` |
| **`UAR_FOLLOW_UP_ACTION`** | `ROLE_MODIFICATION` | Role Modification | 2 | `{"requiresTargetRole":true,"requiresBa":true}` | `true` |
| **`UAR_FOLLOW_UP_ACTION`** | `REQUEST_EXCEPTION` | Request Exception | 3 | `{"requiresBa":true,"maxBaOneYear":true,"requiresNde":true}` | `true` |
| **`UAR_FOLLOW_UP_ACTION`** | `DELETE_ROLE` | Delete Role | 4 | `{"fullDeactivate":false}` | `true` |
| **`UAR_FOLLOW_UP_ACTION`** | `DELETE_RETIREMENT` | Delete due to retirement | 5 | `{"fullDeactivate":true}` | `true` |
| **`UAR_FOLLOW_UP_ACTION`** | `DELETE_INACTIVE_90_DAYS` | Delete for not logging in > 90 days | 6 | `{"fullDeactivate":true}` | `true` |
| **`UAR_FOLLOW_UP_ACTION`** | `DELETE_MISMATCH_UAM` | Delete because it doesn't match UAM | 7 | `{"fullDeactivate":true}` | `true` |
| **`UAR_FOLLOW_UP_ACTION`** | `DELETE_MUTATION_PROMOTION` | Delete due to mutation and/or promotion | 8 | `{"fullDeactivate":true}` | `true` |
| **`UAR_FOLLOW_UP_ACTION`** | `DELETE_USER_FROM_APPLICATION` | Delete User from Application | 9 | `{"fullDeactivate":true,"directAppUserRemoval":true}` | `true` |
| **`SYSTEM_SLA_CONFIG`** | `REPORTING_DAY_OF_NEXT_MONTH` | Tanggal SLA Pelaporan Bulan N+1 | 1 | `{"dayOfMonth":15,"timezone":"Asia/Jakarta"}` | `true` |
| **`APP_PERIOD_TYPE`** | `QUARTERLY` | Quarterly (Triwulanan) | 1 | `{"defaultFor":"UAM"}` | `true` |
| **`APP_PERIOD_TYPE`** | `MONTHLY` | Monthly (Bulanan) | 2 | `{"defaultFor":"UAR"}` | `true` |

##### 8. `application_pic_config` — *[New Table — FRS-M1-01, FRS-M1-03]*
- **Kegunaan:** Konfigurasi Drafter UAM, Drafter UAR, serta tipe periode jadwal (`uam_period_type` & `uar_period_type`: `'QUARTERLY' | 'MONTHLY'`) per aplikasi (`tenant_domain`, `application_id`). Tanpa kolom pilihan kuartal/bulan spesifik — periode aktif dievaluasi otomatis dari kalender berjalan. Aturan SoD `FRS-M1-02` memastikan `drafter_uam_user_id` tidak ada di `pic_approval_steps(AO)` dan `drafter_uar_user_id` tidak ada di `pic_approval_steps(BPO)`.
- **Contoh Data:**

| id | tenant_domain | application_id | drafter_uam_user_id | drafter_uar_user_id | uam_period_type | uar_period_type | version |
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
- **Kegunaan:** Baseline Matriks X-Y boolean (`Granted` = `is_active = true` / `Not Granted` = `false`) antara master **`Position`** (`SELECT DISTINCT TRIM(position_short_name) FROM public.hr_user WHERE position_short_name IS NOT NULL AND TRIM(position_short_name) <> '' ORDER BY position_short_name ASC`) × **`Role`** per aplikasi.
- **Contoh Data:**

| id | application_id | position_short_name | role_id | role_name_snapshot | is_active |
| :--- | :--- | :--- | :--- | :--- | :-: |
| mtx-01 | app-juliet-01 | ADMIN CASH MANAGEMENT | role-juliet-viewer | Viewer | true |
| mtx-02 | app-juliet-01 | ADMIN CASH MANAGEMENT | role-juliet-editor | Editor | true |

##### 12. `uam_request` — *[New Table — FRS-M3-04 Return Berjenjang]*
- **Kegunaan:** Header tiket UAM (`MATRIX_REVIEW`, `ACCESS_CHANGE`) dengan kolom pelacakan step aktif & return berjenjang (`current_step_order`, `returned_from_step`, `returned_to_step`).
- **Contoh Data:**

| id | request_code | request_type | review_year | review_period | status | current_step_order | total_steps | returned_from_step | returned_to_step | return_count |
| :--- | :--- | :--- | :-: | :-: | :--- | :-: | :-: | :-: | :-: | :-: |
| uam-01 | UAM-2026-12-001 | MATRIX_REVIEW | 2026 | 12 | Approved | 2 | 2 | `null` | `null` | 1 |

##### 13. `uam_request_items` — *[New Table — FRS-M3-03]*
- **Kegunaan:** Detail item perubahan matriks UAM (`MATRIX_CELL` dengan aksi `GRANT` / `REVOKE` pada pasangan `(position_short_name, role_id)` untuk perubahan centang boolean, atau `USER_ROLE_CHANGE`). *(Aksi `DEACTIVATE_APP_USER` / `ACTIVATE_APP_USER` berada pada `uar_review_item` di modul UAR).*
- **Contoh Data:**

| id | uam_request_id | item_type | position_short_name | target_user_id | role_id | change_action | reason |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| uami-1 | uam-01 | MATRIX_CELL | ADMIN CASH MANAGEMENT | `null` | role-juliet-editor | GRANT | Penambahan hak akses Editor untuk ADMIN CASH MANAGEMENT |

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

##### 15. `user_application_status_logs` — *[New Table — FRS-M4-04 Audit Direct User ↔ Application di UAR]*
- **Kegunaan:** Riwayat permanen perubahan status `ACTIVE ↔ INACTIVE` sebagai pendamping `public.iam_user_application_access` hasil keputusan UAR (`uar_campaign_id` yang telah `Approved`).
- **Contoh Data:**

| id | application_id | client_id | target_user_id | uar_campaign_id | previous_status | new_status | effective_date | reason | changed_by_user_id |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| uasl-1 | app-juliet-01 | client-juliet-prod | u-wso2-901567 | uar-01 | ACTIVE | INACTIVE | 2026-12-06 | Cuti panjang 3 bulan; Position & Role utuh | u-it-telin-01 |

##### 16. `uar_campaign` — *[New Table]*
- **Kegunaan:** Header campaign sertifikasi periodik & pengelolaan status akses langsung user per aplikasi (lanjutan dari baseline UAM), berakhir pada `Approved` untuk handover IT Telin.
- **Contoh Data:**

| id | campaign_code | application_id | baseline_uam_request_id | name | review_year | review_period | nde_number | status | total_bpo_steps |
| :--- | :--- | :--- | :--- | :--- | :-: | :-: | :--- | :--- | :-: |
| uar-01 | UAR-2026-Q4-001 | app-juliet-01 | uam-01 | Review Akses JULIET Q4 2026 | 2026 | Q4 | NDE-088/IAM/2026 | Returned | 2 |

##### 17. `uar_review_item` — *[New Table — FRS-M4-04 & FRS-M4-05 1 Baris per User × Role, 9 Opsi LoV & Return Berjenjang]*
- **Kegunaan:** Item akses pada level **1 baris per pasangan unik `(target_user_id, role_id)`** (jika satu user memiliki 3 role, tercatat 3 baris terpisah) dengan `app_access_status` (`ACTIVE`/`INACTIVE`), `user_category` (`USER_ACTIVE`/`USER_REVIEW`), **`follow_up_action_code`** (mengacu ke 9 opsi `m_general_variable.variable_code` dengan `entity_group = 'UAR_FOLLOW_UP_ACTION'`), tipe aksi `action_type` (`CERTIFY`, `DEACTIVATE_APP_USER`, `ACTIVATE_APP_USER`), `effective_date`, `target_role_name`, `supporting_doc_ref`, `supporting_doc_valid_until`, serta kolom `current_bpo_step`, `returned_from_step`, dan `returned_to_step`.
- **Contoh Data (menunjukkan `u-wso2-901234` muncul 2 baris untuk role `Viewer` dan `Editor` dengan tindak lanjut berbeda per role, serta skenario return berjenjang):**

| id | uar_campaign_id | target_user_id | role_name_snapshot | app_access_status | user_category | follow_up_action_code | action_type | status | current_bpo_step | returned_from_step | returned_to_step |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :-: | :-: | :-: |
| uari-1a | uar-01 | u-wso2-901234 | Viewer | ACTIVE | USER_ACTIVE | `OK_ACCORDING_TO_ASSIGNMENT` | CERTIFY | Approved | 2 | `null` | `null` |
| uari-1b | uar-01 | u-wso2-901234 | Editor | ACTIVE | USER_ACTIVE | `DELETE_ROLE` | CERTIFY | Approved | 2 | `null` | `null` |
| uari-2 | uar-01 | u-wso2-901567 | Editor | ACTIVE | USER_REVIEW | `DELETE_USER_FROM_APPLICATION` | DEACTIVATE_APP_USER | Returned | **1** | **2** | **1** |
| uari-3 | uar-01 | u-wso2-901888 | Approver | ACTIVE | USER_REVIEW | `ROLE_MODIFICATION` | CERTIFY | Returned | **0** | **1** | **0** |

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
