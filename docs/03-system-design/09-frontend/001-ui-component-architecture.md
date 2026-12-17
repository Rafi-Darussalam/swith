# UI Component Architecture (`shadcn/ui` & Tailwind CSS v4)

**Nama project:** Swith  
**Status:** Confirmed (Keputusan `shadcn/ui` & Tailwind CSS v4 berstatus `Accepted` di [ADR-013](../08-adr/ADR-013-ui-components-shadcn-ui.md))  
**Dokumen terkait:** [002-data-fetching-and-state-management.md](./002-data-fetching-and-state-management.md), [01-architecture/003-component-architecture.md](../01-architecture/003-component-architecture.md), [08-adr/ADR-013-ui-components-shadcn-ui.md](../08-adr/ADR-013-ui-components-shadcn-ui.md)

---

## 1. Filosofi Fondasi: _Copy-and-Own_

**shadcn/ui** bukan _component library_ eksternal yang diimpor dari `node_modules`, melainkan **fondasi komponen berbasis _copy-and-own_** di atas **Radix UI Primitives** dan **Tailwind CSS v4**.

- Setiap komponen UI dihasilkan via CLI (`npx shadcn@latest add <component>`) langsung ke dalam direktori repositori `src/components/ui/`.
- Tim memiliki kepemilikan penuh atas markup, varian styling (`class-variance-authority` / `cva`), dan perilaku komponen tanpa risiko _breaking change_ tersembunyi dari pembaruan paket UI pihak ketiga.

## 2. Arsitektur Lapisan Komponen

```mermaid
flowchart TB
    Pages["App Router Pages & Layouts<br/>(RSC: src/app/**, termasuk route group (main))"] --> Features["Feature Components<br/>(src/features/{domain}/components/)<br/>Form, Tabel, Kartu Domain, Dialog Aksi"]
    Features --> Shared["Shared UI Patterns<br/>(src/components/shared/)<br/>StatusBadge, ConfirmDialog, EmptyState, InfiniteScrollSentinel, LoadMoreButton, FileUploadField"]
    Features --> Motion["Motion / Interaction Layer<br/>(src/components/motion/)<br/>Dock, transisi & animasi reusable"]
    Features --> UI["UI Primitives (shadcn/ui — Copy-and-Own)<br/>(src/components/ui/)<br/>Button, Input, Dialog, Sheet, Select, Form, Table, Badge, Toast"]
    Shared --> UI
    Motion --> UI
    UI --> BaseUI["Base UI (@base-ui/react) + Tailwind CSS v4 Tokens"]
```

| Lapisan | Lokasi | Kepemilikan & Aturan |
| --- | --- | --- |
| **UI Primitives (`shadcn/ui`)** | `src/components/ui/` | **Bebas logika bisnis & domain.** Hanya berisi primitif tampilan, varian `cva`, dan aksesibilitas Base UI. Kustomisasi dilakukan melalui token CSS atau varian eksplisit, bukan _hardcode_ logika fitur. |
| **Shared UI Patterns** | `src/components/shared/` | Komposisi lintas epic yang dapat dipakai ulang: `SiteHeader` (navbar atas: logo + tautan di desktop, logo saja di mobile), `MobileDock` (navigasi bawah khusus mobile), `StatusBadge` (status pesanan/permintaan/verifikasi), `ConfirmDialog` (konfirmasi aksi destruktif seperti tutup postingan `US-204` atau batal persetujuan `US-502`), `EmptyState`, `ErrorAlert`, serta pola katalog `ListingGrid`, sentinel `IntersectionObserver`, indikator loading-more, dan tombol `Muat lebih banyak` sebagai fallback manual. |
| **Motion / Interaction Layer** | `src/components/motion/` | Primitif animasi dan interaksi reusable berbasis `motion` (mis. `Dock` untuk navigasi bawah `MobileDock`). Tanpa logika bisnis; hanya menerima props presentasional dan mengikuti preferensi `prefers-reduced-motion`. |
| **Feature Components** | `src/features/<domain>/components/` | Komponen spesifik domain (`auth`, `profile`, `listing`, `order`, `free-request`, `notification`, `admin`). Diperbolehkan mengikat _Server Actions_, _TanStack Query hooks_, dan skema validasi Zod domain. |
| **Shared Data & Schemas** | `src/shared/schemas/`, `src/shared/data/` | Skema Zod `strict()` lintas fitur dan data referensi domain-netral (mis. Region Master `M_Region`). Data referensi bersama tidak boleh tinggal di dalam satu fitur. |

### 2.1 Route Group App Router

- `src/app/(main)/` adalah **route group** untuk halaman aplikasi yang sudah login. Ia menyediakan _shell_ bersama (navbar `SiteHeader` yang _fixed_ + navigasi bawah `MobileDock` untuk mobile, dengan kontainer konten ber-`border` dan radius atas) tanpa menambah segmen URL: `src/app/(main)/profile/page.tsx` tetap dilayani di `/profile`.
- Halaman autentikasi berdiri sendiri (`src/app/login`, `src/app/register`) dan tidak memakai _shell_ `(main)`.

## 3. Hubungan dengan Tailwind CSS v4 & Design Tokens

- **Konfigurasi:** Tailwind CSS v4 menggunakan pendekatan _CSS-first_ melalui `src/app/globals.css` (`@import "tailwindcss";` dan blok `@theme inline`).
- **Semantic Design Tokens:** Seluruh warna, radius, dan tipografi didefinisikan sebagai _CSS custom properties_ semantik (`--background`, `--foreground`, `--primary`, `--secondary`, `--muted`, `--destructive`, `--border`, `--ring`) agar seluruh komponen `shadcn/ui` dan komponen fitur konsisten secara visual.
- **Kebijakan Tema MVP 14 Hari:** Menggunakan **light-mode only** untuk menjaga kecepatan implementasi dan QA visual; struktur variabel CSS tetap dirancang agar dukungan _dark mode_ dapat diaktifkan pasca-MVP tanpa merombak kelas utilitas komponen.
- **Utilitas Kelas:** Penggabungan kelas dinamis wajib memakai helper `cn()` (`clsx` + `tailwind-merge`) di `src/lib/utils.ts`.

## 4. Strategi Kustomisasi & Pemeliharaan

1. **Modifikasi Terkendali:** Perubahan tampilan global (radius, palet warna, font) dilakukan di `globals.css` (token CSS), bukan mengedit kelas _inline_ di setiap komponen.
2. **Ekstensi Varian:** Tambahan varian (misal `Badge` status `pending`, `approved`, `disputed`) dibuat melalui `cva` di komponen pembungkus `StatusBadge` pada `components/shared/` agar `components/ui/badge.tsx` tetap bersih.
3. **Sinkronisasi CLI:** Penambahan komponen baru selalu melalui `shadcn` CLI (`components.json` mengarah ke `@/components/ui` dan `@/lib/utils`); pembaruan komponen yang sudah dikustomisasi ditinjau via `git diff` sebelum diterima.

## 5. Integrasi Formulir (`React Hook Form` + `Zod`)

Seluruh formulir kompleks Swith (registrasi `US-101`, profil usaha & revisi `US-103`/`US-105`, CRUD postingan `US-201`/`US-203`, pembuatan pesanan `US-401`, pengajuan permintaan gratis `US-501`, keputusan Admin `US-104`/`US-405`) mengikuti pola:

- **React Hook Form** + **`@hookform/resolvers/zod`** terintegrasi dengan komponen `Form` / `Field` `shadcn/ui`.
- **Single Source of Truth Skema:** Skema Zod `strict()` didefinisikan di `src/shared/schemas/` dan dipakai bersama oleh form klien (umpan balik UX instan) dan **Server Actions** (penegakan keamanan wajib di server per `SR-028`, `SR-038`, `SR-058`).
- **Pemetaan Error Server:** Ketika Server Action mengembalikan `ActionResult` gagal (`ok: false`), `fieldErrors` dipetakan langsung ke `form.setError(field, { message })`, sedangkan error tingkat bisnis (`PRICE_CHANGED`, `STALE_VERSION`, `QUOTA_EXCEEDED`, `COOLDOWN_ACTIVE`) ditampilkan melalui `ErrorAlert` atau `Toast` yang aman (`SR-024`).

## 6. Aksesibilitas & Keamanan Rendering (`SR-029`)

- **Aksesibilitas (WAI-ARIA):** Memanfaatkan perilaku bawaan Base UI (_focus trap_ pada `Dialog`/`AlertDialog`/`Sheet`, navigasi keyboard pada `Select`/`DropdownMenu`, asosiasi `aria-describedby` & `aria-invalid` pada field form error).
- **Responsif Mobile-First:** Filter katalog (`US-304`) menggunakan `Sheet` (drawer) pada viewport mobile (`390px`) dan panel samping pada desktop; tabel dashboard menggunakan wrapper _horizontal scroll_ atau _card list_ pada mobile.
- **Pencegahan XSS (`SR-029`):** Seluruh teks dari pengguna (nama usaha, deskripsi barang, catatan, alasan penolakan/sengketa) wajib dirender sebagai JSX text biasa — **dilarang** menggunakan `dangerouslySetInnerHTML`. Tautan WhatsApp (`US-503`) wajib menggunakan `rel="noopener noreferrer"` (`SR-050`).
