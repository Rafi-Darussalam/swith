# Swith

Web app marketplace B2B/UMKM untuk mempertemukan pemilik **bahan sisa produksi**, **barang berlebih (_overstock_)**, dan **barang bekas layak pakai** dengan pihak yang membutuhkan (UMKM, pengrajin, dan pengepul).

Swith berfokus pada dua nilai utama yang selaras dengan **SDG 8 (Decent Work and Economic Growth)**:

- **Ekonomi:** Membantu UMKM memperoleh bahan baku lebih terjangkau serta memberi pemasok pendapatan tambahan atau pengurangan biaya pembuangan limbah.
- **Lingkungan:** Memperpanjang umur guna bahan dan barang melalui prinsip ekonomi sirkular.

## Cakupan & Model Platform

- **Pengguna Sasaran:**
  - **Pemasok:** Pabrik, toko, bengkel/usaha (B2B/UMKM) dengan identitas terverifikasi Admin.
  - **Peminta:** UMKM, pengrajin, dan pengepul.
- **Model Transaksi:**
  - **Barang Berbayar:** Menggunakan pembayaran **escrow** melalui penyedia pembayaran berlisensi (dana ditahan hingga pembeli mengonfirmasi barang diterima).
  - **Barang Gratis:** Peminta dapat mengajukan permintaan tanpa pembayaran, lalu berkoordinasi langsung terkait pengambilan.
- **Cakupan Wilayah Awal:** Bandung dan sekitarnya (Jawa Barat). Pengiriman/pengambilan barang dikoordinasikan langsung oleh pemasok dan peminta di luar platform.

## Tech Stack

- **Framework:** Next.js 16 (`next@16.5.0`, App Router)
- **UI Library:** React 19 (`react@19.3.1`, `react-dom@19.3.1`)
- **Bahasa:** TypeScript 5
- **Styling & UI Primitives:** Tailwind CSS v4 (`@tailwindcss/turbopack`), `shadcn/ui` (Base UI via `@base-ui/react`), `lucide-react`
- **Database & ORM:** PostgreSQL, Prisma 7 (`prisma@7.10.1`, `@prisma/adapter-pg`, `pg`)
- **Client State / Data Fetching:** TanStack Query (`@tanstack/react-query`)
- **Testing:** Vitest (unit/integration) & Playwright (E2E)
- **Code Quality & Git Hooks:** Ultracite (`oxlint` + `oxfmt`) & Lefthook (`pre-commit`)
- **Package Manager:** `pnpm` (`pnpm@11.22.0`)

## Memulai

1. Instal dependensi (otomatis menjalankan `prisma generate` dan `lefthook install`):

```bash
pnpm install
```

2. Siapkan file `.env` dan isi `DATABASE_URL` untuk koneksi PostgreSQL.

3. Jalankan server pengembangan:

```bash
pnpm dev
```

4. Buka [http://localhost:3000](http://localhost:3000) di browser.

## Skrip yang Tersedia

| Perintah           | Deskripsi                                            |
| ------------------ | ---------------------------------------------------- |
| `pnpm dev`         | Menjalankan server pengembangan Next.js (`next dev`) |
| `pnpm build`       | Membangun aplikasi untuk produksi (`next build`)     |
| `pnpm start`       | Menjalankan server produksi (`next start`)           |
| `pnpm check`       | Memeriksa format dan lint menggunakan Ultracite      |
| `pnpm fix`         | Memperbaiki format dan lint otomatis via Ultracite   |
| `pnpm typecheck`   | Memeriksa tipe TypeScript (`tsc --noEmit`)           |
| `pnpm test`        | Menjalankan unit/integration test dengan Vitest      |
| `pnpm db:generate` | Menghasilkan Prisma Client                           |
| `pnpm db:migrate`  | Menjalankan migrasi database (`prisma migrate dev`)  |
| `pnpm db:deploy`   | Menerapkan migrasi di produksi                       |
| `pnpm db:push`     | Sinkronisasi skema Prisma ke database                |
| `pnpm db:studio`   | Membuka Prisma Studio                                |

## Struktur Proyek

```text
├── .github/workflows/     # Workflow CI (Ultracite, Typecheck, Vitest, & Playwright)
├── docs/                  # Dokumentasi inisiasi, kebutuhan, desain sistem, ADR, & panduan development
├── e2e/                   # Pengujian End-to-End (Playwright)
├── prisma/                # Skema & migrasi database Prisma
├── public/                # Aset statis
├── src/
│   ├── app/               # App Router, halaman, layout, dan styling global
│   ├── components/        # Komponen UI (shadcn/ui Base UI)
│   ├── lib/               # Utilitas & inisialisasi Prisma
│   └── types/             # Deklarasi tipe global
├── components.json        # Konfigurasi shadcn/ui (style: base-nova)
├── lefthook.yml           # Konfigurasi Git hook pre-commit
├── next.config.ts         # Konfigurasi Next.js
├── oxfmt.config.mts       # Konfigurasi formatter Oxfmt
├── oxlint.config.mts      # Konfigurasi linter Oxlint
├── package.json           # Dependensi dan skrip proyek
├── playwright.config.ts   # Konfigurasi Playwright
├── prisma7.config.ts      # Konfigurasi Prisma 7
├── tsconfig.json          # Konfigurasi TypeScript
└── vitest.config.ts       # Konfigurasi Vitest
```

## Dokumentasi

- **Inisiasi Proyek (Visi, Masalah, Ruang Lingkup):** [docs/01-initiation/](docs/01-initiation/)
- **Kebutuhan Produk & Keamanan:** [docs/02-requirements/](docs/02-requirements/)
- **Desain Sistem:** [docs/03-system-design/README.md](docs/03-system-design/README.md)
- **Panduan Development & Coding Standards:** [docs/04-development/README.md](docs/04-development/README.md)
- **Architecture Decision Records (ADR):** [docs/03-system-design/08-adr/](docs/03-system-design/08-adr/)
