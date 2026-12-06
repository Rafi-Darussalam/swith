# Deployment and CI/CD

**Nama project:** Swith  
**Status:** Draft (Belum Disetujui Tim — pilihan hosting masih `Proposed` di [ADR-002](../08-adr/ADR-002-web-framework-and-hosting.md))  
**Dokumen terkait:** [01-architecture/005-deployment-architecture.md](../01-architecture/005-deployment-architecture.md), [002-environment-configuration.md](./002-environment-configuration.md)

---

## 1. Alur CI/CD (GitHub + Hosting)

1. **Pull Request Checks (GitHub Actions):**
   - `typecheck` (TypeScript strict) & `lint` (ESLint).
   - `prisma validate` & uji migrasi terhadap database uji sementara.
   - Menjalankan *unit & security integration tests* (`SR-001`–`SR-063`, `SR-401-01`–`SR-407-01`).
   - `next build` untuk memastikan tidak ada error build.
2. **Deployment Otomatis ke Produksi (saat merge ke `master`):**
   - Menjalankan `prisma migrate deploy` (migrasi skema otomatis dan idempoten).
   - Build & deploy aplikasi Next.js ke platform hosting (usulan Vercel).
   - *Smoke test* pasca-deploy: cek `GET /api/v1/regions`, `GET /api/v1/listings`, header `X-Frame-Options` & HTTPS redirect.

## 2. Provisioning Awal Lingkungan Produksi

1. Jalankan seed master data wilayah (`regencies` & `districts` — usulan Kota Bandung per `ADR-010`).
2. Buat akun Admin pertama melalui skrip CLI terkontrol `scripts/create-admin.ts` (`SR-014`) — tidak pernah melalui seed publik atau registrasi web.
3. Konfigurasikan URL webhook `https://<domain>/api/v1/webhooks/payment` di dashboard sandbox penyedia pembayaran.
4. Aktifkan jadwal cron 5 menit (`pg_cron` atau `cron-job.org`) ke `POST /api/internal/cron/tick` dengan `X-Cron-Secret`.
