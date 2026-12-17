# Workflow: Scheduler and Background Jobs

**Nama project:** Swith  
**Status:** Accepted ([ADR-009](../08-adr/ADR-009-scheduler-and-idempotent-retry.md))  
**Story & SR:** `US-402`, `US-403`, `US-405`, `US-406`, `US-501`, `SR-043`, `SR-053`, `SR-402-04`

---

## 1. Daftar Pekerjaan Terjadwal (`POST /api/internal/cron/tick`, usulan tiap 5 menit)

Endpoint internal dilindungi header rahasia `X-Cron-Secret` (perbandingan _constant-time_) dan PostgreSQL _advisory lock_ / `FOR UPDATE SKIP LOCKED` agar eksekusi paralel tetap aman dan idempoten.

| Job | Kondisi Target | Aksi Atomik & Idempoten | Fallback Runtime |
| --- | --- | --- | --- |
| **1. Order Payment Expiry (`US-402`, `SR-043`)** | `orders.status = 'pending_payment'` AND `payment_expires_at <= NOW()` | Ubah status → `cancelled` (`payment_expired`), kembalikan stok ke `listings`, ubah `out_of_stock` → `active` (kecuali `closed`), buat notifikasi. | Juga dicek saat Peminta mencoba `/pay` atau membuat pesanan baru. |
| **2. Order Auto-Confirm (`US-406`)** | `orders.status = 'paid'` AND `auto_confirm_at <= NOW()` AND belum ada `order_disputes`/`escrow_settlements` | Lock pesanan, insert `escrow_settlements(type='payout', trigger='auto_confirm', status='pending')`, lalu panggil `PaymentGatewayAdapter` dengan `idempotency_key` tetap. | Mutual exclusion dengan laporan masalah dijamin oleh `UNIQUE(order_id)` (`SR-401-04`). |
| **3. Settlement Retry (`US-402`, `US-403`, `US-405`)** | `escrow_settlements.status IN ('pending','processing','failed')` AND `retry_count < MAX_RETRY` | Cek status / kirim ulang payout atau refund dengan `idempotency_key` yang sama (_exponential backoff_); ubah order → `completed`/`refunded` hanya jika terkonfirmasi `succeeded` (`SR-402-05`). | Error berulang di atas batas retry dicatat sebagai alert/log `error` untuk investigasi manual. |
| **4. Free Request Expiry Cleanup (`US-501`, `SR-053`)** | `free_requests.status = 'pending'` AND `expires_at <= NOW()` | Ubah status → `expired`, insert `free_request_status_history(actor_type='system', from_status='pending', to_status='expired', system_reason='request_expired')`, buat notifikasi Peminta. | **Evaluasi utama terjadi di runtime** saat query/keputusan/hitung kuota (`SR-053`). |

- **US505 requester read fallback:** Sebelum daftar permintaan Peminta dikembalikan, runtime membaca permintaan `pending` dengan `expires_at <= server_now` lalu merekonsiliasinya per listing dalam transaksi. Scheduler tetap opsional; runtime read tidak bergantung pada job terjadwal.
| **5. Ephemeral Cleanup** | `sessions.expires_at < NOW()` & `rate_limit_buckets.window_ends_at < NOW()` | Hapus baris kedaluwarsa agar ukuran tabel tetap kecil. | Tidak kritikal bila tertunda; query tetap memfilter timestamp aktif. |
