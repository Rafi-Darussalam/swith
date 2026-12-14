# Swith

Swith adalah web marketplace B2B/UMKM yang mempertemukan pemilik **bahan sisa produksi**, **barang berlebih (_overstock_)**, dan **barang bekas layak pakai** dengan pihak yang membutuhkan, seperti UMKM, pengrajin, dan pengepul.

Swith mengangkat dua nilai yang selaras dengan **SDG 8 (Decent Work and Economic Growth)**:

- **Ekonomi:** membantu UMKM memperoleh bahan baku dengan harga lebih terjangkau serta memberi pemasok potensi pendapatan tambahan atau pengurangan biaya pembuangan.
- **Lingkungan:** memperpanjang umur guna bahan dan barang melalui prinsip ekonomi sirkular.

## Cakupan Produk

- **Pengguna:** pemasok (pabrik, toko, bengkel, dan usaha/UMKM) serta peminta (UMKM, pengrajin, dan pengepul).
- **Barang:** bahan sisa produksi, stok berlebih, dan barang bekas yang masih layak pakai.
- **Transaksi:** rancangan produk mencakup barang berbayar dengan mekanisme escrow dan barang gratis yang dikoordinasikan langsung.
- **Wilayah awal:** Bandung dan sekitarnya, Jawa Barat.
- **Logistik:** pengiriman atau pengambilan barang dikoordinasikan oleh pemasok dan peminta di luar platform.

Detail kebutuhan dan batasan produk tersedia di [dokumentasi kebutuhan](docs/02-requirements/).

## Di Luar Cakupan (Out of Scope)

Hal-hal berikut bukan bagian dari cakupan Swith saat ini:

- **Pengiriman dan logistik:** pengaturan pengiriman atau pengambilan barang dilakukan sendiri oleh pemasok dan peminta di luar platform.
- **Platform sebagai pemegang dana:** pembayaran escrow untuk barang berbayar menggunakan penyedia pembayaran berlisensi; Swith tidak menahan atau mengelola dana pengguna secara mandiri.
- **Konsumen individu dan barang rumah tangga umum:** target platform adalah transaksi B2B/UMKM, bukan marketplace barang bekas rumah tangga untuk konsumen individu.
- **Limbah berbahaya (B3):** tidak diterima karena memerlukan perizinan khusus dan memiliki risiko penanganan.
- **Ekspansi nasional:** cakupan awal dibatasi pada Bandung dan sekitarnya, Jawa Barat.

## Tech Stack

- **Framework:** Next.js 16 (App Router)
- **UI:** React 19, Tailwind CSS v4, shadcn/ui dengan Base UI, dan Lucide
- **Bahasa:** TypeScript 5
- **Database & ORM:** PostgreSQL dan Prisma 7
- **Client data:** TanStack Query
- **Authentication:** Better Auth
- **Testing:** Vitest untuk unit/integration test dan Playwright untuk E2E test
- **Code quality:** ESLint, Prettier, serta Lefthook
- **Package manager:** pnpm

## Memulai

### Prasyarat

- Node.js yang kompatibel dengan versi Next.js dan Prisma pada proyek.
- pnpm sesuai versi yang tercantum pada field `packageManager` di `package.json`.
- PostgreSQL untuk database lokal.

### Instalasi

1. Clone repository dan masuk ke direktori proyek.
2. Instal dependensi:

   ```bash
   pnpm install
   ```

3. Salin `.env.example` menjadi `.env`, lalu isi variabel berikut:

   | Variabel | Keterangan |
   | --- | --- |
   | `DATABASE_URL` | Connection string PostgreSQL |
   | `BETTER_AUTH_SECRET` | Secret untuk Better Auth |
   | `BETTER_AUTH_URL` | Base URL aplikasi lokal, biasanya `http://localhost:3000` |

4. Terapkan migrasi database untuk lingkungan pengembangan:

   ```bash
   pnpm db:migrate
   ```

5. Jalankan development server:

   ```bash
   pnpm dev
   ```

6. Buka [http://localhost:3000](http://localhost:3000).

## Perintah

| Perintah | Keterangan |
| --- | --- |
| `pnpm dev` | Menjalankan development server Next.js |
| `pnpm build` | Membuat production build |
| `pnpm start` | Menjalankan production build |
| `pnpm check` | Memeriksa lint dan format dengan ESLint dan Prettier |
| `pnpm fix` | Memperbaiki lint dan format secara otomatis |
| `pnpm lint` | Menjalankan ESLint |
| `pnpm format` | Memformat kode dengan Prettier |
| `pnpm typecheck` | Memeriksa tipe TypeScript |
| `pnpm test` | Menjalankan Vitest dalam mode watch |
| `pnpm exec vitest run` | Menjalankan Vitest sekali tanpa watch |
| `pnpm exec playwright test` | Menjalankan suite Playwright yang dikonfigurasi |
| `pnpm db:generate` | Menghasilkan Prisma Client |
| `pnpm db:migrate` | Membuat dan menerapkan migrasi database lokal |
| `pnpm db:deploy` | Menerapkan migrasi yang sudah tersedia |
| `pnpm db:push` | Menyinkronkan skema Prisma tanpa membuat file migrasi |
| `pnpm db:studio` | Membuka Prisma Studio |

### Status pengujian

Vitest dan Playwright telah dipilih sebagai framework pengujian proyek. Namun, konfigurasi atau workflow yang berhasil dijalankan belum otomatis berarti seluruh alur bisnis Swith sudah memiliki test coverage. Pada branch `master` saat README ini diperbarui, contoh E2E Playwright yang tersedia masih berupa contoh bawaan yang menguji situs dokumentasi Playwright, bukan user journey Swith.

Lihat [ADR-014](docs/03-system-design/08-adr/ADR-014-unit-testing-vitest.md) untuk keputusan Vitest dan [ADR-015](docs/03-system-design/08-adr/ADR-015-e2e-testing-playwright.md) untuk keputusan Playwright. Status implementasi pipeline dapat berubah melalui pull request terkait.

## Struktur Proyek

```text
├── .github/workflows/     # Workflow CI
├── docs/                  # Dokumentasi produk dan engineering
├── e2e/                   # Pengujian end-to-end Playwright
├── prisma/                # Skema dan migrasi Prisma
├── src/
│   ├── app/               # Next.js App Router, halaman, layout, dan styling
│   ├── components/        # Komponen UI
│   ├── lib/               # Utilitas dan inisialisasi bersama
│   └── types/             # Deklarasi tipe
├── components.json        # Konfigurasi shadcn/ui
├── lefthook.yml           # Konfigurasi Git hooks
├── next.config.ts         # Konfigurasi Next.js
├── package.json           # Dependensi dan scripts
├── playwright.config.ts   # Konfigurasi Playwright
├── prisma7.config.ts      # Konfigurasi Prisma 7
├── tsconfig.json          # Konfigurasi TypeScript
└── vitest.config.ts       # Konfigurasi Vitest
```

## Dokumentasi

- [Inisiasi proyek](docs/01-initiation/) — visi, masalah, dan ruang lingkup.
- [Kebutuhan produk dan keamanan](docs/02-requirements/).
- [Desain sistem](docs/03-system-design/README.md).
- [Architecture Decision Records](docs/03-system-design/08-adr/).
- [Panduan development dan coding standards](docs/04-development/README.md).
