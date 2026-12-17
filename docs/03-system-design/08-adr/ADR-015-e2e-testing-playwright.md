# ADR-015: Playwright sebagai Framework End-to-End (E2E) Testing

- **ID:** `ADR-015`
- **Status:** `Accepted`
- **Konteks:** Swith memiliki alur bisnis lintas peran (Pengunjung, Peminta, Pemasok, Admin) pada Epic E1–E5 yang melibatkan interaksi browser nyata: autentikasi berbasis cookie `HttpOnly` (`SR-004`), unggah berkas verifikasi & foto barang, pencarian katalog, pembayaran escrow beserta callback webhook, serta pengungkapan tautan WhatsApp bersyarat (`SR-050`, `SR-051`). Unit/integration test saja tidak memverifikasi integrasi penuh antara Next.js App Router, RSC, Server Actions, TanStack Query, dan UI `shadcn/ui`.
- **Pernyataan Masalah:** Bagaimana memverifikasi _critical user journeys_ lintas peran secara deterministik, cepat di CI, dan tidak bergantung pada stabilitas jaringan sandbox pembayaran eksternal?
- **Keputusan:**
  1. **Adopsi Playwright (`@playwright/test`):** Ditetapkan sebagai framework standar untuk E2E testing di Swith.
  2. **Konfigurasi Browser (MVP 14 Hari):** Menjalankan **Chromium** dalam dua profil proyek — **Desktop** (`1280×720`) dan **Mobile** (`390×844`) — pada setiap Pull Request ke `master`. Pengujian Firefox/WebKit bersifat opsional pasca-MVP agar waktu eksekusi CI tetap efisien.
  3. **Simulasi Payment Gateway Deterministik:** E2E test tidak memanggil sandbox Xendit live. Lingkungan uji mengaktifkan **Sandbox `PaymentGatewayAdapter`** (`PAYMENT_ADAPTER=sandbox`, memanfaatkan abstraksi `ADR-004`) dan mengirim _authenticated webhook request_ (dengan header `x-callback-token` uji) ke `POST /api/v1/webhooks/payment` untuk memverifikasi transisi `pending_payment → paid → completed/refunded` secara deterministik.
  4. **Isolasi Database & Autentikasi:** Menggunakan database PostgreSQL uji terisolasi (service container CI / Docker lokal) yang di-reset dan di-seed ulang per suite (master wilayah `ADR-010` + akun seed Admin, Pemasok terverifikasi, Peminta profil lengkap). Sesi login disimpan ulang via `storageState` per peran untuk mempercepat eksekusi tanpa mengulang form login di setiap skenario.
  5. **Observabilitas Kegagalan:** Mengaktifkan _trace_, _screenshot_, dan _video_ dengan kebijakan `retain-on-failure` (diunggah sebagai artefak GitHub Actions saat gagal) untuk mempercepat debugging.
- **Alternatif yang Dipertimbangkan:**
  1. _Cypress:_ Populer, tetapi dukungan multi-tab/multi-konteks peran paralel (misalnya Pemasok & Peminta berinteraksi dalam satu tes E4/E5) dan eksekusi headless CI lebih fleksibel di Playwright.
  2. _E2E langsung menembak Xendit Sandbox:_ Ditolak karena flaky, lambat, membutuhkan tunnel webhook publik ke runner CI, dan berisiko gagal akibat downtime eksternal.
  3. _E2E manual saja:_ Ditolak karena regresi lintas peran pada alur auth, escrow, dan akses kontrol berisiko lolos menjelang demo lomba.
- **Konsekuensi:**
  - _Positif:_ Jaminan end-to-end bahwa alur kritis E1–E5 dan batasan akses antar peran bekerja pada aplikasi Next.js ter-build nyata; dukungan multi-context Playwright mempermudah pengujian interaksi Peminta–Pemasok–Admin.
  - _Negatif / Mitigasi:_ Memerlukan pemeliharaan _Mock `PaymentGatewayAdapter`_ dan skrip seed deterministik agar tetap sinkron dengan kontrak produksi (`ADR-004`), yang diatur di [10-testing/003-e2e-testing-playwright.md](../10-testing/003-e2e-testing-playwright.md).
- **Persyaratan Terkait:** `US-101`–`US-505`, `AC` terkait E1–E5, `SR-004`, `SR-026`, `SR-050`, `SR-051`, `SR-054`, `SR-402-03`.
- **Dokumen Terkait:** [10-testing/001-testing-strategy.md](../10-testing/001-testing-strategy.md), [10-testing/003-e2e-testing-playwright.md](../10-testing/003-e2e-testing-playwright.md), [07-infrastructure/003-deployment-and-ci-cd.md](../07-infrastructure/003-deployment-and-ci-cd.md), [ADR-004](./ADR-004-payment-gateway-and-escrow.md), [ADR-014](./ADR-014-unit-testing-vitest.md).
