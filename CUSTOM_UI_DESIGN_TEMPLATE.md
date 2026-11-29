# Standard UI & Design System Guidelines: Custom UAM & UAR Features
**WSO2 Identity Server Console (`apps/console`)**

Panduan standar arsitektur UI, layout, serta katalog komponen baku untuk pengembangan dan refactoring halaman custom User Access Management (UAM) dan User Access Review (UAR) agar selaras 100% dengan visual dan perilaku native WSO2 Identity Server Console.

---

## 1. Hierarki Layout Standar (Standard Layout Hierarchy)

Semua halaman di WSO2 Console mengikuti struktur bertingkat standar. Komponen layout luar mengelola header halaman dan breadcrumb, sedangkan area konten menggunakan segment terisolasi (`EmphasizedSegment`) atau tata letak daftar (`ListLayout`).

```text
+-----------------------------------------------------------------------------------+
| PageLayout (title, description, action, backButton)                              |
|                                                                                   |
|  +-----------------------------------------------------------------------------+  |
|  | ListLayout (showTopActionPanel, search, filter, pagination, sorting)        |  |
|  |  +-----------------------------------------------------------------------+  |  |
|  |  | DataTable / Custom Table Container                                   |  |  |
|  |  |  [ TableHeaderCell | TableRow | TableCell | StatusLabel / Chip ]      |  |  |
|  |  +-----------------------------------------------------------------------+  |  |
|  +-----------------------------------------------------------------------------+  |
|                                                                                   |
|  -- ATAU TAMPILAN DASHBOARD / CARD / TAB --                                       |
|                                                                                   |
|  +-----------------------------------------------------------------------------+  |
|  | EmphasizedSegment (padded container dengan border & shadow bawaan tema)    |  |
|  |  +-----------------------------------------------------------------------+  |  |
|  |  | Grid / Box Layout                                                     |  |  |
|  |  |  [ KPI Summary Card / ResourceTab / Form Field ]                       |  |  |
|  |  +-----------------------------------------------------------------------+  |  |
|  +-----------------------------------------------------------------------------+  |
+-----------------------------------------------------------------------------------+
```

---

## 2. Katalog Komponen Wajib & Import Path

| Nama Komponen | Package Sumber | Fungsi & Deskripsi | Kapan Harus Menggunakan |
|---|---|---|---|
| `PageLayout` | `@wso2is/react-components` | Wrapper paling luar halaman console dengan header, deskripsi, action button utama, dan back button. | Wajib di setiap root page component. |
| `EmphasizedSegment` | `@wso2is/react-components` | Container card/panel dengan background, border, dan padding standar WSO2IS. | Untuk pembungkus form, sekson statistik, atau widget dashboard. |
| `ListLayout` | `@wso2is/react-components` | Container tata letak tabel lengkap dengan fungsi top search bar, sorting, dan paginasi. | Untuk daftar data/resource utama (seperti daftar request UAR, daftar pengguna). |
| `DataTable` | `@wso2is/react-components` | Tabel data standar dengan dukungan kolom custom, sorting, dan baris aksi. | Untuk menampilkan daftar data dalam bentuk tabel terstruktur. |
| `PrimaryButton` | `@wso2is/react-components` | Tombol utama berwarna aksen tema (orange/primary). | Untuk CTA utama seperti "Buat Request UAR", "Submit", atau "Simpan". |
| `DangerButton` | `@wso2is/react-components` | Tombol peringatan/bahaya berwarna merah. | Untuk tindakan destruktif seperti "Delete" atau "Revoke Access". |
| `LinkButton` | `@wso2is/react-components` | Tombol transparan berupa tautan/link. | Untuk action sekunder seperti "Batal", "Tutup", atau "Kembali". |
| `EmptyPlaceholder` | `@wso2is/react-components` | Tampilan placeholder saat data kosong, loading, atau error. | Saat list data kosong atau pencarian tidak menghasilkan data. |
| `ContentLoader` | `@wso2is/react-components` | Indikator memuat konten / spinner bawaan console. | Saat data SWR / API call sedang diproses (state loading). |
| `ConfirmationModal` | `@wso2is/react-components` | Modal konfirmasi dialog standar console. | Untuk meminta konfirmasi sebelum eksekusi aksi penting (misal: Submit/Approve/Return). |
| `Heading` | `@wso2is/react-components` | Komponen judul/header standar yang mengikuti skala tipografi tema. | Untuk judul seksi di dalam halaman atau modal. |
| `ResourceTab` | `@wso2is/react-components` | Tab navigasi konten horizontal. | Untuk memisah tampilan detail menjadi beberapa sub-halaman/kategori. |
| `Box`, `Card`, `Grid`, `Typography`, `Chip`, `Alert` | `@oxygen-ui/react` | Komponen UI atomik & grid berbasis Oxygen UI (MUI v5 wrapper WSO2). | Untuk tata letak grid responsif, badge status, alert box, dan teks ringkas. |

---

## 3. Blueprint Template Siap Pakai (Code Snippets)

### Template A — List & Audit Table Page (untuk UAR)

```tsx
import {
    ConfirmationModal,
    ContentLoader,
    EmptyPlaceholder,
    EmphasizedSegment,
    ListLayout,
    PageLayout,
    PrimaryButton
} from "@wso2is/react-components";
import Box from "@oxygen-ui/react/Box";
import Chip from "@oxygen-ui/react/Chip";
import MenuItem from "@oxygen-ui/react/MenuItem";
import TextField from "@oxygen-ui/react/TextField";
import Typography from "@oxygen-ui/react/Typography";
import React, { FunctionComponent, ReactElement, useState } from "react";

export const AuditTableTemplate: FunctionComponent = (): ReactElement => {
    const [ isLoading, setIsLoading ] = useState<boolean>(false);
    const [ showConfirmModal, setShowConfirmModal ] = useState<boolean>(false);

    if (isLoading) {
        return <ContentLoader />;
    }

    return (
        <PageLayout
            title="User Access Review (UAR)"
            description="Review dan sertifikasi ulang hak akses aplikasi pengguna."
            action={
                (<PrimaryButton onClick={ () => console.log("Create UAR") }>
                    Buat Request UAR
                </PrimaryButton>)
            }
            data-componentid="uar-page-layout"
        >
            <ListLayout
                showTopActionPanel={ true }
                showPagination={ true }
                totalListSize={ 10 }
                data-componentid="uar-list-layout"
            >
                <EmphasizedSegment padded="very">
                    { /* Isi tabel / data list UAR */ }
                    <Typography variant="h6">Audit Data Request</Typography>
                </EmphasizedSegment>
            </ListLayout>

            <ConfirmationModal
                open={ showConfirmModal }
                onClose={ () => setShowConfirmModal(false) }
                type="warning"
                assertionHint="Konfirmasi perubahan status UAR"
                primaryActionText="Konfirmasi"
                secondaryActionText="Batal"
                onSecondaryActionClick={ () => setShowConfirmModal(false) }
                onPrimaryActionClick={ () => setShowConfirmModal(false) }
                data-componentid="uar-confirmation-modal"
            >
                <ConfirmationModal.Header>
                    Konfirmasi Tindakan Review
                </ConfirmationModal.Header>
                <ConfirmationModal.Message attached warning>
                    Apakah Anda yakin ingin memproses item akses yang dipilih?
                </ConfirmationModal.Message>
            </ConfirmationModal>
        </PageLayout>
    );
};
```

---

### Template B — Executive Summary & Dashboard Page

```tsx
import { EmphasizedSegment, PageLayout } from "@wso2is/react-components";
import Box from "@oxygen-ui/react/Box";
import Button from "@oxygen-ui/react/Button";
import Card from "@oxygen-ui/react/Card";
import CardContent from "@oxygen-ui/react/CardContent";
import Grid from "@oxygen-ui/react/Grid";
import Typography from "@oxygen-ui/react/Typography";
import React, { FunctionComponent, ReactElement } from "react";

export const ExecutiveSummaryTemplate: FunctionComponent = (): ReactElement => {
    return (
        <PageLayout
            title="Executive Summary & Dashboard"
            description="Ringkasan metrik kepatuhan UAM & UAR secara real-time."
            data-componentid="executive-summary-page-layout"
        >
            <Grid container spacing={ 3 }>
                <Grid item xs={ 12 } sm={ 6 } md={ 3 }>
                    <EmphasizedSegment>
                        <Typography color="text.secondary" variant="body2">
                            Total Pengajuan UAM
                        </Typography>
                        <Typography variant="h3" sx={ { mt: 1 } }>
                            128
                        </Typography>
                    </EmphasizedSegment>
                </Grid>
                <Grid item xs={ 12 } sm={ 6 } md={ 3 }>
                    <EmphasizedSegment>
                        <Typography color="text.secondary" variant="body2">
                            Menunggu Approval
                        </Typography>
                        <Typography variant="h3" color="warning.main" sx={ { mt: 1 } }>
                            14
                        </Typography>
                    </EmphasizedSegment>
                </Grid>
            </Grid>
        </PageLayout>
    );
};
```

---

### Template C — Detail / Form Page

```tsx
import { EmphasizedSegment, PageLayout, PrimaryButton, ResourceTab } from "@wso2is/react-components";
import Box from "@oxygen-ui/react/Box";
import TextField from "@oxygen-ui/react/TextField";
import Typography from "@oxygen-ui/react/Typography";
import React, { FunctionComponent, ReactElement } from "react";

export const FormDetailTemplate: FunctionComponent = (): ReactElement => {
    const panes = [
        {
            menuItem: "General Info",
            render: () => (
                <EmphasizedSegment padded="very">
                    <Box component="form">
                        <TextField fullWidth label="Nama Request" margin="normal" />
                        <TextField fullWidth label="Tahun" margin="normal" />
                    </Box>
                </EmphasizedSegment>
            )
        }
    ];

    return (
        <PageLayout
            title="Detail Request Access Review"
            description="Informasi lengkap dan formulir evaluasi akses."
            data-componentid="form-detail-page-layout"
        >
            <ResourceTab panes={ panes } />
        </PageLayout>
    );
};
```

---

## 4. Aturan Styling, Typography, & Spacing

1. **Gunakan Oxygen UI & MUI Theme Tokens:**
   - Gunakan `color="text.secondary"`, `color="primary.main"`, `bgcolor="background.paper"`, `borderColor="divider"`.
   - **Dilarang keras** menggunakan hex colors mentah seperti `#ffffff`, `#5478bc`, atau inline style berlebihan.
2. **Standard Spacing Grid:**
   - Gunakan prop `spacing` pada Oxygen UI `<Grid spacing={ 2 } />` atau prop `gap={ 2 }` pada `<Box />`.
   - Gunakan `padded="very"` atau `padded` pada `<EmphasizedSegment />`.
3. **Typography Standards:**
   - Gunakan variant Oxygen UI Typography: `variant="h3"` untuk judul seksi utama, `variant="h5"` / `variant="h6"` untuk judul sub-seksi, `variant="body2"` atau `variant="caption"` untuk petunjuk/keterangan pembantu.
4. **Interactive Component Identification:**
   - Setiap elemen interaktif wajib menyertakan atribut `data-componentid="<feature>-<component>-<action>"` sesuai standar `IdentifiableComponentInterface` WSO2.
