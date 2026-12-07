# ADR-009: Usulan Mekanisme Scheduler Cron 5 Menit (`pg_cron` / `cron-job.org`) & Retry Idempoten

- **Status:** `Proposed` (Draft — belum disetujui tim, masih dapat berubah)
- **Konteks:** Paket gratis (Hobby) Vercel membatasi Vercel Cron menjadi 1× per hari, sedangkan kedaluwarsa pesanan berbayar (`60` menit, `US-402`) dan retry payout/refund membutuhkan interval yang lebih rapat.
- **Pernyataan Masalah:** Bagaimana menjalankan tugas terjadwal secara andal tanpa menambah infrastruktur message broker?
- **Keputusan (Usulan):**
  1. Menggunakan **Supabase `pg_cron`** (dengan `pg_net`) atau **`cron-job.org`** untuk memanggil `POST /api/internal/cron/tick` setiap **5 menit** dengan header autentikasi rahasia `X-Cron-Secret` (dibandingkan secara *constant-time*).
  2. Endpoint tersebut menjalankan fungsi idempoten (dilindungi *advisory lock* PostgreSQL / `FOR UPDATE SKIP LOCKED`) untuk: (a) kedaluwarsa pesanan `60` menit + kembalikan stok, (b) konfirmasi otomatis `7` hari (`US-406`), (c) retry `escrow_settlements` berstatus `failed`/`processing` dengan `idempotency_key` tetap, (d) merapikan status permintaan gratis `14` hari (`SR-053`), dan (e) membersihkan baris kedaluwarsa `rate_limit_buckets` & `sessions`.
  3. Evaluasi kedaluwarsa tetap berjalan secara *lazy* pada runtime query/mutasi (`SR-053`).
- **Alternatif yang Dipertimbangkan:** *Vercel Cron Pro* (berbayar); *node-cron* di dalam container bila hosting di Railway/Render/VPS; *BullMQ + Redis* (terlalu berat untuk MVP 14 hari).
- **Konsekuensi:** Gratis, andal, dan tetap akurat meski cron sempat tertunda karena adanya fallback runtime.
- **Persyaratan Terkait:** `US-402`, `US-403`, `US-405`, `US-406`, `US-501`, `SR-043`, `SR-053`, `SR-402-04`.
