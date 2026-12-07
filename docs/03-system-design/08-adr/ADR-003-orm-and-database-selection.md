# ADR-003: Prisma 7 ORM & Usulan Basis Data PostgreSQL (Supabase / Alternatif Neon)

- **Status:** `Partially Accepted` — **Prisma 7 ORM: `Accepted`**; **Supabase PostgreSQL / Alternatif Neon & Strategi Konkurensi: `Proposed` (belum disetujui tim, masih dapat berubah)**
- **Konteks:** Sistem membutuhkan transaksi ACID, pencegahan stok negatif, satu revisi/pesanan/permintaan pending secara atomik, serta pencarian dan filter kombinasi (`US-304`, `SR-063`).
- **Pernyataan Masalah:** ORM, layanan basis data, dan strategi penguncian apa yang digunakan untuk menjamin integritas data?
- **Keputusan:**
  - **Sudah Pasti (`Accepted`):** Menggunakan **Prisma 7 ORM** untuk pemodelan skema, migrasi, dan akses basis data terparameterisasi.
  - **Usulan (`Proposed` — belum disetujui tim):** Menggunakan **Supabase PostgreSQL** (dengan **Neon PostgreSQL** sebagai alternatif kompatibel penuh), ditambah:
    - *Partial Unique Index* (`SR-039`, `SR-043`, `SR-044`) dan `CHECK (stock_quantity >= 0)` pada migrasi SQL Prisma.
    - `prisma.$transaction` dengan `SELECT ... FOR UPDATE` (via `$queryRaw` terparameterisasi) untuk stok & state machine (`SR-046`, `SR-047`, `SR-061`, `SR-401-04`).
    - *Optimistic locking* (`listings.version`, `SR-047`) untuk edit stok Pemasok.
    - Indeks PostgreSQL (`GIN` / `pg_trgm`) untuk pencarian barang (`US-304`).
- **Alternatif yang Dipertimbangkan (untuk Mesin DB):** *SQLite/Turso* (keterbatasan *write concurrency* dan tidak ada `SELECT ... FOR UPDATE`); *MySQL 8* (tidak mendukung *partial unique index* secara native).
- **Konsekuensi:** Integritas data dan anti-*race condition* ditegakkan di lapisan basis data; penyedia managed PostgreSQL final masih terbuka untuk keputusan tim.
- **Persyaratan Terkait:** `US-304`, `SR-033`, `SR-039`, `SR-043`, `SR-044`, `SR-046`, `SR-047`, `SR-061`, `SR-063`, `SR-401-04`.
