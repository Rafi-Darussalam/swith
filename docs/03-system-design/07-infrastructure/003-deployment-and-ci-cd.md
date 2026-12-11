# Deployment and CI/CD

**Nama project:** Swith  
**Status:** Draft Terkonsolidasi (Pipeline Vitest & Playwright berstatus `Accepted` di `ADR-014` & `ADR-015`; pilihan hosting masih `Proposed` di [ADR-002](../08-adr/ADR-002-web-framework-and-hosting.md))  
**Dokumen terkait:** [01-architecture/005-deployment-architecture.md](../01-architecture/005-deployment-architecture.md), [002-environment-configuration.md](./002-environment-configuration.md), [10-testing/001-testing-strategy.md](../10-testing/001-testing-strategy.md)

---

## 1. Alur CI/CD (GitHub Actions + Hosting)

1. **Pull Request Checks (GitHub Actions):**
   - `typecheck` (TypeScript strict via `tsc --noEmit`) & `lint`/`format` check (`ultracite check` — Oxlint + Oxfmt, [ADR-016](../08-adr/ADR-016-linter-ultracite-oxlint.md)).
   - **Vitest Unit Tests (`npm run test:unit`):** Pengujian cepat skema Zod `strict()`, state machine, _magic bytes_, dan helpers dengan laporan coverage (`≥80%` pada domain services & security helpers, [10-testing/002-unit-and-integration-testing-vitest.md](../10-testing/002-unit-and-integration-testing-vitest.md)).
   - **`prisma validate` & Vitest Integration Tests (`npm run test:integration`):** Menjalankan migrasi dan pengujian konkurensi, transaksi, serta kontrol keamanan (`SR-001`–`SR-063`, `SR-401-01`–`SR-407-01`) terhadap _service container_ PostgreSQL 16.
   - `next build` untuk memastikan aplikasi ter-build tanpa error.
   - **Playwright E2E Tests (`npx playwright test`):** Menjalankan _critical user journeys_ E1–E5 & batas keamanan pada Chromium (Desktop & Mobile) terhadap aplikasi ter-build (`PAYMENT_ADAPTER=mock`); mengunggah trace/screenshot/video sebagai artefak CI jika gagal ([10-testing/003-e2e-testing-playwright.md](../10-testing/003-e2e-testing-playwright.md)).
2. **Deployment Otomatis ke Produksi (saat merge ke `master`):**
   - Menjalankan `prisma migrate deploy` (migrasi skema otomatis dan idempoten).
   - Build & deploy aplikasi Next.js ke platform hosting (usulan Vercel).
   - _Smoke test_ pasca-deploy: cek `GET /api/v1/regions`, `GET /api/v1/listings`, header `X-Frame-Options` & HTTPS redirect.

## 2. Provisioning Awal Lingkungan Produksi

1. Jalankan seed master data wilayah (`regencies` & `districts` — usulan Kota Bandung per `ADR-010`).
2. Buat akun Admin pertama melalui skrip CLI terkontrol `scripts/create-admin.ts` (`SR-014`) — tidak pernah melalui seed publik atau registrasi web.
3. Konfigurasikan URL webhook `https://<domain>/api/v1/webhooks/payment` di dashboard sandbox penyedia pembayaran.
4. Aktifkan jadwal cron 5 menit (`pg_cron` atau `cron-job.org`) ke `POST /api/internal/cron/tick` dengan `X-Cron-Secret`.
