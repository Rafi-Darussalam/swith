# Database Design

**Nama project:** Swith  
**Status:** Draft (Belum Disetujui Tim — masih dapat berubah)  
**Dokumen terkait:**
- [001-system-architecture.md](./001-system-architecture.md)
- [003-api-design.md](./003-api-design.md)
- [004-authentication-authorization.md](./004-authentication-authorization.md)
- [005-security-design.md](./005-security-design.md)
- [006-technical-decisions.md](./006-technical-decisions.md)
- [003-acceptance-criteria.md](../02-requirements/003-acceptance-criteria.md)
- [004-security-requirements.md](../02-requirements/004-security-requirements.md)

---

## Daftar Isi

1. [Pertimbangan Teknologi Basis Data](#1-pertimbangan-teknologi-basis-data)
2. [Konvensi Umum Skema](#2-konvensi-umum-skema)
3. [Entity Relationship Diagram (ERD)](#3-entity-relationship-diagram-erd)
4. [Definisi Entitas dan Struktur Tabel](#4-definisi-entitas-dan-struktur-tabel)
5. [Relasi dan Kardinalitas](#5-relasi-dan-kardinalitas)
6. [Constraint dan Strategi Indexing](#6-constraint-dan-strategi-indexing)
7. [Aturan Integritas Data dan Snapshot](#7-aturan-integritas-data-dan-snapshot)
8. [Batas Transaksi (Transaction Boundaries)](#8-batas-transaksi-transaction-boundaries)
9. [Strategi Penghapusan (Immutability vs Soft Delete)](#9-strategi-penghapusan-immutability-vs-soft-delete)
10. [Siklus Hidup Data dan Retensi](#10-siklus-hidup-data-dan-retensi)

---

## 1. Pertimbangan Teknologi Basis Data

**Teknologi (ADR-003):** **Prisma 7 ORM** (**Sudah Pasti**) dengan usulan mesin basis data **PostgreSQL** (usulan penyedia: **Supabase PostgreSQL**, alternatif **Neon PostgreSQL** — masih **Draft / Usulan** dan dapat berubah sebelum persetujuan tim). Raw SQL terparameterisasi digunakan untuk `SELECT ... FOR UPDATE` dan *partial unique index* pada migrasi Prisma.

Alasan pemilihan berdasarkan kebutuhan aktual di `003-acceptance-criteria.md` dan `004-security-requirements.md`:
1. **Partial Unique Index:** Dibutuhkan untuk menegakkan secara atomik di tingkat basis data:
   - Maksimal 1 pengajuan/revisi profil Pemasok berstatus `pending` per profil (`SR-039`).
   - Maksimal 1 pesanan berstatus `pending_payment` per `(requester_user_id, listing_id)` (`SR-043`).
   - Maksimal 1 permintaan barang gratis berstatus `pending` per `(requester_user_id, listing_id)` (`SR-044`).
   - Eksklusivitas dan idempotensi `escrow_settlements` per pesanan (`SR-401-04`, `SR-402-04`).
2. **Row-Level Locking (`SELECT ... FOR UPDATE`) & `CHECK` Constraints:** Menjamin pengurangan/pengembalian stok (`stock_quantity >= 0`) dan transisi status berjalan atomik saat ada dua permintaan bersamaan (`SR-046`, `SR-047`, `SR-401-04`).
3. **Kompatibilitas Better Auth:** Didukung secara native oleh adapter Better Auth (termasuk via Drizzle ORM atau Prisma).
4. **Full-Text / Case-Insensitive Search:** Mendukung pencarian kata kunci pada nama dan deskripsi barang (`US-304`) dengan ekstensi `pg_trgm` atau indeks `GIN` tanpa perlu mesin pencari terpisah (seperti Elasticsearch) pada skala MVP.

> **Catatan:** Pada migrasi Prisma 7, *partial unique index* (`WHERE status = 'pending'`) dan `CHECK` constraint ditambahkan langsung melalui file migrasi SQL Prisma agar penegakan atomik tetap berada di level PostgreSQL.

---

## 2. Konvensi Umum Skema

- **Primary Key Non-Sequential (`UUID`):** Semua entitas bisnis yang terekspos di API (`users`, `supplier_profile_submissions`, `verification_files`, `listings`, `orders`, `free_requests`, `notifications`) menggunakan **UUIDv7** (atau UUIDv4) untuk mencegah enumerasi ID berurutan (`SR-048`, `SR-026`). Tabel master wilayah (`regencies`, `districts`) menggunakan kode wilayah resmi atau slug string/integer terkontrol.
- **Timestamp:** Seluruh kolom waktu menggunakan `TIMESTAMPTZ` dan disimpan/dihitung dalam **UTC** (`SR-018`, `SR-053`, `SR-056`).
- **Mata Uang (IDR):** Disimpan sebagai `BIGINT` dalam satuan Rupiah penuh (tanpa desimal) agar bebas dari kesalahan pembulatan *floating-point*.
- **Normalisasi Nomor WhatsApp:** Disimpan dalam format seragam `628xxxxxxxxxx` (10–14 digit, tanpa `+`, spasi, atau tanda hubung) sesuai AC `US-103` dan `SR-050`.
- **Enum:** Didefinisikan sebagai `TEXT` dengan `CHECK` constraint (atau PostgreSQL `ENUM` yang dikelola migrasi) untuk memudahkan evolusi skema.

---

## 3. Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    users ||--o{ sessions : "has"
    users ||--o{ accounts : "has"
    users ||--o| supplier_profiles : "owns (role=pemasok)"
    users ||--o| requester_profiles : "owns (role=peminta)"
    users ||--o{ verification_files : "uploads"
    users ||--o{ listings : "publishes (verified pemasok)"
    users ||--o{ orders : "buys (peminta)"
    users ||--o{ free_requests : "requests (peminta)"
    users ||--o{ notifications : "receives"

    regencies ||--o{ districts : "contains"
    regencies ||--o{ supplier_profile_submissions : "locates"
    districts ||--o{ supplier_profile_submissions : "locates"
    regencies ||--o{ requester_profiles : "locates"
    districts ||--o{ requester_profiles : "locates"
    regencies ||--o{ listings : "locates"
    districts ||--o{ listings : "locates"

    supplier_profiles ||--o{ supplier_profile_submissions : "has history"
    supplier_profiles |o--o| supplier_profile_submissions : "active_submission_id"
    supplier_profile_submissions ||--o{ submission_files : "attaches"
    verification_files ||--o{ submission_files : "referenced_by"

    listings ||--o{ listing_photos : "has"
    listings ||--o{ orders : "ordered_in"
    listings ||--o{ free_requests : "requested_in"

    orders ||--o{ payment_transactions : "paid_via"
    orders ||--o{ escrow_settlements : "settled_by"
    orders ||--o| order_disputes : "disputed_in"

    free_requests ||--o{ free_request_status_history : "logs"
```

---

## 4. Definisi Entitas dan Struktur Tabel

### 4.1 Domain Autentikasi & Sesi (Better Auth)

#### `users`
Menyimpan identitas akun pengguna (`US-101`, `US-102`).

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `id` | `UUID` | `PK` | ID pengguna non-sequential |
| `email` | `VARCHAR(255)` | `NOT NULL, UNIQUE` | Disimpan dalam bentuk ternormalisasi (`trim` + `lowercase`, `SR-017`) |
| `role` | `VARCHAR(20)` | `NOT NULL, CHECK IN ('pemasok','peminta','admin')` | Ditentukan server; klien tidak bisa mengisi `admin` (`SR-015`) |
| `email_verified` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` | Kolom standar Better Auth (tidak dipakai sebagai gerbang di MVP per deviasi sadar) |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Waktu pembuatan (UTC) |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Waktu pembaruan terakhir |

#### `accounts` & `sessions` (Better Auth)
- `accounts`: menyimpan `provider_id` (`credential`), `user_id` (FK → `users.id`), dan `password_hash` (hash `scrypt`, tidak pernah plaintext, `SR-012`).
- `sessions`: menyimpan `id`, `user_id` (FK → `users.id`), `token_hash` (unik), `expires_at` (7 hari sliding, `SR-006`), `ip_address`, `user_agent`, `created_at`, `updated_at`. Sesi diinvalidasi dengan menghapus baris saat logout atau login baru (`SR-002`, `SR-003`).

---

### 4.2 Domain Master Wilayah

#### `regencies` & `districts`
Daftar putih wilayah cakupan (`US-103`, `US-201`, `US-304`, `SR-028`). Untuk tahap demo lomba di-seed dengan **Kota Bandung** (30 kecamatan, `ADR-010`), dengan struktur relasional tetap siap untuk ekspansi Bandung Raya / Jawa Barat pasca-lomba.

| Tabel | Kolom Utama | Constraint |
|---|---|---|
| `regencies` | `id` (`VARCHAR(16)` PK), `name` (`VARCHAR(100)` NOT NULL UNIQUE), `is_active` (`BOOLEAN` DEFAULT TRUE) | Referensi kota/kabupaten cakupan |
| `districts` | `id` (`VARCHAR(16)` PK), `regency_id` (`VARCHAR(16)` FK → `regencies.id`), `name` (`VARCHAR(100)` NOT NULL), `is_active` (`BOOLEAN` DEFAULT TRUE) | `UNIQUE(regency_id, name)` |

---

### 4.3 Domain Profil & Verifikasi (Epic E1)

#### `supplier_profiles`
Entitas induk profil Pemasok (`US-103`, `US-104`, `US-105`, `SR-040`).

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `id` | `UUID` | `PK` | ID profil Pemasok |
| `user_id` | `UUID` | `NOT NULL, UNIQUE, FK → users.id` | 1:1 dengan akun Pemasok |
| `verification_status` | `VARCHAR(20)` | `NOT NULL DEFAULT 'unsubmitted', CHECK IN ('unsubmitted','pending','verified','rejected')` | `unsubmitted` = belum kirim profil pertama (`US-103` tidak tampil di antrean Admin); `pending` = menunggu verifikasi pertama; `verified` = aktif; `rejected` = pengajuan pertama ditolak |
| `active_submission_id` | `UUID` | `NULL, FK → supplier_profile_submissions.id` | Menunjuk ke pengiriman terakhir yang disetujui Admin (`SR-040`). Halaman publik & kontak selalu membaca dari sini |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | |

#### `supplier_profile_submissions`
Menyimpan seluruh pengajuan pertama dan revisi profil Pemasok sekaligus riwayat keputusan Admin (`SR-033`, `SR-036`, `SR-039`, `SR-040`, sesuai rancangan `004-security-requirements.md` §5).

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `id` | `UUID` | `PK` | ID pengiriman / revisi (diikat pada aksi keputusan Admin, `SR-033`, `SR-039`) |
| `supplier_profile_id` | `UUID` | `NOT NULL, FK → supplier_profiles.id` | |
| `submission_type` | `VARCHAR(16)` | `NOT NULL, CHECK IN ('initial','revision')` | Penanda "pengajuan pertama" atau "revisi" di antrean Admin (`US-104`) |
| `business_name` | `VARCHAR(100)` | `NOT NULL, CHECK (length(trim(business_name)) BETWEEN 2 AND 100)` | |
| `business_type` | `VARCHAR(20)` | `NOT NULL, CHECK IN ('pabrik','toko','bengkel','lainnya')` | |
| `regency_id` | `VARCHAR(16)` | `NOT NULL, FK → regencies.id` | |
| `district_id` | `VARCHAR(16)` | `NOT NULL, FK → districts.id` | Harus milik `regency_id` (divalidasi server & FK komposit) |
| `whatsapp_number` | `VARCHAR(20)` | `NOT NULL` | Format ternormalisasi `628...` (10–14 digit) |
| `payout_channel` | `VARCHAR(50)` | `NOT NULL` | Nama bank atau e-wallet tujuan pencairan dana Pemasok (`ADR-004`, privat, tidak pernah tampil di halaman publik `SR-027`) |
| `payout_account_number` | `VARCHAR(50)` | `NOT NULL` | Nomor rekening / nomor akun e-wallet tujuan pencairan (`ADR-004`, privat) |
| `payout_account_holder` | `VARCHAR(100)` | `NOT NULL` | Nama pemilik rekening/e-wallet tujuan pencairan (`ADR-004`, privat) |
| `status` | `VARCHAR(16)` | `NOT NULL DEFAULT 'pending', CHECK IN ('pending','approved','rejected')` | |
| `reviewed_by_admin_id` | `UUID` | `NULL, FK → users.id` | Diisi saat Admin memutus (`SR-036`); tidak tampil ke Pemasok |
| `reviewed_at` | `TIMESTAMPTZ` | `NULL` | Waktu keputusan Admin (UTC) |
| `rejection_reason` | `VARCHAR(500)` | `NULL, CHECK (status <> 'rejected' OR length(trim(rejection_reason)) BETWEEN 10 AND 500)` | Wajib 10–500 karakter jika ditolak (`US-104`) |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Dipakai untuk urutan antrean (terlama dulu) & rate limit 24 jam (`SR-041`) |

#### `verification_files` & `submission_files`
Menyimpan metadata berkas pendukung identitas usaha Pemasok (`SR-025`, `SR-026`, `SR-037`).

| Tabel | Kolom | Keterangan |
|---|---|---|
| `verification_files` | `id` (`UUID` PK), `owner_user_id` (`UUID` FK → `users.id`), `storage_key` (`VARCHAR(255)` UNIQUE NOT NULL), `mime_type` (`VARCHAR(50)` CHECK IN `image/jpeg`, `image/png`, `application/pdf`), `size_bytes` (`INT` CHECK > 0 AND <= 4194304), `sha256_hash` (`CHAR(64)`), `created_at` (`TIMESTAMPTZ`) | Maksimal **4 MB** (`ADR-005`). Nama file di Supabase Storage dibuat sistem (UUID + ekstensi tervalidasi). Tidak pernah menyimpan nama file asli sebagai path |
| `submission_files` | `submission_id` (`UUID` FK → `supplier_profile_submissions.id`), `file_id` (`UUID` FK → `verification_files.id`), `sort_order` (`SMALLINT` CHECK BETWEEN 1 AND 3) | PK `(submission_id, file_id)`. Memungkinkan revisi (`US-105`) mereferensikan berkas lama milik Pemasok yang sama tanpa menghapus berkas aktif sebelum disetujui |

#### `requester_profiles`
Menyimpan profil Peminta (`US-103`, `US-105`, `SR-030`, `SR-034`).

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `id` | `UUID` | `PK` | |
| `user_id` | `UUID` | `NOT NULL, UNIQUE, FK → users.id` | 1:1 dengan akun Peminta |
| `name` | `VARCHAR(100)` | `NOT NULL, CHECK (length(trim(name)) BETWEEN 2 AND 100)` | Nama usaha atau nama pengrajin |
| `requester_type` | `VARCHAR(20)` | `NOT NULL, CHECK IN ('umkm','pengrajin','pengepul','lainnya')` | |
| `regency_id` | `VARCHAR(16)` | `NOT NULL, FK → regencies.id` | |
| `district_id` | `VARCHAR(16)` | `NOT NULL, FK → districts.id` | |
| `whatsapp_number` | `VARCHAR(20)` | `NOT NULL` | Format ternormalisasi `628...` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | |

> **Kelengkapan Profil (`SR-034`):** Tidak ada kolom boolean `is_complete` yang dapat ditulis klien. Profil dianggap lengkap secara deterministik di server jika baris `requester_profiles` ada dan seluruh kolom wajib valid/tidak kosong.

---

### 4.4 Domain Pengelolaan Barang & Katalog (Epic E2 & E3)

#### `listings`
Menyimpan postingan barang yang ditawarkan Pemasok terverifikasi (`US-201`–`US-204`, `US-301`–`US-304`).

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `id` | `UUID` | `PK` | ID non-sequential |
| `supplier_user_id` | `UUID` | `NOT NULL, FK → users.id` | Pemilik postingan (harus Pemasok terverifikasi saat dibuat) |
| `category` | `VARCHAR(32)` | `NOT NULL, CHECK IN ('bahan_sisa_produksi','barang_berlebih','barang_bekas_layak_pakai')` | 3 jenis barang (`003-project-scope.md`) |
| `listing_type` | `VARCHAR(10)` | `NOT NULL, CHECK IN ('paid','free')` | Terkunci jika ada permintaan E5 `pending`/`approved` (`SR-057`) |
| `title` | `VARCHAR(150)` | `NOT NULL` | Nama barang |
| `description` | `TEXT` | `NOT NULL` | Deskripsi barang |
| `stock_quantity` | `INTEGER` | `NOT NULL, CHECK (stock_quantity >= 0)` | Stok tersisa; tidak pernah negatif (`SR-047`, `SR-401-04`) |
| `unit` | `VARCHAR(30)` | `NOT NULL` | Satuan (misalnya `kg`, `pcs`, `meter`, `karung`); terkunci sesuai `SR-057` |
| `price_per_unit` | `BIGINT` | `NULL, CHECK ((listing_type = 'paid' AND price_per_unit > 0) OR (listing_type = 'free' AND price_per_unit IS NULL))` | Harga tetap per satuan dalam IDR |
| `regency_id` | `VARCHAR(16)` | `NOT NULL, FK → regencies.id` | Lokasi barang |
| `district_id` | `VARCHAR(16)` | `NOT NULL, FK → districts.id` | |
| `status` | `VARCHAR(16)` | `NOT NULL DEFAULT 'active', CHECK IN ('active','out_of_stock','closed')` | `out_of_stock` otomatis saat `stock_quantity = 0` (`US-204`) |
| `version` | `INTEGER` | `NOT NULL DEFAULT 1` | *Optimistic lock* untuk edit stok oleh Pemasok (`SR-047`) |
| `closed_at` | `TIMESTAMPTZ` | `NULL` | Diisi saat Pemasok menutup postingan |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | |

#### `listing_photos`
Menyimpan foto barang (minimal 1, maksimal 5 per postingan; format JPG/PNG/WebP, maks 4 MB per foto; `US-201`, `ADR-006`).

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `id` | `UUID` | `PK` | |
| `listing_id` | `UUID` | `NOT NULL, FK → listings.id ON DELETE CASCADE` | |
| `storage_key` | `VARCHAR(255)` | `NOT NULL UNIQUE` | Key di bucket publik/media |
| `sort_order` | `SMALLINT` | `NOT NULL DEFAULT 1` | Urutan tampilan (foto pertama = thumbnail) |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | |

---

### 4.5 Domain Transaksi Berbayar / Escrow (Epic E4)

#### `orders`
Menyimpan pesanan barang berbayar beserta snapshot harga dan data Peminta (`US-401`–`US-407`, `SR-045`, `SR-401-02`).

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `id` | `UUID` | `PK` | ID non-sequential |
| `order_code` | `VARCHAR(32)` | `NOT NULL, UNIQUE` | Kode referensi ramah manusia (misalnya `SW-20261206-XXXX`) |
| `listing_id` | `UUID` | `NOT NULL, FK → listings.id` | |
| `supplier_user_id` | `UUID` | `NOT NULL, FK → users.id` | Denormalisasi pemilik barang untuk otorisasi cepat (`SR-402-01`) |
| `requester_user_id` | `UUID` | `NOT NULL, FK → users.id` | Peminta pemilik pesanan |
| `quantity` | `INTEGER` | `NOT NULL, CHECK (quantity >= 1)` | |
| `unit_price_snapshot` | `BIGINT` | `NOT NULL, CHECK (unit_price_snapshot > 0)` | Harga terkunci saat pesanan dibuat (`SR-401-02`) |
| `total_amount` | `BIGINT` | `NOT NULL, CHECK (total_amount = unit_price_snapshot * quantity)` | Dihitung di server (`SR-401-02`) |
| `listing_title_snapshot` | `VARCHAR(150)` | `NOT NULL` | Salinan nama barang saat dipesan (`US-203`) |
| `listing_unit_snapshot` | `VARCHAR(30)` | `NOT NULL` | Salinan satuan barang |
| `requester_name_snapshot` | `VARCHAR(100)` | `NOT NULL` | Salinan profil Peminta (`SR-045`) |
| `requester_type_snapshot` | `VARCHAR(20)` | `NOT NULL` | |
| `requester_regency_name_snapshot` | `VARCHAR(100)` | `NOT NULL` | |
| `requester_district_name_snapshot` | `VARCHAR(100)` | `NOT NULL` | |
| `requester_whatsapp_snapshot` | `VARCHAR(20)` | `NOT NULL` | Hanya dikembalikan pada status `paid`..final (`SR-404-02`) |
| `status` | `VARCHAR(20)` | `NOT NULL DEFAULT 'pending_payment', CHECK IN ('pending_payment','paid','completed','cancelled','disputed','refunded')` | State machine E4 (`SR-402-02`) |
| `payment_expires_at` | `TIMESTAMPTZ` | `NOT NULL` | `created_at + 60 menit` (`US-402`, `SR-043`) |
| `paid_at` | `TIMESTAMPTZ` | `NULL` | Waktu konfirmasi sah dari penyedia pembayaran |
| `auto_confirm_at` | `TIMESTAMPTZ` | `NULL` | `paid_at + 7 hari` (`US-406`) |
| `completed_at` | `TIMESTAMPTZ` | `NULL` | Diisi saat payout terkonfirmasi berhasil |
| `cancelled_at` | `TIMESTAMPTZ` | `NULL` | |
| `cancel_reason` | `VARCHAR(32)` | `NULL, CHECK IN ('manual_by_requester','payment_failed','payment_expired')` | |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | |

#### `payment_transactions`
Mencatat sesi pembayaran dan pembayaran masuk dari penyedia pembayaran sandbox (`US-402`, `SR-402-03`, `SR-402-04`).

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `id` | `UUID` | `PK` | |
| `order_id` | `UUID` | `NOT NULL, FK → orders.id` | |
| `provider` | `VARCHAR(32)` | `NOT NULL` | Nama penyedia pembayaran sandbox |
| `provider_reference_id` | `VARCHAR(128)` | `NULL, UNIQUE` | ID transaksi dari gateway |
| `idempotency_key` | `VARCHAR(128)` | `NOT NULL, UNIQUE` | Mencegah pembuatan sesi pembayaran ganda |
| `amount` | `BIGINT` | `NOT NULL, CHECK (amount > 0)` | Harus sama dengan `orders.total_amount` |
| `status` | `VARCHAR(20)` | `NOT NULL DEFAULT 'initiated', CHECK IN ('initiated','paid','failed','expired','late_paid')` | `late_paid` untuk pembayaran masuk setelah pesanan `cancelled` (`US-402`) |
| `checkout_url` | `TEXT` | `NULL` | URL halaman pembayaran sandbox (tidak pernah dimasukkan ke notifikasi, `SR-404-01`) |
| `paid_at` | `TIMESTAMPTZ` | `NULL` | |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | |

#### `escrow_settlements`
Pelacakan terpisah untuk pelepasan dana (*payout*) dan pengembalian dana (*refund*) sesuai kondisi aktual di penyedia pembayaran (`US-402`, `US-403`, `US-405`, `US-406`, `SR-401-04`, `SR-402-04`, `SR-402-05`).

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `id` | `UUID` | `PK` | |
| `order_id` | `UUID` | `NOT NULL, FK → orders.id` | |
| `settlement_type` | `VARCHAR(16)` | `NOT NULL, CHECK IN ('payout','refund')` | |
| `trigger_source` | `VARCHAR(32)` | `NOT NULL, CHECK IN ('manual_confirm','auto_confirm','admin_dispute_release','admin_dispute_refund','late_payment_refund')` | Asal pemicu settlement |
| `amount` | `BIGINT` | `NOT NULL, CHECK (amount > 0)` | |
| `status` | `VARCHAR(16)` | `NOT NULL DEFAULT 'pending', CHECK IN ('pending','processing','failed','succeeded')` | Status aktual di penyedia pembayaran |
| `idempotency_key` | `VARCHAR(128)` | `NOT NULL, UNIQUE` | Kunci idempotensi tetap untuk semua percobaan retry ke gateway |
| `provider_reference_id` | `VARCHAR(128)` | `NULL, UNIQUE` | ID payout/refund dari gateway |
| `retry_count` | `SMALLINT` | `NOT NULL DEFAULT 0` | |
| `last_error_code` | `VARCHAR(64)` | `NULL` | Kode error non-sensitif untuk diagnostik retry |
| `settled_at` | `TIMESTAMPTZ` | `NULL` | Diisi saat terkonfirmasi `succeeded` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | |

> **Jaminan Mutual Exclusion (`SR-401-04`):** `UNIQUE(order_id)` pada `escrow_settlements` memastikan setiap pesanan hanya dapat memiliki **maksimal satu** proses penyelesaian dana (baik `payout`, `refund` sengketa, maupun `refund` pembayaran terlambat), sehingga dana mustahil dilepas sekaligus dikembalikan atau diproses dua kali.

#### `order_disputes`
Menyimpan laporan masalah Peminta dan keputusan final satu kali oleh Admin (`US-405`, `SR-405-01`, `SR-405-02`).

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `id` | `UUID` | `PK` | |
| `order_id` | `UUID` | `NOT NULL, UNIQUE, FK → orders.id` | Maksimal 1 laporan per pesanan (`US-405`) |
| `requester_user_id` | `UUID` | `NOT NULL, FK → users.id` | Pelapor |
| `reason` | `TEXT` | `NOT NULL` | Alasan tertulis (batas panjang `[N]`–`[M]` ditetapkan di ADR-006) |
| `decision` | `VARCHAR(24)` | `NULL, CHECK IN ('release_to_supplier','refund_to_requester')` | Keputusan final Admin |
| `decision_note` | `VARCHAR(500)` | `NULL` | Catatan opsional Admin |
| `decided_by_admin_id` | `UUID` | `NULL, FK → users.id` | |
| `decided_at` | `TIMESTAMPTZ` | `NULL` | |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | |

#### `webhook_events`
Mencatat callback/webhook penyedia pembayaran yang sudah diterima untuk menjamin idempotensi (`SR-402-04`).

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `id` | `UUID` | `PK` | |
| `provider` | `VARCHAR(32)` | `NOT NULL` | |
| `provider_event_id` | `VARCHAR(128)` | `NOT NULL` | `UNIQUE(provider, provider_event_id)` |
| `event_type` | `VARCHAR(64)` | `NOT NULL` | |
| `payload_sha256` | `CHAR(64)` | `NOT NULL` | Hash payload untuk audit tanpa menyimpan data pembayaran sensitif |
| `processed_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | |

---

### 4.6 Domain Barang Gratis (Epic E5)

#### `free_requests`
Menyimpan permintaan barang gratis beserta salinan data Peminta dan barang (`US-501`–`US-503`, `US-505`, `SR-045`, `SR-048`, `SR-053`).

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `id` | `UUID` | `PK` | ID non-sequential (`SR-048`) |
| `listing_id` | `UUID` | `NOT NULL, FK → listings.id` | |
| `supplier_user_id` | `UUID` | `NOT NULL, FK → users.id` | Pemilik barang |
| `requester_user_id` | `UUID` | `NOT NULL, FK → users.id` | Peminta |
| `quantity` | `INTEGER` | `NOT NULL, CHECK (quantity >= 1)` | |
| `note` | `VARCHAR(300)` | `NULL, CHECK (note IS NULL OR length(trim(note)) BETWEEN 2 AND 300)` | Opsional, teks biasa (`US-501`) |
| `listing_title_snapshot` | `VARCHAR(150)` | `NOT NULL` | Salinan nama barang (`SR-045`) |
| `listing_unit_snapshot` | `VARCHAR(30)` | `NOT NULL` | Salinan satuan barang (`SR-045`) |
| `requester_name_snapshot` | `VARCHAR(100)` | `NOT NULL` | Salinan profil Peminta (`SR-045`) |
| `requester_type_snapshot` | `VARCHAR(20)` | `NOT NULL` | |
| `requester_regency_name_snapshot` | `VARCHAR(100)` | `NOT NULL` | |
| `requester_district_name_snapshot` | `VARCHAR(100)` | `NOT NULL` | |
| `requester_whatsapp_snapshot` | `VARCHAR(20)` | `NOT NULL` | Hanya dikembalikan lewat endpoint kontak saat `status = 'approved'` (`SR-051`) |
| `status` | `VARCHAR(24)` | `NOT NULL DEFAULT 'pending', CHECK IN ('pending','approved','rejected','cancelled','expired','cancelled_by_supplier')` | State machine E5 (`SR-046`) |
| `rejection_reason` | `VARCHAR(300)` | `NULL, CHECK (rejection_reason IS NULL OR length(trim(rejection_reason)) BETWEEN 2 AND 300)` | Opsional saat ditolak Pemasok atau alasan sistem saat postingan ditutup |
| `expires_at` | `TIMESTAMPTZ` | `NOT NULL` | `created_at + 14 hari` (UTC, dievaluasi pada runtime per `SR-053`) |
| `decided_at` | `TIMESTAMPTZ` | `NULL` | |
| `cancelled_at` | `TIMESTAMPTZ` | `NULL` | Dipakai mengecek jeda `[10]` menit pasca batal oleh Peminta (`SR-044`) |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | |

#### `free_request_status_history`
Riwayat perubahan status tambah-saja (*append-only*) yang tidak dapat diubah atau dihapus lewat aplikasi (`SR-056`).

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `id` | `UUID` | `PK` | |
| `free_request_id` | `UUID` | `NOT NULL, FK → free_requests.id` | |
| `actor_type` | `VARCHAR(16)` | `NOT NULL, CHECK IN ('requester','supplier','system')` | |
| `actor_user_id` | `UUID` | `NULL, FK → users.id` | `NULL` jika `actor_type = 'system'` |
| `from_status` | `VARCHAR(24)` | `NULL` | `NULL` saat pembuatan awal |
| `to_status` | `VARCHAR(24)` | `NOT NULL` | |
| `system_reason` | `VARCHAR(100)` | `NULL` | Contoh: `expired_14d`, `listing_closed` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | UTC |

---

### 4.7 Domain Notifikasi In-App (`US-408`, `US-504`)

#### `notifications`
Menyimpan notifikasi di dalam aplikasi tanpa informasi sensitif pembayaran maupun nomor WhatsApp (`SR-029`, `SR-051`, `SR-402-04`, `SR-404-01`).

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `id` | `UUID` | `PK` | |
| `recipient_user_id` | `UUID` | `NOT NULL, FK → users.id` | Pemilik notifikasi |
| `category` | `VARCHAR(32)` | `NOT NULL` | Contoh: `order_status`, `refund_succeeded`, `free_request_incoming`, `free_request_status` |
| `entity_type` | `VARCHAR(20)` | `NOT NULL, CHECK IN ('order','free_request','listing')` | |
| `entity_id` | `UUID` | `NOT NULL` | ID pesanan, permintaan, atau barang (untuk agregasi `US-504`) |
| `dedup_key` | `VARCHAR(128)` | `NULL, UNIQUE` | Kunci idempotensi agar pemicu berulang tidak membuat notifikasi duplikat (`SR-402-04`) |
| `title` | `VARCHAR(150)` | `NOT NULL` | Teks biasa |
| `body` | `VARCHAR(500)` | `NOT NULL` | Teks biasa, bebas WhatsApp & token pembayaran |
| `aggregated_count` | `INTEGER` | `NOT NULL DEFAULT 1` | Untuk menggabung notifikasi permintaan gratis baru pada barang yang sama (`US-504`) |
| `is_read` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` | |
| `read_at` | `TIMESTAMPTZ` | `NULL` | |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | |

---

### 4.8 Domain Infrastruktural: Rate Limiting (`ADR-008`)

#### `rate_limit_buckets`
Menyimpan counter *rate limiting* di PostgreSQL Supabase agar persisten pada deployment serverless Vercel tanpa vendor Redis tambahan (`SR-001`, `SR-016`, `SR-031`, `SR-041`, `SR-044`).

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `bucket_key` | `VARCHAR(191)` | `PK` | Format `<scope>:<identifier>` (misal `login:<ip_hash>`, `profile_edit:<userId>`) |
| `hit_count` | `INTEGER` | `NOT NULL DEFAULT 1` | Jumlah percobaan pada jendela aktif |
| `window_ends_at` | `TIMESTAMPTZ` | `NOT NULL` | Waktu berakhir jendela (UTC); baris kedaluwarsa di-reset atomik via `INSERT ... ON CONFLICT DO UPDATE` dan dibersihkan berkala oleh cron |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | |

---

## 5. Relasi dan Kardinalitas

| Relasi | Kardinalitas | Keterangan Bisnis |
|---|---|---|
| `users` → `supplier_profiles` | `1 : 0..1` | Hanya pengguna ber-role `pemasok`. Admin tidak punya profil (`SR-030`). |
| `users` → `requester_profiles` | `1 : 0..1` | Hanya pengguna ber-role `peminta`. |
| `supplier_profiles` → `supplier_profile_submissions` | `1 : 0..N` | Riwayat seluruh pengajuan pertama & revisi; maksimal 1 berstatus `pending`. |
| `supplier_profile_submissions` ↔ `verification_files` | `N : M` (via `submission_files`) | 1–3 berkas per pengiriman; revisi dapat memakai ulang berkas milik Pemasok yang sama. |
| `users` (Pemasok) → `listings` | `1 : 0..N` | Hanya Pemasok terverifikasi yang dapat membuat postingan. |
| `listings` → `listing_photos` | `1 : 1..N` | Minimal 1 foto per postingan (`US-201`). |
| `listings` → `orders` | `1 : 0..N` | Hanya untuk barang dengan `listing_type = 'paid'`. |
| `orders` → `escrow_settlements` | `1 : 0..1` | Maksimal 1 proses payout atau refund per pesanan (`SR-401-04`). |
| `orders` → `order_disputes` | `1 : 0..1` | Maksimal 1 laporan masalah per pesanan (`US-405`). |
| `listings` → `free_requests` | `1 : 0..N` | Hanya untuk barang dengan `listing_type = 'free'`. |
| `free_requests` → `free_request_status_history` | `1 : 1..N` | Minimal 1 entri saat dibuat; bertambah setiap transisi status (`SR-056`). |

---

## 6. Constraint dan Strategi Indexing

### 6.1 Partial Unique Indexes (Penegakan Aturan Bisnis Atomik)

```sql
-- SR-039: Maksimal 1 pengajuan/revisi profil Pemasok berstatus pending per profil
CREATE UNIQUE INDEX uq_supplier_one_pending_submission
  ON supplier_profile_submissions (supplier_profile_id)
  WHERE status = 'pending';

-- SR-043: Maksimal 1 pesanan Menunggu pembayaran per Peminta per barang
CREATE UNIQUE INDEX uq_order_one_pending_per_requester_listing
  ON orders (requester_user_id, listing_id)
  WHERE status = 'pending_payment';

-- SR-044: Maksimal 1 permintaan barang gratis Menunggu per Peminta per barang
-- Catatan: sebelum insert, permintaan pending yang sudah lewat expires_at (SR-053)
-- ditransisikan ke 'expired' terlebih dahulu dalam transaksi yang sama.
CREATE UNIQUE INDEX uq_free_req_one_pending_per_requester_listing
  ON free_requests (requester_user_id, listing_id)
  WHERE status = 'pending';

-- US-504: Satu notifikasi belum dibaca yang diagregasi per barang untuk permintaan gratis masuk
CREATE UNIQUE INDEX uq_notif_unread_free_req_per_listing
  ON notifications (recipient_user_id, entity_id)
  WHERE category = 'free_request_incoming' AND is_read = FALSE;
```

### 6.2 Indeks Kinerja Query Utama

| Tabel | Indeks | Tujuan / Story |
|---|---|---|
| `supplier_profile_submissions` | `(status, created_at ASC) WHERE status = 'pending'` | Antrean verifikasi Admin terlama dulu (`US-104`) |
| `listings` | `(status, category, listing_type, regency_id, district_id, created_at DESC)` | Daftar barang publik & filter kombinasi (`US-301`, `US-304`) |
| `listings` | `GIN (to_tsvector('indonesian', title || ' ' || description))` atau `pg_trgm` | Pencarian kata kunci pada nama & deskripsi (`US-304`) |
| `listings` | `(supplier_user_id, created_at DESC)` | Daftar postingan saya (`US-202`) |
| `orders` | `(requester_user_id, created_at DESC)` | Riwayat pesanan Peminta berpaginasi (`US-407`, `SR-407-01`) |
| `orders` | `(supplier_user_id, created_at DESC)` | Pesanan masuk Pemasok (`US-404`) |
| `orders` | `(status, payment_expires_at) WHERE status = 'pending_payment'` | Worker kedaluwarsa pesanan 60 menit (`US-402`, `SR-043`) |
| `orders` | `(status, auto_confirm_at) WHERE status = 'paid'` | Worker konfirmasi otomatis 7 hari (`US-406`) |
| `escrow_settlements` | `(status, updated_at) WHERE status IN ('pending','processing','failed')` | Worker retry payout/refund idempoten (`US-402`, `US-403`, `US-405`) |
| `free_requests` | `(listing_id, status, created_at ASC)` | Daftar permintaan per barang untuk Pemasok (`US-502`) & hitung batas `[20]` (`SR-044`) |
| `free_requests` | `(requester_user_id, created_at DESC)` | Permintaan saya (`US-505`) & hitung batas `[5]` (`SR-044`) |
| `free_requests` | `(requester_user_id, listing_id, cancelled_at DESC) WHERE status = 'cancelled'` | Cek jeda `[10]` menit pasca batal (`SR-044`) |
| `notifications` | `(recipient_user_id, is_read, created_at DESC)` | Daftar notifikasi & badge unread (`US-408`, `US-504`) |

---

## 7. Aturan Integritas Data dan Snapshot

1. **Snapshot Data Peminta & Barang (`SR-045`, `SR-401-02`):** Saat `orders` atau `free_requests` dibuat, server menyalin `name`, `requester_type`, nama `regency`/`district`, `whatsapp_number` dari `requester_profiles`, serta `title`, `unit` (dan `price_per_unit` pada `orders`) dari `listings`. Perubahan profil Peminta atau edit barang sesudahnya tidak pernah mengubah baris pesanan/permintaan yang sudah ada.
2. **Kontak Pemasok Dibaca dari Profil Aktif (`SR-040`):** Kontak Pemasok tidak di-snapshot ke pesanan/permintaan, melainkan selalu di-join melalui `supplier_profiles.active_submission_id` sehingga revisi yang belum disetujui tidak tampil dan revisi yang disetujui langsung berlaku.
3. **Konsistensi Wilayah:** `district_id` harus milik `regency_id` yang dipilih. Dapat ditegakkan di basis data dengan `UNIQUE(id, regency_id)` pada `districts` dan composite FK `(district_id, regency_id)`.

---

## 8. Batas Transaksi (Transaction Boundaries)

Operasi berikut **wajib** berjalan dalam satu transaksi ACID (`BEGIN ... COMMIT`):

| Operasi | Tabel yang Dikunci & Diubah | Jaminan Keamanan / Bisnis |
|---|---|---|
| **Buat Pesanan (`US-401`)** | Lock `listings` (`FOR UPDATE`), validasi stok & harga, kurangi `stock_quantity` (ubah ke `out_of_stock` jika 0), cek batas pending `[3]`, insert `orders`, insert `notifications` Pemasok. | `SR-401-02`, `SR-401-04`, `SR-043` |
| **Batalkan / Kedaluwarsa Pesanan (`US-402`)** | Lock `orders` (`WHERE status = 'pending_payment'`) & `listings` (`FOR UPDATE`), ubah order → `cancelled`, tambah kembali `stock_quantity`, ubah `out_of_stock` → `active` (jika tidak `closed`), insert `notifications`. | `SR-043`, `SR-401-04`, `SR-402-02` |
| **Konfirmasi Pembayaran Webhook (`US-402`)** | Insert `webhook_events` (`ON CONFLICT DO NOTHING`), lock `orders`, update `payment_transactions`, ubah order → `paid` (atau buat `escrow_settlements` refund jika order sudah `cancelled`), insert `notifications`. | `SR-402-03`, `SR-402-04` |
| **Inisiasi Pelepasan Dana (`US-403`, `US-406`)** | Lock `orders` (`WHERE status = 'paid'`), pastikan tidak ada `order_disputes` dan tidak ada `escrow_settlements`, insert `escrow_settlements(type='payout', status='pending')`. Pemanggilan HTTP ke gateway dilakukan **setelah** commit lock ini agar koneksi DB tidak tertahan saat I/O eksternal. | `SR-401-04`, `SR-402-02`, `SR-402-04` |
| **Keputusan Sengketa Admin (`US-405`)** | Lock `order_disputes` (`WHERE decision IS NULL`) & `orders` (`WHERE status = 'disputed'`), simpan `decision` final, insert `escrow_settlements` (`payout` atau `refund`). | `SR-405-02`, `SR-401-04` |
| **Setujui Permintaan Gratis (`US-502`)** | Lock `free_requests` (`WHERE status = 'pending'`) & `listings` (`FOR UPDATE`), cek `NOW() < expires_at` (`SR-053`), cek `stock_quantity >= quantity`, kurangi stok, ubah status → `approved`, insert `free_request_status_history`, insert `notifications`. | `SR-046`, `SR-047`, `SR-056` |
| **Batalkan Persetujuan Gratis (`US-502`)** | Lock `free_requests` (`WHERE status = 'approved'`) & `listings` (`FOR UPDATE`), ubah status → `cancelled_by_supplier`, kembalikan stok (hanya sekali), ubah `out_of_stock` → `active` (jika tidak `closed`), insert `free_request_status_history`, insert `notifications`. | `SR-046`, `SR-047`, `SR-056` |
| **Tutup Postingan (`US-204`)** | Lock `listings` (`FOR UPDATE`), ubah `status = 'closed'`, update semua `free_requests` berstatus `pending` menjadi `rejected` dengan alasan sistem, insert `free_request_status_history` & `notifications` untuk tiap Peminta terdampak. | `SR-046`, `SR-056` |
| **Keputusan Verifikasi / Revisi Admin (`US-104`, `US-105`)** | Lock `supplier_profile_submissions` (`WHERE status = 'pending'`), update status & metadata keputusan, update `supplier_profiles` (`verification_status` dan `active_submission_id` jika disetujui). | `SR-033`, `SR-039`, `SR-040` |

---

## 9. Strategi Penghapusan (Immutability vs Soft Delete)

- **Tidak ada Hard Delete pada Data Transaksi & Audit:** Entitas `supplier_profile_submissions`, `orders`, `payment_transactions`, `escrow_settlements`, `order_disputes`, `free_requests`, `free_request_status_history`, dan `webhook_events` bersifat **non-deletable** dari aplikasi untuk menjaga integritas audit (`SR-036`, `SR-056`).
- **Penutupan Postingan sebagai Pengganti Hapus (`US-204`):** Postingan yang tidak lagi ditawarkan diubah statusnya menjadi `closed` (`closed_at` diisi), bukan dihapus, sehingga riwayat pesanan dan permintaan yang merujuk `listing_id` tetap utuh.
- **Akun Pengguna:** Fitur penghapusan akun tidak termasuk dalam MVP (`001-product-backlog.md`). Jika diperlukan pasca-MVP, kolom `deleted_at` atau anonimisasi PII dapat ditambahkan tanpa memutus integritas FK transaksi.

---

## 10. Siklus Hidup Data dan Retensi

Sesuai deviasi sadar pada `004-security-requirements.md` §4:
- **Berkas Verifikasi Pemasok (`verification_files`):** Lama retensi dan penghapusan otomatis berkas lama setelah revisi disetujui belum ditetapkan pada MVP lomba dengan data demo (lihat ADR-005). Saat ini berkas lama tetap dipertahankan di bucket privat untuk menjaga keterlacakan riwayat verifikasi (`SR-036`).
- **Salinan Data Pribadi (`SR-045`):** Salinan nama dan WhatsApp Peminta pada `orders` dan `free_requests` tidak memiliki jadwal pembersihan otomatis di MVP; perlu kebijakan retensi & anonimisasi sebelum operasional produksi nyata di luar lomba.
- **Sesi Kedaluwarsa (`sessions`):** Baris sesi yang `expires_at < NOW()` dibersihkan berkala oleh Better Auth atau cron job agar tabel tidak membengkak.
- **Status Kedaluwarsa (`orders`, `free_requests`):** Transisi ke `cancelled` (60 menit) dan `expired` (14 hari) ditegakkan secara *lazy* pada runtime query/mutasi (`SR-053`) dan dirapikan secara berkala oleh cron job idempoten.
