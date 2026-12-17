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
| `PUBLIC_STORAGE_BASE_URL` | Publik | Base URL bucket `public-listings` untuk membentuk URL foto listing; hostname dan path-nya juga diizinkan pada konfigurasi `next/image`. |
| `PAYMENT_PROVIDER_BASE_URL` | Konfigurasi | Endpoint sandbox iPaymu (atau penyedia terpilih di `ADR-004`). |
| `PAYMENT_PROVIDER_VA` / `PAYMENT_PROVIDER_API_KEY` | **Rahasia** | Kredensial merchant sandbox untuk checkout, verifikasi webhook, dan payout/refund. |
| `CRON_SECRET` | **Rahasia** | Token acak kuat untuk autentikasi header `X-Cron-Secret` pada `POST /api/internal/cron/tick`. |
| `LOG_LEVEL` | Konfigurasi | `info` di produksi, `debug` di pengembangan lokal. |
| `TEST_DATABASE_URL` | **Rahasia (CI/Test)** | URL PostgreSQL uji terisolasi khusus Vitest Integration & Playwright E2E (`10-testing/001-testing-strategy.md`). |
| `PAYMENT_ADAPTER` | Konfigurasi | `sandbox` di dev/produksi lomba; `mock` khusus di lingkungan uji Vitest/Playwright (`ADR-004`, `ADR-015`). |
| `STORAGE_ADAPTER` | Konfigurasi | `supabase` (usulan) di produksi; `local-test` di lingkungan uji terisolasi. |

## 2. Pemisahan Lingkungan

- **Development (Lokal):** Database lokal/branch terpisah, mode sandbox pembayaran, `localhost` hanya diizinkan pada `NODE_ENV=development`.
- **Test / CI (Vitest & Playwright):** Database PostgreSQL uji terisolasi (`TEST_DATABASE_URL`), `PAYMENT_ADAPTER=mock`, `STORAGE_ADAPTER=local-test`, serta rahasia khusus `.env.test` yang terpisah dari produksi.
- **Production (Hosting Lomba):** HTTPS wajib (`SR-010`), `NODE_ENV=production`, `trustedOrigins` eksklusif domain produksi (`SR-035`), nol akun Admin default (`SR-014`).
