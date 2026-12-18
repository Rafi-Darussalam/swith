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
- Daftar notifikasi dibaca melalui `GET /api/v1/notifications` (TanStack Query, `Cache-Control: no-store, private`, polling 30 detik, dan paginasi). Aksi tandai dibaca, tandai belum dibaca, dan tandai semua dibaca menggunakan Server Actions (`markNotificationReadAction`, `markNotificationUnreadAction`, dan `markAllNotificationsReadAction`) dengan _optimistic update_ terbatas per `ADR-012`; seluruh aksi hanya dapat mengubah notifikasi milik sesi aktif dan dilindungi Origin check (`SR-035`, `SR-402-01`).
