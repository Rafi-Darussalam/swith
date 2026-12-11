# ADR-003: Prisma 7 ORM & Basis Data PostgreSQL (Supabase)

- **Status:** `Accepted`
- **Tanggal diterima:** 10 Desember 2026
- **Konteks:** Sistem membutuhkan transaksi ACID, pencegahan stok negatif, satu revisi/pesanan/permintaan pending secara atomik, serta pencarian dan filter kombinasi (`US-304`, `SR-063`).
- **Pernyataan Masalah:** ORM, layanan basis data, dan strategi penguncian apa yang digunakan untuk menjamin integritas data?
- **Keputusan:**
  - **ORM:** Menggunakan **Prisma 7 ORM** untuk pemodelan skema, migrasi, dan akses basis data terparameterisasi.
  - **Basis data:** Menggunakan **Supabase PostgreSQL** dengan paket gratis. Wilayah penempatan database belum ditentukan. Neon PostgreSQL tidak dipilih.
  - **Koneksi:** Koneksi aplikasi (di Vercel, `ADR-002`) ke database memakai pooler dari penyedia. Transaksi dengan `SELECT ... FOR UPDATE` harus tetap berjalan benar lewat pooler ini.
  - **Aturan di database:**
    - *Partial Unique Index* (`SR-039`, `SR-043`, `SR-044`) dan `CHECK (stock_quantity >= 0)`, ditulis lewat migrasi SQL manual karena Prisma tidak mendukungnya langsung di skema.
    - Indeks PostgreSQL (`GIN` / `pg_trgm`) untuk pencarian barang (`US-304`).
  - **Strategi penguncian:**
    - `prisma.$transaction` dengan `SELECT ... FOR UPDATE` (lewat `$queryRaw` terparameterisasi) untuk proses yang berubah bersamaan, yaitu pesan, setujui, dan batalkan (`SR-046`, `SR-047`, `SR-061`, `SR-401-04`).
    - *Optimistic locking* (`listings.version`) khusus untuk formulir edit stok oleh Pemasok (`SR-047`).
- **Alternatif yang Dipertimbangkan (untuk Mesin DB):** *SQLite/Turso* (keterbatasan *write concurrency* dan tidak ada `SELECT ... FOR UPDATE`); *MySQL 8* (tidak mendukung *partial unique index* secara native).
- **Konsekuensi:** Integritas data dan perlindungan dari *race condition* ditegakkan di lapisan basis data. Paket gratis dapat menghentikan database yang lama tidak dipakai, sehingga perlu dipastikan database aktif saat penjurian.
- **Persyaratan Terkait:** `US-304`, `SR-033`, `SR-039`, `SR-043`, `SR-044`, `SR-046`, `SR-047`, `SR-061`, `SR-063`, `SR-401-04`.
