# Indexing and Performance

**Nama project:** Swith  
**Status:** Accepted  
**Dokumen terkait:** [002-database-schema.md](./002-database-schema.md), [03-api/005-pagination-filtering-sorting.md](../03-api/005-pagination-filtering-sorting.md)

---

## 1. Strategi Indexing Utama

| Tabel | Indeks | Tujuan / Story |
| --- | --- | --- |
| `supplier_profile_submissions` | `(status, created_at ASC) WHERE status = 'pending'` | Antrean verifikasi Admin terlama dulu (`US-104`). |
| `listings` | `(status, category, listing_type, regency_id, district_id, created_at DESC)` | Daftar barang publik & filter kombinasi (`US-301`, `US-304`, `SR-062`, `SR-063`). |
| `listings` | `GIN (to_tsvector('indonesian', title |  | ' ' |  | description))`atau`pg_trgm` | Pencarian kata kunci pada nama & deskripsi (`US-304`, `SR-063`) tanpa search engine terpisah. |
| `listings` | `(supplier_user_id, created_at DESC)` | Daftar postingan saya (`US-202`, `SR-060`). |
| `orders` | `(requester_user_id, created_at DESC)` | Riwayat pesanan Peminta berpaginasi maks 30 (`US-407`, `SR-407-01`). |
| `orders` | `(supplier_user_id, created_at DESC)` | Pesanan masuk Pemasok (`US-404`). |
| `orders` | `(status, payment_expires_at) WHERE status = 'pending_payment'` | Worker kedaluwarsa pesanan 60 menit (`US-402`, `SR-043`). |
| `orders` | `(status, auto_confirm_at) WHERE status = 'paid'` | Worker konfirmasi otomatis 7 hari (`US-406`). |
| `escrow_settlements` | `(status, updated_at) WHERE status IN ('pending','processing','failed')` | Worker retry payout/refund idempoten (`US-402`, `US-403`, `US-405`). |
| `free_requests` | `(listing_id, status, created_at ASC)` | Daftar permintaan per barang (`US-502`) & hitung kuota per barang (`SR-044`). |
| `free_requests` | `(requester_user_id, created_at DESC, id DESC)` | Permintaan saya dengan urutan deterministik (`US-505`); indeks `idx_free_requests_requester_created_id_desc`. |
| `free_requests` | `(requester_user_id, listing_id, cancelled_at DESC) WHERE status = 'cancelled'` | Cek jeda 10 menit pasca batal (`SR-044`). |
| `notifications` | `(recipient_user_id, updated_at DESC, id DESC)` | Urutan inbox per penerima berdasarkan pembaruan terakhir, termasuk agregasi, dengan tie-breaker deterministik (`US-504`). |

## 2. Praktik Kinerja Query

- **Pagination Terbatas (`SR-407-01`):** Semua daftar berpaginasi membatasi `limit <= 30` di server untuk mencegah _unbounded query_.
- **Proyeksi Kolom Eksplisit (`select`):** Prisma query selalu memakai `select` eksplisit (bukan mengambil semua kolom) untuk mengurangi payload sekaligus menegakkan daftar putih field (`SR-027`, `SR-052`, `SR-062`, `SR-404-01`).
- **Connection Pooling:** Pada deployment serverless (usulan Vercel + Supabase/Neon), gunakan _connection pooler_ (PgBouncer/Supavisor) agar koneksi PostgreSQL tidak habis saat lonjakan trafik.


## 3. Katalog Publik: Keyset Cursor & Indeks

Query katalog mengurutkan `listings` menurut `created_at DESC, id DESC`, mengunci predikat `status = 'active'`, dan menerapkan filter opsional yang sama untuk setiap batch. Cursor seek menggunakan pasangan timestamp/ID; query mengambil `limit + 1` dan tidak memerlukan `count()`.

Skema saat ini memiliki indeks `listings(status, created_at DESC)` (Prisma: `@@index([status, createdAt(sort: Desc)])`, migrasi: `listings_status_created_at_idx`). Indeks ini mendukung filter status serta prefix urutan timestamp. `id DESC` tetap menjadi tie-break deterministik; apakah planner menggunakan incremental sort atau membutuhkan indeks komposit `(status, created_at DESC, id DESC)` harus ditentukan dengan `EXPLAIN (ANALYZE, BUFFERS)` pada database dengan distribusi data dan kombinasi filter representatif.

Tidak ditambahkan indeks baru hanya berdasarkan asumsi, dan indeks lama tidak digandakan. Jika pengukuran menunjukkan sort tie-break menjadi bottleneck, evaluasi mengganti indeks yang ada dengan indeks komposit tersebut (bukan menambah indeks prefix yang redundan). Query search `title/description` berbasis substring juga perlu dievaluasi terpisah; indeks B-tree cursor tidak mengakselerasi pencarian substring.

Katalog menggunakan lookahead satu record untuk mengisi `hasNextPage`; tidak ada kebutuhan `COUNT(*)` per scroll. Eksekusi `EXPLAIN` runtime belum menjadi bukti yang tersedia dari perubahan kode ini dan harus dijalankan pada environment database yang representatif sebelum optimasi indeks lebih lanjut.
