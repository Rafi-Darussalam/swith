# Data Lifecycle, Immutability, and Retention

**Nama project:** Swith  
**Status:** Draft (Belum Disetujui Tim — masih dapat berubah)  
**Dokumen terkait:** [002-database-schema.md](./002-database-schema.md), [004-security-requirements.md](../../02-requirements/004-security-requirements.md)

---

## 1. Strategi Penghapusan (Immutability vs Soft Delete)

- **Non-Deletable Audit & Transaction Tables:** Entitas `supplier_profile_submissions`, `orders`, `payment_transactions`, `escrow_settlements`, `order_disputes`, `free_requests`, `free_request_status_history`, dan `webhook_events` **tidak pernah di-delete** dari aplikasi untuk menjaga integritas audit (`SR-036`, `SR-056`).
- **Penutupan Postingan (`US-204`, `SR-061`):** Postingan yang tidak lagi ditawarkan diubah statusnya menjadi `closed` (`closed_at` diisi), bukan dihapus, sehingga riwayat pesanan dan permintaan tetap utuh.
- **Akun Pengguna:** Penghapusan akun belum masuk cakupan MVP (`001-product-backlog.md`). Pasca-MVP, anonimisasi PII / `deleted_at` dapat ditambahkan tanpa memutus integritas FK transaksi.

## 2. Retensi dan Pembersihan Data

Mengacu pada deviasi sadar di `004-security-requirements.md` §4:

- **Berkas Verifikasi Pemasok (`verification_files`):** Retensi dan penghapusan otomatis berkas lama setelah revisi disetujui belum ditetapkan untuk MVP lomba dengan data demo. Berkas lama tetap dipertahankan di bucket privat untuk keterlacakan riwayat keputusan (`SR-036`).
- **Salinan PII (`SR-045`):** Salinan nama dan WhatsApp Peminta pada `orders` dan `free_requests` belum memiliki jadwal pembersihan otomatis di MVP; kebijakan retensi/anonimisasi wajib ditetapkan sebelum operasional produksi di luar lomba.
- **Data Ephemeral (Dibersihkan Cron):** Baris `sessions` yang kedaluwarsa (`expires_at < NOW()`) dan `rate_limit_buckets` yang `window_ends_at < NOW()` dibersihkan berkala oleh cron job ([06-business-workflows/006-scheduler-and-background-jobs.md](../06-business-workflows/006-scheduler-and-background-jobs.md)).
