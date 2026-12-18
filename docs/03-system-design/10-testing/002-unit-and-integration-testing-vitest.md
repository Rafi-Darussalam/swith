# Unit & Integration Testing Specification (Vitest)

**Nama project:** Swith  
**Status:** Confirmed (`ADR-014` berstatus `Accepted`)  
**Dokumen terkait:** [001-testing-strategy.md](./001-testing-strategy.md), [003-e2e-testing-playwright.md](./003-e2e-testing-playwright.md), [07-infrastructure/003-deployment-and-ci-cd.md](../07-infrastructure/003-deployment-and-ci-cd.md), [08-adr/ADR-014-unit-testing-vitest.md](../08-adr/ADR-014-unit-testing-vitest.md)

---

## 1. Konfigurasi Vitest

Vitest dikonfigurasi melalui `vitest.config.ts` dengan dua _workspace project_ terpisah agar pengembang dapat menjalankan unit test instan secara lokal dan menjalankan integration test secara terpisah di CI:

| Properti | Project `unit` | Project `integration` |
| --- | --- | --- |
| **Pattern File** | `src/**/*.unit.test.ts`, `src/**/*.unit.test.tsx` | `src/**/tests/**/*.integration.test.ts`, `test/integration/**/*.integration.test.ts` |
| **Environment** | `node` (default); `jsdom` hanya per-file via directive `// @vitest-environment jsdom` untuk komponen klien kompleks | `node` |
| **Setup File** | `test/setup/unit.setup.ts` | `test/setup/integration.setup.ts` (cek `TEST_DATABASE_URL`, migrasi Prisma, helper `truncateAllTables`) |
| **Eksekusi Paralel** | Penuh (_multi-thread_) | `fileParallelism: false` (sekuensial antar file untuk mencegah konflik `TRUNCATE` DB uji) |
| **Path Alias** | Sinkron dengan `tsconfig.json` (`@/*` → `src/*`) melalui `vite-tsconfig-paths` | Sinkron dengan `tsconfig.json` |

## 2. Konvensi Penamaan & Organisasi Test

- **Co-located Unit Tests:** Diletakkan berdampingan dengan modul yang diuji di bawah `src/`:
  - `src/shared/schemas/listing.schema.unit.test.ts`
  - `src/modules/order/order-state-machine.unit.test.ts`
  - `src/modules/storage/magic-bytes.unit.test.ts`
  - `src/modules/free-request/whatsapp-link.unit.test.ts`
- **Dedicated Integration Tests:** Diletakkan di `src/<module>/tests/` untuk integration test dengan implementation owner; `test/integration/` untuk test lintas-modul:
  - `src/lib/tests/rate-limit.integration.test.ts`
  - `src/modules/profile/tests/profile-verification.integration.test.ts`
  - `src/modules/order/tests/dispute-settlement.integration.test.ts`
  - `test/integration/listing-concurrency.integration.test.ts`
  - `test/integration/order-escrow-webhook.integration.test.ts`
  - `test/integration/free-request-quota-expiry.integration.test.ts`
  - `test/integration/security-access-control.integration.test.ts`

## 3. Cakupan Lapisan Aplikasi

Tidak semua komponen atau fungsi wajib memiliki unit test. Berikut pemetaan cakupan yang wajib vs opsional/dikecualikan:

| Lapisan | Wajib Diuji di Vitest? | Jenis Test & Fokus Verifikasi |
| --- | --- | --- |
| **Shared Zod Schemas (`src/shared/schemas/`)** | **Wajib** | Unit: validasi daftar putih, penolakan field kendali _mass assignment_ (`role`, `status`, `verifiedAt`, `totalAmount` — `SR-028`, `SR-038`, `SR-049`, `SR-058`), parsing bilangan bulat ketat (`SR-049`, `SR-401-02`, `SR-407-01`). |
| **Pure Domain Helpers & State Machines** | **Wajib** | Unit: aturan transisi status pesanan & permintaan gratis, validasi _magic bytes_ JPG/PNG/PDF (`SR-025`, `SR-059`), pembentuk tautan `wa.me` anti-injeksi (`SR-050`), mapper `DomainError` → `ActionResult`/`HttpError` (`SR-024`). |
| **Security Guards & Action Wrapper** | **Wajib** | Unit + Integration: validasi Origin/CSRF (`SR-035`), pengecekan sesi DB tanpa cookieCache (`SR-034`), role/verification gate (`SR-030`, `SR-060`), rate limit `rate_limit_buckets` (`SR-001`, `SR-016`, `SR-031`, `SR-041`, `SR-044`). |
| **Domain Services (`src/modules/*`)** | **Wajib** | Unit (mock adapter pembayaran/storage) + Integration (PostgreSQL uji): transaksi stok atomik `SELECT ... FOR UPDATE`, _optimistic locking_ `version` (`SR-047`), _partial unique index_ (`SR-039`, `SR-043`, `SR-044`), `expectedUnitPrice` snapshot (`SR-401-02`), penutupan barang menolak permintaan `pending` (`SR-046`, `SR-061`), evaluasi expiry runtime 14 hari (`SR-053`), idempotensi webhook & settlement (`SR-402-04`), keputusan sengketa satu kali (`SR-405-02`). |
| **Route Handlers (Webhook, Cron, Upload/Download, Selective GET)** | **Wajib (selektif)** | Integration: verifikasi signature webhook _fail-closed_ (`SR-402-03`), `X-Cron-Secret` _constant-time_, `Cache-Control: no-store, private` (`SR-054`), otorisasi unduhan file privat (`SR-026`). |
| **Komponen Klien Kompleks** | **Opsional** | Unit (`jsdom` + `@testing-library/react`): hanya jika ada logika state klien kompleks yang terisolasi (misal kalkulasi filter multi-param atau hook optimistik notifikasi). |
| **UI Primitives (`src/components/ui/`), Layouts, Pages RSC** | **Dikecualikan** | Tidak di-unit-test di Vitest; diverifikasi melalui typecheck, build, dan Playwright E2E (`ADR-015`). |

## 4. Strategi Mocking & Isolasi Dependensi

1. **Adapter Eksternal:** `PaymentGatewayAdapter` (`ADR-019`) dan `StorageAdapter` (`ADR-005`) diinjeksi melalui _dependency injection_ ke Domain Services sehingga mudah diganti dengan _fake/mock_ deterministik (`vi.fn()`) pada unit dan integration test.
2. **Waktu / Jam Sistem:** Logika kedaluwarsa (`60` menit pembayaran `US-402`, `7` hari auto-confirm `US-406`, `10` menit jeda batal `SR-044`, `14` hari expiry permintaan gratis `SR-053`) menerima `clock: () => Date` atau memakai `vi.useFakeTimers()` agar dapat diuji secara deterministik tanpa menunggu waktu nyata.
3. **Isolasi Database Integration:** Setiap file integration test menjalankan `beforeEach` yang membersihkan tabel transaksional (`TRUNCATE ... RESTART IDENTITY CASCADE`) kecuali master wilayah (`regencies`, `districts`) yang di-seed sekali di `beforeAll`.
4. **Aturan Anti-Mock Berlebihan:** Jangan me-mock Prisma pada pengujian konkurensi, constraint unik, atau stok; jalankan terhadap PostgreSQL uji agar _race condition_ benar-benar teruji (misal `Promise.all` dua permintaan bersamaan untuk stok sisa `1`).

## 5. Utilitas Uji & Konfigurasi Coverage

- **Testing Utilities (`test/helpers/`):**
  - `factories.ts`: pembuat data deterministik (`createVerifiedSupplier`, `createCompleteRequester`, `createActiveListing`, `createPaidOrder`).
  - `db.ts`: koneksi Prisma 7 khusus `TEST_DATABASE_URL` dan helper `resetTransactionalTables()`.
  - `webhook.ts`: pembangkit header `x-callback-token` dan payload webhook sesuai spesifikasi adapter Xendit/uji.
- **Konfigurasi Coverage (`@vitest/coverage-v8`):**
  - Target minimum terfokus: **≥80% lines & branches** pada `src/modules/**`, `src/lib/security/**`, dan `src/shared/schemas/**`.
  - Dikecualikan dari laporan coverage: `src/components/ui/**`, `src/app/**/layout.tsx`, `src/app/**/loading.tsx`, file migrasi, dan skrip seed.
  - Laporan dihasilkan dalam format `text` (CLI) dan `lcov` (CI artifact).

## 6. Integrasi CI (GitHub Actions)

Pada setiap Pull Request ke `master`:

1. `npm run test:unit` — dijalankan paralel bersama `typecheck` dan `lint` (tanpa DB).
2. `npm run test:integration` — dijalankan setelah `prisma migrate deploy` terhadap _service container_ PostgreSQL 16 di GitHub Actions, memverifikasi suite `SR-001`–`SR-063` dan `SR-401-01`–`SR-407-01`.
