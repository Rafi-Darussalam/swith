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

- Untuk US505, pembatalan oleh Peminta (`pending → cancelled`) sengaja tidak menghasilkan notifikasi status; notifikasi expiry tetap dibuat hanya setelah transisi `pending → expired` berhasil dan berada dalam transaksi yang sama dengan history.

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

## 4. Traceability Implementasi Backend US-504

| Kebutuhan | Titik Implementasi | Bukti Pengujian |
| --- | --- | --- |
| Permintaan masuk diagregasi per Pemasok/barang | `createPendingRequest` → `createFreeRequestIncomingNotification`; PostgreSQL partial unique index + atomic upsert | `free-request-create.integration.test.ts`; `notification-persistence.integration.test.ts` |
| Hanya Pemasok pemilik listing menerima notifikasi masuk | Penerima diambil dari listing yang dimiliki di transaksi create; tidak menerima recipient dari input klien | `free-request-create.integration.test.ts` (unrelated supplier isolation) |
| Permintaan disetujui atau ditolak | `approvePendingRequest` / `rejectPendingRequest`; status notification dibuat setelah transisi berhasil dan dalam transaksi sama | `free-request-approval.integration.test.ts`; `free-request-rejection.integration.test.ts` |
| Permintaan kedaluwarsa | `expirePendingRequests` dan `expirePendingRequest` membuat history + notification untuk baris yang benar-benar berubah status | create, approval, rejection integration tests; expiry/listing-close race di `listing-manage.integration.test.ts` |
| Persetujuan dibatalkan Pemasok | `cancelApprovedRequest` membuat notification setelah transisi berhasil, dalam transaksi pemulihan stok | `free-request-approval-cancellation.integration.test.ts` |
| Penolakan otomatis ketika postingan ditutup | `closeListingAtomically` membuat history + notification untuk permintaan yang berhasil berubah dari pending ke rejected | `listing-manage.integration.test.ts` |
| Baca inbox terautentikasi, terpaginasikan | `GET /api/v1/notifications` → `listNotificationsForRecipient`; recipient diturunkan dari sesi server | `handler.unit.test.ts`; `notification-persistence.integration.test.ts` |
| Tandai satu/semua notifikasi dibaca | `markNotificationReadAction` / `markAllNotificationsReadAction` → adapter dengan filter recipient dari actor | `safe-action.unit.test.ts`; ownership, repeat-read, dan mark-all assertions di `notification-persistence.integration.test.ts` |

### Batas Runtime dan Deployment

- Expiry notification terjadi ketika jalur backend runtime mentransisikan permintaan kedaluwarsa, termasuk pada pengajuan baru atau ketika Pemasok mencoba memutuskan permintaan. Dokumen scheduler/cron mendeskripsikan opsi background job, tetapi implementasi scheduler baru tidak termasuk scope US-504 ini.
- UI inbox, polling/refetch frontend, dan integrasi TanStack Query bukan bagian dari implementasi backend ini. Endpoint dan Server Actions sudah tersedia untuk integrasi frontend.
- Halaman khusus Peminta untuk daftar permintaan belum terdaftar pada branch ini. Karena itu notifikasi status Peminta menggunakan fallback internal `/`; deep link yang lebih spesifik perlu diselaraskan ketika route frontend tersedia.
- Migration `20261216110000_us504_notification_inbox_index` menambahkan partial unique index notifikasi incoming unread dan index urutan inbox. Tidak ada tabel notifikasi baru yang dibuat ulang dalam pekerjaan ini.
