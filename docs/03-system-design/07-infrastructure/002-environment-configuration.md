# Environment Configuration and Secrets

**Nama project:** Swith  
**Status:** Accepted  
**Dokumen terkait:** [05-security/004-data-protection.md](../05-security/004-data-protection.md), [003-deployment-and-ci-cd.md](./003-deployment-and-ci-cd.md)

---

## 1. Daftar Environment Variables

Seluruh variabel rahasia wajib disimpan pada _environment variables_ / _secret manager_ platform hosting (dilarang di-commit ke Git; repositori hanya memuat `.env.example` tanpa nilai rahasia).

| Variabel | Sifat | Kegunaan |
| --- | --- | --- |
| `APP_URL` | Publik | Base URL HTTPS produksi (misal `https://swith.app`), dipakai `useSecureCookies` (`SR-004`, `SR-010`). |
| `TRUSTED_ORIGINS` | Konfigurasi | Daftar origin produksi yang diizinkan (tanpa `localhost` di produksi, `SR-035`). |
| `DATABASE_URL` | **Rahasia** | URL koneksi pooled PostgreSQL (TLS wajib) untuk Prisma 7 runtime. |
| `DIRECT_URL` | **Rahasia** | URL koneksi langsung PostgreSQL untuk migrasi Prisma 7. |
| `BETTER_AUTH_SECRET` | **Rahasia** | Secret kriptografis minimal 32 byte acak untuk penandatanganan sesi Better Auth. |
| `STORAGE_URL` / `STORAGE_SERVICE_KEY` | **Rahasia** | Kredensial server-side Supabase Storage (atau S3/R2) untuk baca/tulis bucket privat & publik. |
| `XENDIT_BASE_URL` | Konfigurasi | Base URL API Xendit (`https://api.xendit.co`; mode test vs live ditentukan oleh prefix `XENDIT_SECRET_KEY`). |
| `XENDIT_SECRET_KEY` | **Rahasia** | Secret API key Xendit (`xnd_development_...` untuk Test Mode, `xnd_production_...` untuk Production). |
| `XENDIT_WEBHOOK_TOKEN_PAYMENT` | **Rahasia** | Token verifikasi header `x-callback-token` untuk `/api/v1/webhooks/payment`. |
| `XENDIT_WEBHOOK_TOKEN_REFUND` | **Rahasia** | Token verifikasi header `x-callback-token` untuk `/api/v1/webhooks/refund`. |
| `XENDIT_WEBHOOK_TOKEN_PAYOUT` | **Rahasia** | Token verifikasi header `x-callback-token` untuk `/api/v1/webhooks/payout`. |
| `XENDIT_PAYOUT_ENABLED` | Konfigurasi | Feature flag (`true` / `false`) untuk mengaktifkan eksekusi Payout V3 ke Xendit (`ADR-004`). |
| `CRON_SECRET` | **Rahasia** | Token acak kuat untuk autentikasi header `X-Cron-Secret` pada `POST /api/internal/cron/tick`. |
| `LOG_LEVEL` | Konfigurasi | `info` di produksi, `debug` di pengembangan lokal. |
| `TEST_DATABASE_URL` | **Rahasia (CI/Test)** | URL PostgreSQL uji terisolasi khusus Vitest Integration & Playwright E2E (`10-testing/001-testing-strategy.md`). |
| `PAYMENT_ADAPTER` | Konfigurasi | `xendit` untuk integrasi Xendit (Test Mode / Production); `sandbox` khusus di dev lokal dan Vitest/Playwright (`ADR-004`, `ADR-015`). |
| `STORAGE_ADAPTER` | Konfigurasi | `supabase` (usulan) di produksi; `local-test` di lingkungan uji terisolasi. |

## 2. Pemisahan Lingkungan

- **Development (Lokal):** Database lokal/branch terpisah, `PAYMENT_ADAPTER="sandbox"` atau `xendit` dengan key `xnd_development_...`, `localhost` hanya diizinkan pada `NODE_ENV=development`.
- **Test / CI (Vitest & Playwright):** Database PostgreSQL uji terisolasi (`TEST_DATABASE_URL`), `PAYMENT_ADAPTER="sandbox"`, `STORAGE_ADAPTER="local-test"`, serta rahasia khusus `.env.test` yang terpisah dari produksi.
- **Production (Hosting Lomba):** HTTPS wajib (`SR-010`), `NODE_ENV=production`, `trustedOrigins` eksklusif domain produksi (`SR-035`), nol akun Admin default (`SR-014`).
