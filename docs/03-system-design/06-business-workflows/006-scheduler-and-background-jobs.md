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
| **3. Settlement Retry (`US-402`, `US-403`, `US-405`)** | `escrow_settlements.status IN ('pending','processing','failed')` AND `retry_count < MAX_RETRY` | Kirim ulang payout/refund (bila belum ada `provider_reference_id`) dengan `idempotency_key` yang sama (_exponential backoff_); ubah order → `completed`/`refunded` hanya jika terkonfirmasi `succeeded` (`SR-402-05`). | Error berulang di atas batas retry dicatat sebagai alert/log `error` untuk investigasi manual. |
| **4. Payment & Settlement Reconciliation (`ADR-004`)** | `payment_transactions.status = 'initiated'` (>5m) atau `escrow_settlements.status IN ('processing','pending_compliance')` dengan `provider_reference_id` (>5m) | Sinkronisasi status ke API Xendit (`getPaymentStatus`, `getRefundStatus`, `getPayoutStatus`) setelah validasi identitas, mata uang, dan nominal. | Menangani respons DB gagal simpan atau webhook terlewat tanpa mutasi prematur. |
| **5. Free Request Expiry Cleanup (`US-501`, `SR-053`)** | `free_requests.status = 'pending'` AND `expires_at <= NOW()` | Ubah status → `expired`, insert `free_request_status_history(actor='system', reason='expired_14d')`, buat notifikasi Peminta. | **Evaluasi utama terjadi di runtime** saat query/keputusan/hitung kuota (`SR-053`). |
| **6. Ephemeral Cleanup** | `sessions.expires_at < NOW()` & `rate_limit_buckets.window_ends_at < NOW()` | Hapus baris kedaluwarsa agar ukuran tabel tetap kecil. | Tidak kritikal bila tertunda; query tetap memfilter timestamp aktif. |
