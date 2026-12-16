# Workflow: In-App Notifications (Epic E4 & E5)

**Nama project:** Swith  
**Status:** Accepted  
**Story & SR:** `US-408`, `US-504`, `SR-029`, `SR-051`, `SR-402-01`, `SR-402-04`, `SR-404-01`

---

## 1. Pemicu Notifikasi

| Event | Penerima | Perilaku Khusus |
| --- | --- | --- |
| Pesanan baru (`pending_payment`) | Pemasok | Idempoten via `dedup_key = "order:<id>:pending_payment:supplier"` (`SR-402-04`). |
| Perubahan status pesanan (`paid`, `cancelled`, `disputed`, `completed`, `refunded`) | Pemasok & Peminta | Idempoten per `(order_id, to_status, recipient)`; pemicu ulang tidak membuat duplikat (`US-408`). |
| Pengembalian dana berhasil (`refund` → `succeeded`) | Peminta | Termasuk untuk kasus _late payment refund_ (`US-402`, `US-408`). |
| Permintaan barang gratis baru masuk (`US-504`) | Pemasok | **Diagregasi per barang:** jika sudah ada notifikasi `free_request_incoming` belum dibaca untuk `listing_id` yang sama, naikkan `aggregated_count` dan perbarui `updated_at` agar Pemasok tidak dibanjiri notifikasi. |
| Status permintaan gratis berubah (`approved`, `rejected`, `expired`, `cancelled_by_supplier`) | Peminta | Satu notifikasi per transisi (termasuk penolakan otomatis saat postingan ditutup). |

## 2. Batasan Konten & Akses

- Seluruh isi notifikasi ditampilkan sebagai teks biasa (`SR-029`), **tidak pernah memuat nomor WhatsApp** (`SR-051`), dan **tidak memuat token/detail instrumen pembayaran** (`SR-404-01`).
- Daftar notifikasi dibaca melalui `GET /api/v1/notifications` (`Cache-Control: no-store, private`), sedangkan aksi tandai dibaca menggunakan Server Actions (`markNotificationReadAction` / `markAllNotificationsReadAction`) yang hanya dapat diakses pemiliknya dan dilindungi Origin check (`SR-035`, `SR-402-01`). Penggunaan TanStack Query dan optimistic update merupakan integrasi frontend di luar scope backend US504.
- Response GET memuat `aggregatedCount`: jumlah permintaan yang digabung untuk `free_request_incoming`, dan bernilai `1` untuk notifikasi status. Field ini tidak menggantikan `unreadCount` pada metadata pagination.
- `targetPath` selalu dipilih dari allowlist rute internal. `free_request_incoming` menggunakan `/supplier/listings`; notifikasi status Peminta memakai fallback `/` selama halaman permintaannya belum terdaftar. Tidak ada URL redirect dari input pengguna.

## 3. Batas Implementasi US504

- Pembuatan notifikasi permintaan masuk memakai PostgreSQL upsert terhadap partial unique index `uq_notif_unread_free_req_per_listing`; agregasi hanya mengenai notifikasi yang belum dibaca dan tidak mengubah `created_at`.
- Notifikasi status menggunakan kunci deterministik `free_request:<id>:<status>` dan dibuat di dalam transaksi yang sama dengan status history serta mutasi stok terkait.
- Route GET membatasi penerima ke sesi server, menggunakan pagination `page`/ `limit`, mengurutkan `updated_at DESC, id DESC`, dan menghitung semua notifikasi belum dibaca milik penerima di luar halaman aktif.
- Kontak WhatsApp, snapshot kontak, dan alasan penolakan bebas tidak disalin ke konten maupun respons notifikasi. Peminta tetap dapat melihat alasan penolakan pada data permintaannya melalui alur terpisah.
- US408 (event notifikasi transaksi berbayar) tidak diimplementasikan dalam pekerjaan US504.
