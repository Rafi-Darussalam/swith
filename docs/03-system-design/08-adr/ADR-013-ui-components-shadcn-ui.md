# ADR-013: shadcn/ui dan Tailwind CSS v4 sebagai Fondasi Komponen UI

- **ID:** `ADR-013`
- **Status:** `Accepted`
- **Konteks:** Swith membutuhkan antarmuka web responsif (desktop dan mobile) dengan kualitas UX tinggi dalam batas waktu MVP 14 hari, mencakup formulir kompleks (profil usaha + unggah berkas, CRUD postingan barang, checkout pesanan, permintaan gratis, panel moderasi Admin) dan komponen interaktif aksesibel (dialog konfirmasi, drawer/sheet filter mobile, toast notifikasi, tabel antrean).
- **Pernyataan Masalah:** Fondasi komponen UI dan sistem styling apa yang memungkinkan pengembangan cepat, aksesibilitas tinggi, kustomisasi penuh, dan integrasi mulus dengan validasi Zod tanpa terkunci pada library komponen eksternal yang kaku?
- **Keputusan:**
  1. **Adopsi `shadcn/ui` (_Copy-and-Own Foundation_):** Menggunakan `shadcn/ui` berbasis **Base UI (`@base-ui/react`)** sebagai fondasi komponen UI. Kode sumber komponen disalin langsung ke repositori (`src/components/ui/`) sehingga dimiliki dan dikelola penuh oleh tim — bukan diimpor sebagai paket hitam tertutup.
  2. **Styling & Design Tokens:** Menggunakan **Tailwind CSS v4** dengan _semantic CSS variables_ (`@theme` di `globals.css`). Untuk MVP 14 hari, tema difokuskan pada **light-mode only** guna meminimalkan beban QA visual, sementara struktur token CSS tetap siap mendukung _dark mode_ pasca-MVP.
  3. **Integrasi Form & Validasi:** Menggunakan **React Hook Form** bersama `@hookform/resolvers/zod` yang terintegrasi dengan komponen form `shadcn/ui`. Skema validasi Zod `strict()` dibagikan dari lapisan `shared/schemas` sehingga validasi UX klien konsisten dengan validasi wajib di Server Actions (`SR-028`, `SR-038`, `SR-058`).
  4. **Arsitektur Komponen Berlapis:** Memisahkan secara tegas `components/ui/` (primitif _copy-and-own_ dari shadcn/ui, bebas logika bisnis), `components/shared/` (pola lintas fitur seperti `EmptyState`, `StatusBadge`, `ConfirmDialog`), dan `features/<domain>/components/` (komponen fitur domain).
- **Alternatif yang Dipertimbangkan:**
  1. _MUI (Material UI) / Ant Design:_ Ditolak karena _bundle size_ besar, sistem styling _CSS-in-JS_ yang berbenturan dengan React Server Components di App Router, dan kustomisasi tampilan visual yang lebih berat.
  2. _Membangun seluruh komponen dari nol dengan Tailwind murni:_ Ditolak karena implementasi aksesibilitas WAI-ARIA (focus trap dialog, keyboard navigation select/dropdown, screen reader announcements) memakan waktu terlalu lama untuk MVP 14 hari.
  3. _Headless UI / React Aria tanpa template siap pakai:_ Aksesibel, tetapi memerlukan lebih banyak waktu styling awal dibandingkan _copy-and-own_ `shadcn/ui`.
- **Konsekuensi:**
  - _Positif:_ Kontrol penuh atas markup, aksesibilitas bawaan Base UI, kompatibel dengan Tailwind CSS v4 dan Next.js App Router, serta tidak ada _breaking change_ diam-diam dari pembaruan paket UI eksternal.
  - _Negatif / Mitigasi:_ Pembaruan komponen `shadcn/ui` harus dilakukan secara manual dan selektif; tim harus menjaga agar `components/ui/` tidak tercemar logika bisnis sehingga tetap mudah dirawat.
- **Persyaratan Terkait:** `001-project-vision.md` (`K2`, `K3`), `US-101`–`US-505`, `SR-028`, `SR-029`, `SR-038`, `SR-058`.
- **Dokumen Terkait:** [09-frontend/001-ui-component-architecture.md](../09-frontend/001-ui-component-architecture.md), [07-infrastructure/001-technology-stack.md](../07-infrastructure/001-technology-stack.md), [ADR-002](./ADR-002-web-framework-and-hosting.md).
