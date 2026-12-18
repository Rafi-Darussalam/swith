# End-to-End Testing Specification (Playwright)

**Nama project:** Swith  
**Status:** Confirmed (`ADR-015` berstatus `Accepted`)  
**Dokumen terkait:** [001-testing-strategy.md](./001-testing-strategy.md), [002-unit-and-integration-testing-vitest.md](./002-unit-and-integration-testing-vitest.md), [07-infrastructure/003-deployment-and-ci-cd.md](../07-infrastructure/003-deployment-and-ci-cd.md), [08-adr/ADR-015-e2e-testing-playwright.md](../08-adr/ADR-015-e2e-testing-playwright.md)

---

## 1. Arsitektur E2E Testing

Playwright menguji aplikasi **Next.js ter-build nyata** (`next build && next start`) yang terhubung ke **PostgreSQL uji terisolasi** dengan **Sandbox `PaymentGatewayAdapter`** (`PAYMENT_ADAPTER=sandbox`), sehingga seluruh lapisan — UI `shadcn/ui`, React Hook Form, RSC, Server Actions, TanStack Query, Route Handlers, Better Auth, dan Prisma 7 — teruji secara terpadu.

```mermaid
flowchart LR
    PW["Playwright Test Runner<br/>(Chromium Desktop + Mobile)"] -- "Browser Interaction + Cookie HttpOnly" --> APP["Next.js Production Build<br/>(NODE_ENV=test, PAYMENT_ADAPTER=sandbox)"]
    PW -- "Signed Webhook POST<br/>(/api/v1/webhooks/payment)" --> APP
    PW -- "Cron Trigger POST<br/>(/api/internal/cron/tick)" --> APP
    APP -- "Prisma 7" --> TESTDB[("Isolated Test PostgreSQL<br/>(Seed per Suite)")]
    APP -- "Mock Adapter" --> MOCKPG["Mock PaymentGatewayAdapter<br/>(Deterministik, tanpa jaringan eksternal)"]
```

## 2. Konfigurasi Browser & Playwright (`playwright.config.ts`)

| Parameter | Konfigurasi | Alasan |
| --- | --- | --- |
| **Proyek Browser (CI PR)** | `chromium-desktop` (`1280×720`) & `chromium-mobile` (`390×844`) | Memastikan UI UMKM responsif di desktop & layar HP tanpa memperpanjang durasi CI MVP 14 hari. Firefox/WebKit opsional pasca-MVP. |
| **Base URL** | `http://127.0.0.1:3000` (dijalankan via `webServer` terhadap `next start`) | Menguji perilaku production build sebenarnya (termasuk penyamaran error Server Action dan header keamanan). |
| **Retries** | `0` di lokal; `1` di CI | Menjaga keandalan CI sekaligus mendeteksi _flaky test_. |
| **Workers** | `1` di CI (atau per-suite terisolasi) | Menghindari tabrakan state stok/transaksi antar skenario pada DB uji tunggal. |
| **Trace / Screenshot / Video** | `trace: 'retain-on-failure'`, `screenshot: 'only-on-failure'`, `video: 'retain-on-failure'` | Menghemat penyimpanan CI saat lulus, namun memberi bukti penuh untuk debugging saat gagal. |

## 3. Organisasi File Test

```text
e2e/
└── admin/
    ├── fixtures.ts
    ├── admin-access.e2e.test.ts
    ├── admin-dashboard.e2e.test.ts
    ├── admin-verification.e2e.test.ts
    ├── admin-dispute.e2e.test.ts
    └── admin-settlement-retry.e2e.test.ts
```

Rencana struktur penuh lintas-epic:

```text
tests/e2e/
├── global.setup.ts          # Reset DB uji, seed master wilayah & akun peran, simpan storageState
├── fixtures/
│   ├── auth.fixture.ts      # Context siap pakai: visitor, requester, supplier, admin
│   ├── webhook.helper.ts    # Helper kirim signed webhook pembayaran & settlement
│   └── files/               # Berkas fixture sah (sample.jpg, sample.pdf) & tidak sah (fake.jpg)
├── e1-account-verification.spec.ts
├── e2-listing-management.spec.ts
├── e3-catalog-discovery.spec.ts
├── e4-paid-order-escrow.spec.ts
├── e5-free-item-request.spec.ts
└── security-boundaries.spec.ts
```

## 4. Critical User Journeys (Berdasarkan User Stories & Acceptance Criteria)

Seluruh skenario E2E diturunkan langsung dari `002-user-story.md`, `003-acceptance-criteria.md`, dan `004-security-requirements.md` (tanpa mengarang fitur di luar cakupan MVP):

| Suite | Cakupan User Stories / SR | Skenario Kritis yang Diuji |
| --- | --- | --- |
| **E1 — Akun & Verifikasi** | `US-101`, `US-102`, `US-103`, `US-104`, `US-105`, `SR-001`, `SR-002`, `SR-025`, `SR-026`, `SR-034`, `SR-042` | Registrasi Pemasok & Peminta; login & logout menghapus sesi + membersihkan cache klien; Pemasok melengkapi profil + unggah berkas JPG/PDF; Admin meninjau antrean verifikasi, mengunduh berkas privat, dan menyetujui/menolak (alasan wajib); Pemasok langsung mendapat akses pasca-verifikasi tanpa login ulang (`SR-034`); revisi profil memerlukan verifikasi kata sandi saat ini (`SR-042`). |
| **E2 — Pengelolaan Barang** | `US-201`, `US-202`, `US-203`, `US-204`, `SR-057`, `SR-059`, `SR-060`, `SR-061` | Pemasok terverifikasi membuat postingan berbayar & gratis dengan unggah foto JPG/PNG; mengedit informasi & stok barang; verifikasi penguncian `listingType`/`unit` saat ada transaksi aktif (`SR-057`); menutup postingan dan memverifikasi penolakan otomatis permintaan gratis `pending` (`SR-061`). |
| **E3 — Katalog & Penemuan** | `US-301`, `US-302`, `US-303`, `US-304`, `SR-027`, `SR-054`, `SR-062` | Pengunjung tanpa login menelusuri katalog barang aktif, memfilter berdasarkan jenis (`paid`/`free`), kategori, kecamatan, dan kata kunci; membuka detail barang tanpa kebocoran nomor WhatsApp, rekening, atau berkas verifikasi (`SR-027`, `SR-062`). |
| **E4 — Transaksi Berbayar & Escrow** | `US-401`, `US-402`, `US-403`, `US-404`, `US-405`, `US-407`, `US-408`, `SR-401-02`, `SR-402-03` | Peminta membuat pesanan (stok berkurang atomik); deteksi perubahan harga `PRICE_CHANGED` sebelum pesanan terbentuk; simulasi checkout via Mock `PaymentGatewayAdapter` + kirim _signed webhook_ `paid`; verifikasi kontak WA terbuka hanya setelah `paid` dan notifikasi in-app diterima (`US-408`); alur konfirmasi penerimaan (`US-403`) + payout; alur laporan masalah (`US-405`) hingga keputusan final Admin (`release_to_supplier` / `refund_to_requester`); riwayat pesanan berpaginasi (`US-407`). |
| **E5 — Barang Gratis** | `US-501`, `US-502`, `US-503`, `US-504`, `US-505`, `SR-046`, `SR-050`, `SR-051` | Peminta mengajukan permintaan gratis; Pemasok melihat agregasi notifikasi (`US-504`) dan menyetujui permintaan (stok berkurang atomik); kedua pihak mengakses tautan WhatsApp `wa.me` hanya saat status `approved` (`SR-050`, `SR-051`); pembatalan persetujuan memulihkan stok dan menutup kembali akses kontak WA; pembatalan oleh Peminta (`US-505`). |
| **Security & Access Boundaries** | `SR-004`, `SR-026`, `SR-030`, `SR-054`, `SR-055`, `SR-060` | Pemasok belum terverifikasi ditolak membuat postingan (`SR-060`); Peminta tidak dapat mengakses panel Admin atau berkas verifikasi milik orang lain (`404`/`403`, `SR-026`, `SR-030`); Admin ditolak mengakses `/api/v1/files/verification` yang bukan haknya hanya bila bukan Admin, dan ditolak mengakses fitur profil/pesanan transaksi (`SR-030`); header `X-Frame-Options: DENY` & `Cache-Control: no-store, private` terpasang. |

## 5. Pengujian Autentikasi (`storageState`)

- `global.setup.ts` melakukan login nyata melalui UI/endpoint Better Auth (`/api/auth/sign-in/email`) untuk 3 akun seed utama (`admin`, `verifiedSupplier`, `completeRequester`) dan menyimpan cookie `HttpOnly` masing-masing ke file terisolasi (`tests/e2e/.auth/*.json`, di-gitignore).
- Fixture `auth.fixture.ts` membuat `BrowserContext` berbeda per peran dalam satu skenario multi-aktor (misal Peminta memesan di `requesterPage`, lalu Pemasok menyetujui di `supplierPage`, lalu Admin memutus sengketa di `adminPage`).
- Suite khusus `e1-account-verification.spec.ts` tetap menguji alur registrasi, login gagal, dan logout dari konteks browser bersih tanpa `storageState`.

## 6. Isolasi Database & Manajemen Data Uji

- Sebelum seluruh suite berjalan, `global.setup.ts` menjalankan `prisma migrate deploy` pada `TEST_DATABASE_URL`, membersihkan tabel transaksional, lalu menjalankan skrip seed deterministik:
  1. Master wilayah Kota Bandung (`ADR-010`).
  2. Akun Admin (via mekanisme setara `scripts/create-admin.ts`, `SR-014`).
  3. Akun Pemasok terverifikasi, Pemasok belum terverifikasi, dan Peminta dengan profil lengkap.
- Setiap file `*.spec.ts` membuat entitas barang/pesanan/permintaan baru yang unik (atau me-reset data transaksional pada `beforeEach`) agar pengujian tidak saling bergantung pada urutan eksekusi.

## 7. Integrasi CI (GitHub Actions)

Pada setiap Pull Request ke `master`:

1. Jalankan _service container_ PostgreSQL 16 + `prisma migrate deploy`.
2. Build aplikasi Next.js (`NODE_ENV=production`, `PAYMENT_ADAPTER=sandbox`) dan jalankan `npx playwright test`.
3. Jika ada test gagal, unggah folder `playwright-report/` dan `test-results/` (berisi trace, screenshot, dan video `retain-on-failure`) sebagai _GitHub Actions Artifact_ dengan retensi 7 hari.
