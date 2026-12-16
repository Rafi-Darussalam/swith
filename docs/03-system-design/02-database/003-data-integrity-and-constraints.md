# Data Integrity, Constraints, and Transaction Boundaries

**Nama project:** Swith  
**Status:** Accepted  
**Dokumen terkait:** [002-database-schema.md](./002-database-schema.md), [004-indexing-and-performance.md](./004-indexing-and-performance.md)

---

## 1. Partial Unique Indexes (Penegakan Atomik di Level DB)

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
-- (Permintaan pending yang sudah melewati expires_at ditransisikan ke 'expired'
-- terlebih dahulu dalam transaksi yang sama sesuai SR-053)
CREATE UNIQUE INDEX uq_free_req_one_pending_per_requester_listing
  ON free_requests (requester_user_id, listing_id)
  WHERE status = 'pending';

-- US-504: Agregasi notifikasi permintaan gratis masuk yang belum dibaca per barang
CREATE UNIQUE INDEX uq_notif_unread_free_req_per_listing
  ON notifications (recipient_user_id, entity_id)
  WHERE category = 'free_request_incoming' AND is_read = FALSE;
```

## 2. Aturan Integritas Utama

- **Stok Non-Negatif (`SR-047`, `SR-061`, `SR-401-04`):** `CHECK (stock_quantity >= 0)` pada `listings`, dikombinasikan dengan `SELECT ... FOR UPDATE` saat mutasi stok.
- **Mutual Exclusion Settlement (`SR-401-04`):** `UNIQUE(order_id)` pada `escrow_settlements` memastikan setiap pesanan hanya bisa memiliki maksimal 1 proses `payout` atau `refund`.
- **Konsistensi Wilayah (`SR-028`):** Composite FK `(district_id, regency_id)` ke `districts(id, regency_id)` menjamin kecamatan selalu milik kota/kabupaten yang dipilih.
- **Snapshot vs Profil Aktif (`SR-040`, `SR-045`):** Data Peminta dan harga disalin ke `orders`/`free_requests`; kontak Pemasok selalu dibaca dari `supplier_profiles.active_submission_id`.

## 3. Batas Transaksi (ACID Transaction Boundaries)

| Operasi | Tabel yang Dikunci & Diubah dalam 1 `prisma.$transaction` | SR Terkait |
| --- | --- | --- |
| **Buat Pesanan (`US-401`)** | Lock `listings` (`FOR UPDATE`), validasi aktif/paid/harga/stok, kurangi stok (→ `out_of_stock` jika 0), cek kuota pending, insert `orders` + `notifications`. | `SR-043`, `SR-061`, `SR-401-02`, `SR-401-04` |
| **Batalkan / Kedaluwarsa Pesanan (`US-402`)** | Lock `orders` (`WHERE status='pending_payment'`) & `listings`, ubah → `cancelled`, pulihkan stok & status `active` (kecuali `closed`), insert `notifications`. | `SR-043`, `SR-061`, `SR-401-04` |
| **Webhook Pembayaran (`US-402`)** | Insert `webhook_events` (`ON CONFLICT DO NOTHING`), lock `orders`, update `payment_transactions`, ubah → `paid` (atau buat `escrow_settlements` refund jika `cancelled`), insert `notifications`. | `SR-402-03`, `SR-402-04` |
| **Inisiasi Payout (`US-403`, `US-406`)** | Lock `orders` (`WHERE status='paid'`), pastikan tidak ada `order_disputes`/`escrow_settlements`, insert `escrow_settlements(type='payout', status='pending')`. HTTP ke gateway dilakukan **setelah** commit. | `SR-401-04`, `SR-402-02` |
| **Keputusan Sengketa Admin (`US-405`)** | Lock `order_disputes` (`WHERE decision IS NULL`) & `orders` (`WHERE status='disputed'`), simpan `decision` final, insert `escrow_settlements`. | `SR-405-02`, `SR-401-04` |
| **Setujui Permintaan Gratis (`US-502`)** | Lock `free_requests` (`WHERE status='pending'`) & `listings`, cek `NOW() < expires_at`, kurangi stok, ubah → `approved`, insert `free_request_status_history` + `notifications`. | `SR-046`, `SR-047`, `SR-053`, `SR-056`, `SR-061` |
| **Batalkan Persetujuan Gratis (`US-502`)** | Lock `free_requests` (`WHERE status='approved'`) & `listings`, ubah → `cancelled_by_supplier`, pulihkan stok sekali (tidak mengaktifkan `closed`), insert history + `notifications`. | `SR-046`, `SR-047`, `SR-056`, `SR-061` |
| **Requester Read Expiry Reconciliation (`US-505`, `SR-053`, `SR-056`)** | Per listing: lock `listings` lalu baris `free_requests` berstatus `pending` dengan `expires_at <= server_now`; conditional transition → `expired`; insert system history + notification untuk baris yang berubah. | `SR-053`, `SR-056` |
| **Batalkan Permintaan oleh Peminta (`US-505`)** | Lock `listings` lalu satu `free_requests`; validasi owner/status/expiry; conditional transition `pending` → `cancelled`, simpan `cancelled_at` + requester history atomik. Tidak mengubah stok dan tidak membuat notifikasi status. | `SR-044`, `SR-046`, `SR-056` |
| **Tutup Postingan (`US-204`)** | Lock `listings`, ubah → `closed`, tolak semua `free_requests` berstatus `pending` (alasan sistem), insert history + `notifications`. | `SR-046`, `SR-056`, `SR-061` |
| **Keputusan Verifikasi Admin (`US-104`, `US-105`)** | Lock `supplier_profile_submissions` (`WHERE status='pending'`), update status & metadata, update `supplier_profiles` (`active_submission_id` jika disetujui). | `SR-033`, `SR-039`, `SR-040` |
