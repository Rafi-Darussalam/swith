# Database Schema

**Nama project:** Swith  
**Status:** Accepted  
**Dokumen terkait:** [001-entity-relationship-diagram.md](./001-entity-relationship-diagram.md), [003-data-integrity-and-constraints.md](./003-data-integrity-and-constraints.md)

---

## 1. Konvensi Umum Skema

- **Primary Key Non-Sequential (`UUID`):** Semua entitas bisnis yang terekspos di API memakai UUIDv7/UUIDv4 untuk mencegah enumerasi ID (`SR-048`, `SR-026`, `SR-060`).
- **Timestamp (`TIMESTAMPTZ` UTC):** Seluruh kolom waktu disimpan dan dihitung dalam UTC (`SR-018`, `SR-053`, `SR-056`).
- **Mata Uang (`BIGINT`):** Nominal Rupiah penuh tanpa desimal.
- **WhatsApp:** Format ternormalisasi `628xxxxxxxxxx` (10–14 digit, `US-103`, `SR-050`).

## 2. Domain Autentikasi & Wilayah

- **`users`**: `id` (UUID PK), `email` (VARCHAR 255 UNIQUE ternormalisasi `SR-017`), `role` (`'pemasok'|'peminta'|'admin'`, ditentukan server `SR-015`), `email_verified` (BOOLEAN), `created_at`, `updated_at`.
- **`accounts`**: `id`, `user_id` (FK), `provider_id`, `password_hash` (`scrypt`, `SR-012`), `created_at`, `updated_at`.
- **`sessions`**: `id`, `user_id` (FK), `token_hash` (UNIQUE), `expires_at` (7 hari sliding, `SR-006`), `ip_address`, `user_agent`, `created_at`, `updated_at`.
- **`regencies`**: `id` (VARCHAR 16 PK), `name` (VARCHAR 100 UNIQUE), `is_active` (BOOLEAN).
- **`districts`**: `id` (VARCHAR 16 PK), `regency_id` (FK → `regencies.id`), `name` (VARCHAR 100), `is_active` (BOOLEAN). `UNIQUE(regency_id, name)` & `UNIQUE(id, regency_id)`.

## 3. Domain Profil & Verifikasi (Epic E1)

- **`supplier_profiles`**: `id` (UUID PK), `user_id` (UUID UNIQUE FK → `users.id`), `verification_status` (`'unsubmitted'|'pending'|'verified'|'rejected'`), `active_submission_id` (UUID NULL FK → `supplier_profile_submissions.id`, `SR-040`), `created_at`, `updated_at`.
- **`supplier_profile_submissions`** (pengajuan pertama + revisi + riwayat keputusan Admin `SR-036`):
  - `id` (UUID PK), `supplier_profile_id` (FK), `submission_type` (`'initial'|'revision'`), `business_name` (2–100 char), `business_type` (`'pabrik'|'toko'|'bengkel'|'lainnya'`), `regency_id`, `district_id`, `whatsapp_number` (VARCHAR 20).
  - _Usulan rekening pencairan (`ADR-004`, privat `SR-027`):_ `payout_channel` (VARCHAR 50), `payout_account_number` (VARCHAR 50), `payout_account_holder` (VARCHAR 100).
  - _Keputusan Admin:_ `status` (`'pending'|'approved'|'rejected'`), `reviewed_by_admin_id` (UUID NULL FK), `reviewed_at` (TIMESTAMPTZ NULL), `rejection_reason` (VARCHAR 500 NULL, wajib 10–500 char jika ditolak), `created_at`.
- **`verification_files`**: `id` (UUID PK), `owner_user_id` (FK), `storage_key` (UNIQUE, nama acak sistem `SR-025`), `mime_type` (`'image/jpeg'|'image/png'|'application/pdf'`), `size_bytes` (`CHECK > 0 AND <= 4194304` usulan 4 MB `ADR-005` / 5 MB bila container), `sha256_hash` (CHAR 64), `created_at`.
- **`submission_files`**: `submission_id` (FK), `file_id` (FK), `sort_order` (1–3). PK `(submission_id, file_id)`.
- **`requester_profiles`**: `id` (UUID PK), `user_id` (UUID UNIQUE FK), `name` (2–100 char), `requester_type` (`'umkm'|'pengrajin'|'pengepul'|'lainnya'`), `regency_id`, `district_id`, `whatsapp_number`, `created_at`, `updated_at`. _(Kelengkapan dihitung server tanpa kolom boolean dari klien, `SR-034`.)_

## 4. Domain Pengelolaan Barang (Epic E2 & E3)

- **`listings`**: `id` (UUID PK), `supplier_user_id` (FK), `category` (`'bahan_sisa_produksi'|'barang_berlebih'|'barang_bekas_layak_pakai'`), `listing_type` (`'paid'|'free'`), `title` (VARCHAR 150), `description` (TEXT), `stock_quantity` (INT `CHECK >= 0`, `SR-061`), `unit` (VARCHAR 30), `price_per_unit` (BIGINT NULL, `CHECK` konsisten dengan `listing_type`), `regency_id`, `district_id`, `status` (`'active'|'out_of_stock'|'closed'`), `version` (INT DEFAULT 1 untuk _optimistic lock_ `SR-047`), `closed_at`, `created_at`, `updated_at`.
- **`listing_photos`**: `id` (UUID PK), `listing_id` (FK ON DELETE CASCADE), `storage_key` (UNIQUE), `mime_type` (`'image/jpeg'|'image/png'`, hanya JPG/PNG sesuai `SR-059`), `size_bytes` (INT), `sort_order` (SMALLINT), `created_at`.

### 4.1 Urutan Katalog Publik dan Cursor (`ADR-019`)

Katalog publik tidak menyimpan kolom cursor atau nomor halaman di tabel. Posisi lanjutan diturunkan dari pasangan `created_at` (presisi mikrodetik `TIMESTAMPTZ`) dan `id`, dengan urutan `created_at DESC, id DESC`. Token cursor adalah representasi transport berversi yang divalidasi di server; cursor selalu dibatasi fingerprint atas filter dan sorting yang sama. Indeks yang tersedia adalah `(status, created_at DESC)`; evaluasi apakah tie-break `id DESC` memerlukan indeks komposit dicatat dalam [004-indexing-and-performance.md](./004-indexing-and-performance.md). Tidak ada perubahan kolom skema untuk mendukung cursor.

## 5. Domain Transaksi Berbayar / Escrow (Epic E4)

- **`orders`**: `id` (UUID PK), `order_code` (VARCHAR 32 UNIQUE), `listing_id` (FK), `supplier_user_id` (FK), `requester_user_id` (FK), `quantity` (INT `>= 1`), `unit_price_snapshot` (BIGINT `> 0`), `total_amount` (BIGINT `= unit_price_snapshot * quantity`, `SR-401-02`), `listing_title_snapshot`, `listing_unit_snapshot`, `requester_name_snapshot`, `requester_type_snapshot`, `requester_regency_name_snapshot`, `requester_district_name_snapshot`, `requester_whatsapp_snapshot` (`SR-045`), `status` (`'pending_payment'|'paid'|'completed'|'cancelled'|'disputed'|'refunded'`), `payment_expires_at`, `paid_at`, `auto_confirm_at`, `completed_at`, `cancelled_at`, `cancel_reason`, `created_at`, `updated_at`.
- **`payment_transactions`**: `id` (UUID PK), `order_id` (FK), `provider` (VARCHAR 32), `provider_reference_id` (UNIQUE NULL), `idempotency_key` (UNIQUE), `amount` (BIGINT), `status` (`'initiated'|'paid'|'failed'|'expired'|'late_paid'`), `checkout_url` (TEXT NULL), `paid_at`, `created_at`, `updated_at`.
- **`escrow_settlements`**: `id` (UUID PK), `order_id` (UUID UNIQUE FK — menjamin mutual exclusion payout vs refund `SR-401-04`), `settlement_type` (`'payout'|'refund'`), `trigger_source` (`'manual_confirm'|'auto_confirm'|'admin_dispute_release'|'admin_dispute_refund'|'late_payment_refund'`), `amount` (BIGINT), `status` (`'pending'|'processing'|'failed'|'succeeded'`), `idempotency_key` (UNIQUE), `provider_reference_id` (UNIQUE NULL), `retry_count` (SMALLINT), `last_error_code` (VARCHAR 64 NULL), `settled_at`, `created_at`, `updated_at`.
- **`order_disputes`**: `id` (UUID PK), `order_id` (UUID UNIQUE FK — maks 1 laporan/pesanan `US-405`), `requester_user_id` (FK), `reason` (TEXT), `decision` (`'release_to_supplier'|'refund_to_requester'` NULL), `decision_note` (VARCHAR 500 NULL), `decided_by_admin_id` (FK NULL), `decided_at`, `created_at`.
- **`webhook_events`**: `id` (UUID PK), `provider`, `provider_event_id` (`UNIQUE(provider, provider_event_id)`, `SR-402-04`), `event_type`, `payload_sha256` (CHAR 64), `processed_at`.

## 6. Domain Barang Gratis, Notifikasi, & Rate Limit

- **`free_requests`**: `id` (UUID PK, `SR-048`), `listing_id` (FK), `supplier_user_id` (FK), `requester_user_id` (FK), `quantity` (INT `>= 1`), `note` (VARCHAR 300 NULL), `listing_title_snapshot`, `listing_unit_snapshot`, `requester_name_snapshot`, `requester_type_snapshot`, `requester_regency_name_snapshot`, `requester_district_name_snapshot`, `requester_whatsapp_snapshot` (`SR-045`), `status` (`'pending'|'approved'|'rejected'|'cancelled'|'expired'|'cancelled_by_supplier'`), `rejection_reason` (VARCHAR 300 NULL), `expires_at` (`created_at + 14 hari`, `SR-053`), `decided_at`, `cancelled_at`, `created_at`, `updated_at`.
- **`free_request_status_history`** (_append-only_, `SR-056`): `id` (UUID PK), `free_request_id` (FK), `actor_type` (`'requester'|'supplier'|'system'`), `actor_user_id` (FK NULL), `from_status` (NULL), `to_status`, `system_reason` (NULL), `created_at`.
- **`notifications`**: `id` (UUID PK), `recipient_user_id` (FK), `category`, `entity_type` (`'order'|'free_request'|'listing'`), `entity_id` (UUID), `dedup_key` (VARCHAR 128 UNIQUE NULL, `SR-402-04`), `title` (VARCHAR 150), `body` (VARCHAR 500), `aggregated_count` (INT DEFAULT 1, `US-504`), `is_read` (BOOLEAN), `read_at`, `created_at`, `updated_at`.
- **`rate_limit_buckets`** (usulan `ADR-008`): `bucket_key` (VARCHAR 191 PK), `hit_count` (INT), `window_ends_at` (TIMESTAMPTZ), `updated_at`.
