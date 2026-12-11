# ADR-014: Vitest sebagai Framework Unit & Integration Testing

- **ID:** `ADR-014`
- **Status:** `Accepted`
- **Konteks:** Swith memiliki logika bisnis dan kontrol keamanan kritis — termasuk state machine pesanan & escrow (`US-401`–`US-406`), transaksi pengurangan/pemulihan stok atomik (`SR-046`, `SR-047`, `SR-061`), validasi _magic bytes_ berkas (`SR-025`, `SR-059`), pembatasan kuota & jeda (`SR-043`, `SR-044`), serta pencegahan _mass assignment_ via Zod `strict()` (`SR-028`, `SR-038`, `SR-049`, `SR-058`). Pipeline CI (`07-infrastructure/003-deployment-and-ci-cd.md`) mensyaratkan pengujian otomatis atas kontrol keamanan tersebut sebelum merge ke `master`.
- **Pernyataan Masalah:** Framework pengujian apa yang cepat, native terhadap TypeScript/ESM modern di Next.js, dan mampu menjalankan baik unit test terisolasi maupun integration test transaksi database?
- **Keputusan:**
  1. **Adopsi Vitest:** Ditetapkan sebagai framework utama untuk **Unit Testing** dan **Service-Level Integration Testing**.
  2. **Dua Lapisan Cakupan Terfokus:**
     - **Unit Tests (`*.unit.test.ts`):** Cepat dan terisolasi (tanpa DB) untuk skema validasi Zod `strict()`, fungsi transisi state machine, kalkulasi harga/snapshot, pembuat tautan WhatsApp (`SR-050`), validator _magic bytes_ (`SR-025`/`SR-059`), error mapper, dan domain services dengan mock adapter/repository.
     - **Integration Tests (`*.integration.test.ts`):** Dijalankan terhadap instance PostgreSQL uji di CI untuk memverifikasi perilaku yang tidak dapat dibuktikan oleh mock — yaitu `SELECT ... FOR UPDATE`, _optimistic locking_ (`listings.version`, `SR-047`), _partial unique index_ (`SR-039`, `SR-043`, `SR-044`), `CHECK (stock_quantity >= 0)`, idempotensi webhook (`SR-402-04`), dan kontrol akses/keamanan (`SR-001`–`SR-063`, `SR-401-01`–`SR-407-01`).
  3. **Batas Pengujian UI:** Komponen presentasional `shadcn/ui` **tidak** diwajibkan memiliki unit test di Vitest; pengujian komponen UI dengan `@testing-library/react` hanya untuk komponen klien dengan logika state non-trivial, sementara alur UI end-to-end ditangani Playwright (`ADR-015`).
  4. **Kebijakan Coverage:** Menggunakan provider `@vitest/coverage-v8` dengan target terfokus **≥80%** pada lapisan `domain services`, `security guards/helpers`, dan `shared/schemas` (bukan target global blanket pada seluruh file UI).
- **Alternatif yang Dipertimbangkan:**
  1. _Jest:_ Ekosistem luas, namun konfigurasi ESM/TypeScript/path-alias Next.js lebih lambat dan membutuhkan transformator tambahan (`ts-jest` / `babel-jest`).
  2. _Node.js native test runner (`node:test`):_ Tanpa dependensi tambahan, namun ekosistem mocking, watch mode, coverage reporting, dan integrasi CI lebih terbatas dibanding Vitest.
  3. _Pure unit test tanpa DB integration:_ Ditolak karena mock Prisma tidak dapat memverifikasi constraint SQL, _partial unique index_, maupun _race condition_ stok (`SR-046`, `SR-047`).
- **Konsekuensi:**
  - _Positif:_ Eksekusi unit test sangat cepat saat pengembangan lokal; bug konkurensi dan regresi keamanan tertangkap di PR CI sebelum produksi; arsitektur Domain Service yang terpisah dari Server Actions (`ADR-011`) mudah diuji.
  - _Negatif / Mitigasi:_ Integration test membutuhkan PostgreSQL uji (Docker lokal / service container GitHub Actions) dan manajemen pembersihan tabel antar test case, yang dibakukan di [10-testing/002-unit-and-integration-testing-vitest.md](../10-testing/002-unit-and-integration-testing-vitest.md).
- **Persyaratan Terkait:** `SR-001`–`SR-063`, `SR-401-01`–`SR-407-01`, `US-101`–`US-505`.
- **Dokumen Terkait:** [10-testing/001-testing-strategy.md](../10-testing/001-testing-strategy.md), [10-testing/002-unit-and-integration-testing-vitest.md](../10-testing/002-unit-and-integration-testing-vitest.md), [07-infrastructure/003-deployment-and-ci-cd.md](../07-infrastructure/003-deployment-and-ci-cd.md), [ADR-015](./ADR-015-e2e-testing-playwright.md).
