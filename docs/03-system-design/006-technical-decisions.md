# Technical Decisions (Architecture Decision Records)

**Nama project:** Swith  
**Status:** Draft (Belum Disetujui Tim — seluruh usulan masih dapat berubah)  
**Dokumen terkait:**
- [001-system-architecture.md](./001-system-architecture.md)
- [002-database-design.md](./002-database-design.md)
- [003-api-design.md](./003-api-design.md)
- [004-authentication-authorization.md](./004-authentication-authorization.md)
- [005-security-design.md](./005-security-design.md)
- [004-security-requirements.md](../02-requirements/004-security-requirements.md)

Dokumen ini mencatat keputusan dan usulan arsitektur utama dalam format **Architecture Decision Record (ADR)**, termasuk seluruh butir yang diserahkan ke ADR oleh [004-security-requirements.md](../02-requirements/004-security-requirements.md) §5 dan §7.5.

> **Penting — Batas Keputusan Saat Ini:**  
> Hingga dokumen ini ditulis, **keputusan yang sudah pasti disepakati baru Next.js (App Router) dan Prisma 7 ORM**. Seluruh keputusan lain (gaya arsitektur, hosting, penyedia basis data, object storage, penyedia pembayaran, konfigurasi autentikasi, angka batas, rate limit, scheduler, dan cakupan wilayah demo) masih berstatus **Draft / Usulan (`Proposed`)** — **belum mendapat persetujuan final tim dan masih dapat berubah**.

Status yang digunakan:
- **`Accepted`:** Sudah pasti ditetapkan tim.
- **`Partially Accepted`:** Sebagian keputusan sudah pasti (disebutkan eksplisit), sedangkan sisanya masih berupa usulan (`Proposed`) yang dapat berubah.
- **`Proposed`:** Usulan awal (draft) yang masih menunggu review dan persetujuan tim; belum dikunci.

---

## Ringkasan ADR

| ID | Judul | Status |
|---|---|---|
| ADR-001 | Gaya Arsitektur Modular Monolith | `Proposed` |
| ADR-002 | Framework Web Next.js (App Router) & Usulan Hosting Vercel | `Partially Accepted` (Next.js: `Accepted`; Hosting: `Proposed`) |
| ADR-003 | Prisma 7 ORM & Usulan Basis Data PostgreSQL (Supabase / Alternatif Neon) | `Partially Accepted` (Prisma 7: `Accepted`; DB & Konkurensi: `Proposed`) |
| ADR-004 | Usulan Integrasi iPaymu (Sandbox), Adapter Escrow, & Rekening Pencairan Pemasok | `Proposed` |
| ADR-005 | Usulan Penyimpanan Berkas di Supabase Storage & Batas Ukuran 4 MB | `Proposed` |
| ADR-006 | Usulan Angka Batas Bisnis, Foto Barang E2, & Penguncian Field E4 | `Proposed` |
| ADR-007 | Usulan Konfigurasi Better Auth, Provisioning Admin, dan Logging Terstruktur | `Proposed` |
| ADR-008 | Usulan Strategi Rate Limiting Berbasis PostgreSQL & Penanganan IP Proxy | `Proposed` |
| ADR-009 | Usulan Mekanisme Scheduler Cron 5 Menit (`pg_cron` / `cron-job.org`) & Retry Idempoten | `Proposed` |
| ADR-010 | Usulan Master Data Wilayah Kota Bandung (Tahap Demo Lomba) | `Proposed` |

---

## ADR-001: Gaya Arsitektur Modular Monolith

- **Status:** `Proposed` (belum disetujui tim)
- **Konteks:** Swith adalah web marketplace UMKM untuk lomba dengan waktu pengerjaan MVP 14 hari (deadline 17 Desember 2026) (`001-project-vision.md`, `003-project-scope.md`).
- **Pernyataan Masalah:** Bagaimana menyusun arsitektur aplikasi agar mendukung transaksi ACID lintas domain (stok, pesanan, permintaan gratis, notifikasi) sekaligus cepat dibangun dan mudah di-deploy dalam 14 hari?
- **Keputusan (Usulan):** Menggunakan **Modular Monolith** dalam satu repositori Next.js dengan pemisahan modul domain yang ketat (`auth`, `profile`, `listing`, `order`, `free-request`, `notification`, `storage`, `region`).
- **Alternatif yang Dipertimbangkan:**
  1. *Microservices:* Ditolak karena menambah kompleksitas deployment, *distributed transaction*, dan overhead koordinasi yang tidak dibenarkan skala MVP.
  2. *Monolith tanpa batas modul:* Ditolak karena berisiko mencampur logika state machine dan aturan otorisasi lintas epic.
- **Konsekuensi:** Transaksi atomik (`SR-046`, `SR-047`, `SR-401-04`) sederhana dalam satu transaksi SQL; deployment cukup satu aplikasi utama; batas modul tetap memudahkan ekstraksi layanan di masa depan.
- **Persyaratan Terkait:** `001-project-vision.md`, `SR-046`, `SR-047`, `SR-401-04`.

---

## ADR-002: Framework Web Next.js (App Router) & Usulan Hosting Vercel

- **Status:** `Partially Accepted` — **Next.js (App Router): `Accepted`**; **Hosting Vercel: `Proposed` (masih dapat berubah)**
- **Konteks:** Tim membutuhkan framework web TypeScript full-stack yang cepat untuk MVP 14 hari (`K2: 30%`, `K3: 25%`), halaman publik bebas data per pengguna (`SR-054`), dan HTTPS wajib (`SR-010`).
- **Pernyataan Masalah:** Framework web dan platform hosting mana yang digunakan untuk membangun dan men-deploy Swith?
- **Keputusan:**
  - **Sudah Pasti (`Accepted`):** Menggunakan **Next.js (App Router)** full-stack TypeScript. Halaman katalog & detail barang publik dirender tanpa membaca sesi pengguna (`SR-054`); seluruh Route Handler mutasi memasang validasi header `Origin` (`SR-035`), `Cache-Control: no-store, private` untuk respons terautentikasi (`SR-054`), serta `X-Frame-Options: DENY` / `frame-ancestors 'none'` (`SR-055`).
  - **Usulan (`Proposed` — belum disetujui tim):** Hosting di **Vercel**.
- **Alternatif yang Dipertimbangkan (untuk Hosting):**
  1. *Railway / Render / VPS (container Node.js):* Tidak terkena batas *request body* 4,5 MB Vercel dan dapat menjalankan cron/worker di container yang sama, namun setup Edge TLS & preview deployment sedikit lebih manual.
  2. *Cloudflare Workers / Pages:* Cepat, tetapi perlu pengecekan kompatibilitas runtime Node.js untuk Prisma 7 & validasi file.
- **Konsekuensi:** Jika tim menyetujui Vercel, batas *request body* serverless 4,5 MB perlu diselaraskan dengan batas unggahan (`ADR-005`) dan penyimpanan rate limit persisten (`ADR-008`). Jika tim memilih container hosting, batas 5 MB dapat dipertahankan.
- **Persyaratan Terkait:** `K2`, `K3`, `SR-010`, `SR-035`, `SR-054`, `SR-055`.

---

## ADR-003: Prisma 7 ORM & Usulan Basis Data PostgreSQL (Supabase / Alternatif Neon)

- **Status:** `Partially Accepted` — **Prisma 7 ORM: `Accepted`**; **Supabase PostgreSQL / Alternatif Neon & Strategi Konkurensi: `Proposed` (masih dapat berubah)**
- **Konteks:** Sistem membutuhkan transaksi ACID, pencegahan stok negatif, satu revisi/pesanan/permintaan pending secara atomik, serta pencarian dan filter kombinasi.
- **Pernyataan Masalah:** ORM, layanan basis data, dan strategi penguncian apa yang digunakan untuk menjamin integritas data?
- **Keputusan:**
  - **Sudah Pasti (`Accepted`):** Menggunakan **Prisma 7 ORM** untuk pemodelan skema, migrasi, dan akses basis data terparameterisasi.
  - **Usulan (`Proposed` — belum disetujui tim):** Menggunakan **Supabase PostgreSQL** (dengan **Neon PostgreSQL** sebagai alternatif kompatibel penuh), ditambah:
    - *Partial Unique Index* (`SR-039`, `SR-043`, `SR-044`) dan `CHECK (stock_quantity >= 0)` pada migrasi SQL Prisma.
    - `prisma.$transaction` dengan `SELECT ... FOR UPDATE` (via `$queryRaw` terparameterisasi) untuk stok & state machine (`SR-046`, `SR-047`, `SR-401-04`).
    - *Optimistic locking* (`listings.version`, `SR-047`) untuk edit stok Pemasok.
    - Indeks PostgreSQL (`GIN` / `pg_trgm`) untuk pencarian barang (`US-304`).
- **Alternatif yang Dipertimbangkan (untuk Mesin DB):** *SQLite/Turso* (keterbatasan *write concurrency* dan tidak ada `SELECT ... FOR UPDATE`); *MySQL 8* (tidak mendukung *partial unique index* secara native).
- **Konsekuensi:** Integritas data dan anti-*race condition* ditegakkan di lapisan basis data; penyedia managed PostgreSQL final (Supabase vs Neon vs lainnya) masih terbuka untuk keputusan tim.
- **Persyaratan Terkait:** `US-304`, `SR-033`, `SR-039`, `SR-043`, `SR-044`, `SR-046`, `SR-047`, `SR-401-04`.

---

## ADR-004: Usulan Integrasi iPaymu (Sandbox), Adapter Escrow, & Rekening Pencairan Pemasok

- **Status:** `Proposed` (belum disetujui tim — masih dapat berubah)
- **Konteks:** `003-project-scope.md` mewajibkan pembayaran barang berbayar memakai konsep *escrow* lewat penyedia pembayaran berlisensi (sandbox) dan platform tidak memegang uang sendiri. Epic E4 membutuhkan checkout, webhook terverifikasi, *payout* ke Pemasok (`US-403`, `US-406`), dan *refund* ke Peminta (`US-402`, `US-405`).
- **Pernyataan Masalah:** Penyedia pembayaran sandbox mana yang dipilih dan bagaimana menangani tujuan pencairan dana Pemasok?
- **Keputusan (Usulan):**
  1. Menggunakan **iPaymu (sandbox)** melalui antarmuka terisolasi `PaymentGatewayAdapter` di modul `Order & Escrow` agar penyedia tetap mudah diganti bila tim memilih vendor lain.
  2. **Checkout & Webhook Notify:** Memanggil API iPaymu sandbox sesuai `total_amount` terkunci (`SR-401-02`), dan memverifikasi callback notify secara *fail-closed* + idempotensi `webhook_events` (`SR-402-03`, `SR-402-04`, `SR-402-05`).
  3. **Payout & Refund:** Memanggil endpoint iPaymu sandbox bila tersedia; jika endpoint payout/refund sandbox terbatas, adapter dapat memakai **mode simulasi teraudit (*sandbox mock*)** yang tetap menjalankan state machine `escrow_settlements` dan *idempotency key*.
  4. **Tujuan Pencairan Dana Pemasok:** Mengusulkan penambahan field privat `payout_channel`, `payout_account_number`, dan `payout_account_holder` pada `supplier_profile_submissions` (hanya dilihat pemilik & Admin, tidak tampil di halaman publik per `SR-027`).
- **Alternatif yang Dipertimbangkan:** *Xendit Sandbox* atau *Midtrans Sandbox* sebagai alternatif penyedia pembayaran; *akun tujuan simulasi tetap* tanpa penambahan field rekening di profil Pemasok.
- **Konsekuensi:** Bila usulan field rekening Pemasok disetujui tim, `003-acceptance-criteria.md` (`US-103`, `US-105`) perlu disinkronkan pada pembaruan dokumen persyaratan berikutnya.
- **Persyaratan Terkait:** `003-project-scope.md`, `US-103`, `US-105`, `US-402`, `US-403`, `US-405`, `US-406`, `SR-027`, `SR-402-03`, `SR-402-04`, `SR-402-05`.

---

## ADR-005: Usulan Penyimpanan Berkas di Supabase Storage & Batas Ukuran 4 MB

- **Status:** `Proposed` (belum disetujui tim — masih dapat berubah)
- **Konteks:** Pemasok mengunggah 1–3 berkas pendukung identitas usaha (`SR-025`, `SR-026`) dan foto barang (`US-201`). Jika hosting yang disetujui tim adalah Vercel (batas *request body* Route Handler 4,5 MB), batas awal `[5 MB]` di AC berisiko terpotong oleh platform sebelum mencapai validator server.
- **Pernyataan Masalah:** Layanan penyimpanan mana yang dipakai dan berapa batas ukuran unggahan yang aman?
- **Keputusan (Usulan):**
  1. Menggunakan **Supabase Storage** dengan dua bucket terpisah: `private-verification` (akses publik dimatikan total) dan `public-listings` (publik baca saja).
  2. Mengusulkan batas ukuran berkas verifikasi **4 MB** per berkas (bila hosting di Vercel) agar unggahan dapat melewati proxy Route Handler Next.js dengan validasi *magic bytes* penuh di server (`SR-025`).
  3. Penamaan file acak UUID (`verification/<uuid>.<ext>`); berkas disajikan hanya melalui proxy stream `GET /api/v1/files/verification/{fileId}` setelah cek kepemilikan/Admin dengan `Content-Disposition: attachment` dan `X-Content-Type-Options: nosniff`.
  4. Berkas profil aktif lama tetap dipertahankan di bucket privat setelah revisi disetujui untuk keterlacakan riwayat keputusan (`SR-036`), selaras deviasi sadar retensi di `004-security-requirements.md` §4.
- **Alternatif yang Dipertimbangkan:** *Cloudflare R2 / AWS S3*; *Signed URL upload langsung* (jika ingin tetap 5 MB di Vercel); atau tetap **5 MB** via proxy bila hosting di container (Railway/Render/VPS).
- **Konsekuensi:** Jika batas 4 MB disetujui tim, `003-acceptance-criteria.md` (`US-103`) perlu disinkronkan.
- **Persyaratan Terkait:** `US-103`, `US-105`, `US-201`, `SR-025`, `SR-026`, `SR-031`, `SR-036`.

---

## ADR-006: Usulan Angka Batas Bisnis, Foto Barang E2, & Penguncian Field E4

- **Status:** `Proposed` (belum disetujui tim — masih dapat berubah)
- **Konteks:** Sejumlah angka batas placeholder `[...]` pada `003-acceptance-criteria.md` serta aturan foto barang E2 (`US-201`) dan penguncian field barang E4 (selaras `SR-057`) perlu disepakati tim sebelum implementasi.
- **Pernyataan Masalah:** Nilai batas apa yang diusulkan sebagai konstanta konfigurasi di server?
- **Keputusan (Usulan):** Mengusulkan nilai berikut pada modul konfigurasi server (masih dapat disesuaikan tim):

| Parameter | Rujukan | Nilai Usulan |
|---|---|---|
| Login gagal maksimal / jendela | `US-102`, `SR-001` | `5` kali / `15` menit per IP |
| Registrasi maksimal / jendela | `US-101`, `SR-016` | `5` kali / `15` menit per IP |
| Masa sesi tidak aktif (*idle*) | `US-102`, `SR-006` | `7` hari (`updateAge: 1` hari) |
| Berkas verifikasi Pemasok | `US-103`, `SR-025`, `SR-031` | 1–3 berkas, JPG/PNG/PDF, maks `4 MB` (usulan), laju `10` / `10` menit |
| Foto barang publik (`US-201`) | `US-201` (E2) | 1–5 foto per postingan, JPG/PNG/WebP, maks `4 MB` per foto (cek magic bytes) |
| Laju edit profil / revisi | `US-105`, `SR-041` | `3` perubahan / `24` jam per akun |
| Pesanan `Menunggu pembayaran` maks/akun | `US-401`, `SR-043` | `3` pesanan (dan maks `1` per barang) |
| Kedaluwarsa pesanan belum dibayar | `US-402`, `SR-043` | `60` menit |
| Panjang alasan laporan masalah E4 | `US-405`, `SR-405-01` | `10`–`500` karakter |
| Durasi konfirmasi otomatis E4 | `US-406` | `7` hari sejak `paid_at` |
| Maksimal data per halaman riwayat pesanan | `US-407`, `SR-407-01` | `30` data per halaman |
| Batas permintaan barang gratis `Menunggu` | `US-501`, `SR-044` | `5` per Peminta, `20` per barang, `10` pengajuan / `10` menit |
| Jeda pengajuan ulang pasca batal (E5) | `US-501`, `SR-044` | `10` menit |
| Kedaluwarsa permintaan barang gratis | `US-501`, `SR-053` | `14` hari sejak `created_at` (UTC) |
| Batas atas jumlah pesanan/stok | `SR-049` | `1` sampai `1.000.000` (`INTEGER`) |

- **Usulan Penguncian Field Barang pada E4 (selaras `SR-057`):** Selama terdapat pesanan berbayar berstatus `pending_payment`, `paid`, atau `disputed` pada suatu barang, `listing_type` (`paid`/`free`) dan `unit` tidak dapat diubah di server, sedangkan harga tetap boleh diubah karena pesanan berjalan sudah mengunci `unit_price_snapshot` (`SR-401-02`).
- **Konsekuensi:** Seluruh nilai tetap ditempatkan sebagai konstanta terpusat sehingga mudah diubah saat tim menyepakati angka final.
- **Persyaratan Terkait:** `US-201`, `US-203`, `SR-001`, `SR-006`, `SR-016`, `SR-025`, `SR-031`, `SR-041`, `SR-043`, `SR-044`, `SR-049`, `SR-053`, `SR-057`, `SR-405-01`, `SR-407-01`.

---

## ADR-007: Usulan Konfigurasi Better Auth, Provisioning Admin, dan Logging Terstruktur

- **Status:** `Proposed` (belum disetujui tim — mengacu `004-security-requirements.md`, masih dapat berubah)
- **Konteks:** `004-security-requirements.md` §5 & §6 merujuk pada Better Auth serta mencatat kebutuhan logging JSON lintas story (`SR-008`, `SR-018`–`SR-024`).
- **Pernyataan Masalah:** Bagaimana mengonfigurasi autentikasi, pembuatan Admin pertama, dan logging agar bebas kebocoran data sensitif?
- **Keputusan (Usulan):**
  1. **Better Auth:** Mengunci versi npm eksplisit, mengaktifkan `useSecureCookies: true` di produksi, **menonaktifkan** `session.cookieCache` (`SR-034`), mengisi `trustedOrigins` hanya domain produksi (`SR-035`), dan memverifikasi di awal sprint bahwa `scrypt`, opsi `input: false` untuk `role`, serta helper verifikasi ulang kata sandi (`SR-042`) berfungsi sesuai spesifikasi.
  2. **Provisioning Admin (`SR-014`):** Skrip CLI `scripts/create-admin.ts` yang dijalankan terkontrol di lingkungan server dengan kata sandi acak/secret; tidak ada akun Admin bawaan di seed publik.
  3. **Logging (`SR-018`–`SR-024`):** Logger JSON terstruktur (`pino`) ke `stdout` dengan *redaction* otomatis untuk `password`, `currentPassword`, `cookie`, `authorization`, `token`.
  4. **Email pada log login gagal (`SR-008`, `SR-022`):** Mencatat hanya hash SHA-256 terpotong dari input email yang gagal (bukan teks mentah) agar kata sandi yang salah ketik di kolom email tidak bocor ke log.
- **Alternatif yang Dipertimbangkan:** *Auth.js / NextAuth* atau implementasi sesi kustom (namun memerlukan penyesuaian ulang catatan di `004-security-requirements.md`).
- **Konsekuensi:** Menunggu konfirmasi tim apakah tetap memakai Better Auth atau mengevaluasi opsi lain.
- **Persyaratan Terkait:** `SR-003`, `SR-004`, `SR-007`, `SR-008`, `SR-012`, `SR-014`, `SR-015`, `SR-018`–`SR-024`, `SR-034`, `SR-035`, `SR-042`.

---

## ADR-008: Usulan Strategi Rate Limiting Berbasis PostgreSQL & Penanganan IP Proxy

- **Status:** `Proposed` (belum disetujui tim — masih dapat berubah)
- **Konteks:** Deployment serverless (jika memakai Vercel) tidak mempertahankan memori lokal antar request/instance, sedangkan `SR-001`, `SR-016`, `SR-031`, `SR-041`, dan `SR-044` membutuhkan pembatasan laju persisten.
- **Pernyataan Masalah:** Bagaimana menyimpan counter rate limit secara persisten tanpa menambah beban operasional berlebih?
- **Keputusan (Usulan):**
  1. Menggunakan tabel **`rate_limit_buckets`** di PostgreSQL dengan query atomik `INSERT ... ON CONFLICT DO UPDATE` (reset otomatis bila `window_ends_at < NOW()`).
  2. Membaca IP klien secara aman hanya dari header yang diinjeksi reverse proxy/edge terpercaya (misalnya header edge Vercel), bukan header acak dari klien.
  3. Endpoint pra-login (`sign-in`, `sign-up`) dibatasi per IP (di-hash); endpoint pasca-login (`edit profil`, `ajukan permintaan gratis`) dibatasi per `userId` (dan unggah berkas per `userId` + IP).
- **Alternatif yang Dipertimbangkan:** *Upstash Redis* (lebih cepat di trafik tinggi, namun menambah 1 vendor & kredensial baru); *In-memory* (hanya layak bila hosting single-instance container dan menerima reset saat restart).
- **Konsekuensi:** Nol vendor tambahan; baris kedaluwarsa di `rate_limit_buckets` dibersihkan berkala oleh cron (`ADR-009`).
- **Persyaratan Terkait:** `SR-001`, `SR-016`, `SR-031`, `SR-041`, `SR-044`.

---

## ADR-009: Usulan Mekanisme Scheduler Cron 5 Menit (`pg_cron` / `cron-job.org`) & Retry Idempoten

- **Status:** `Proposed` (belum disetujui tim — masih dapat berubah)
- **Konteks:** Paket gratis (Hobby) Vercel membatasi Vercel Cron menjadi 1× per hari, sedangkan kedaluwarsa pesanan berbayar (`60` menit, `US-402`) dan retry payout/refund membutuhkan interval yang lebih rapat.
- **Pernyataan Masalah:** Bagaimana menjalankan tugas terjadwal secara andal tanpa menambah infrastruktur message broker?
- **Keputusan (Usulan):**
  1. Menggunakan **Supabase `pg_cron`** (dengan `pg_net`) atau **`cron-job.org`** untuk memanggil `POST /api/internal/cron/tick` setiap **5 menit** dengan header autentikasi rahasia `X-Cron-Secret` (dibandingkan secara *constant-time*).
  2. Endpoint tersebut menjalankan fungsi idempoten (dilindungi *advisory lock* PostgreSQL / `FOR UPDATE SKIP LOCKED`) untuk: (a) kedaluwarsa pesanan `60` menit + kembalikan stok, (b) konfirmasi otomatis `7` hari (`US-406`), (c) retry `escrow_settlements` berstatus `failed`/`processing` dengan `idempotency_key` tetap, (d) merapikan status permintaan gratis `14` hari (`SR-053`), dan (e) membersihkan baris kedaluwarsa `rate_limit_buckets`.
  3. Evaluasi kedaluwarsa tetap berjalan secara *lazy* pada runtime query/mutasi (`SR-053`).
- **Alternatif yang Dipertimbangkan:** *Vercel Cron Pro* (berbayar); *node-cron* di dalam container bila hosting di Railway/Render/VPS; *BullMQ + Redis* (terlalu berat untuk MVP 14 hari).
- **Konsekuensi:** Gratis, andal, dan tetap akurat meski cron sempat tertunda karena adanya fallback runtime.
- **Persyaratan Terkait:** `US-402`, `US-403`, `US-405`, `US-406`, `US-501`, `SR-043`, `SR-053`, `SR-402-04`.

---

## ADR-010: Usulan Master Data Wilayah Kota Bandung (Tahap Demo Lomba)

- **Status:** `Proposed` (belum disetujui tim — masih dapat berubah)
- **Konteks:** Daftar Kota/Kabupaten dan Kecamatan dipakai sebagai daftar putih terpusat di profil (`US-103`), postingan barang (`US-201`), dan filter katalog (`US-304`, `SR-028`).
- **Pernyataan Masalah:** Wilayah administratif mana yang di-seed pada tahap demo lomba?
- **Keputusan (Usulan):** Untuk tahap demo lomba, dataset statis resmi Kemendagri/BPS yang di-seed ke tabel `regencies` dan `districts` difokuskan pada **Kota Bandung** saja (30 kecamatan). Struktur relasional `regencies` → `districts` tetap dipertahankan agar penambahan wilayah Bandung Raya (Kab. Bandung, Kab. Bandung Barat, Kota Cimahi, Kab. Sumedang) cukup berupa penambahan data seed tanpa migrasi skema.
- **Alternatif yang Dipertimbangkan:** *Bandung Raya (5 wilayah)* atau *Bandung Inti (4 wilayah)* — cakupan lebih luas sesuai frase "Bandung dan sekitarnya" di `003-project-scope.md`, namun memperpanjang daftar filter dan seed data untuk demo lomba 14 hari.
- **Konsekuensi:** Menunggu persetujuan tim apakah demo cukup Kota Bandung atau langsung Bandung Raya.
- **Persyaratan Terkait:** `003-project-scope.md`, `US-103`, `US-201`, `US-304`, `SR-028`.
