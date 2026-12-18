# Operations Catalog (Server Actions & Selective Route Handlers)

**Nama project:** Swith  
**Status:** Confirmed (`ADR-011` & `ADR-012` berstatus `Accepted`)  
**Dokumen terkait:** [001-api-overview.md](./001-api-overview.md), [003-request-response-contracts.md](./003-request-response-contracts.md), [04-authentication-authorization/004-access-control-matrix.md](../04-authentication-authorization/004-access-control-matrix.md)

---

## 1. Katalog Server Actions (Mutasi Internal Aplikasi)

Seluruh mutasi internal dari UI menggunakan Server Actions dengan guard wrapper terpusat (`ADR-011`) dan mengembalikan `ActionResult<T>`. Tidak ada endpoint REST `POST`/`PUT`/`PATCH`/`DELETE` duplikat untuk operasi di bawah ini.

### 1.1 Profil Usaha & Verifikasi Admin (Epic E1)

| Server Action | Akses | Story / SR | Ringkasan & Invalidasi Cache |
| --- | --- | --- | --- |
| `submitSupplierProfileAction` | Pemasok | `US-103`, `US-105`, `SR-030`, `SR-037`–`SR-042` | Kirim pengajuan pertama atau revisi profil (revisi wajib `currentPassword`, rate limit `SR-041`). Revalidate `/profile`, `/admin/verifications`; invalidate `['me']`. |
| `updateRequesterProfileAction` | Peminta | `US-103`, `US-105`, `SR-030`, `SR-038`, `SR-041`, `SR-042` | Simpan atau ubah profil Peminta (edit wajib `currentPassword`). Revalidate `/profile`; invalidate `['me']`. |
| `decideSupplierVerificationAction` | Admin | `US-104`, `US-105`, `SR-033`, `SR-036`, `SR-039` | Setujui atau tolak (alasan 10–500 char) pengajuan `pending` secara atomik. Revalidate `/admin/verifications`. |

### 1.2 Pengelolaan Barang (Epic E2)

| Server Action | Akses | Story / SR | Ringkasan & Invalidasi Cache |
| --- | --- | --- | --- |
| `createListingAction` | Pemasok terverifikasi | `US-201`, `SR-058`, `SR-060` | Buat postingan barang baru (minimal 1 foto JPG/PNG yang sudah diunggah). Revalidate `/listings`, `/supplier/listings`; invalidate `['listings']`. |
| `updateListingAction` | Pemilik | `US-203`, `SR-047`, `SR-057`, `SR-058`, `SR-060`, `SR-061` | Edit barang; wajib `version` saat ubah stok (_optimistic locking_); kunci `listingType`/`unit` saat ada transaksi aktif. Revalidate `/listings`, `/listings/[id]`, `/supplier/listings`; invalidate `['listings']`. |
| `closeListingAction` | Pemilik | `US-204`, `SR-046`, `SR-060`, `SR-061` | Tutup postingan + tolak atomik semua permintaan gratis `pending`. Revalidate `/listings`, `/listings/[id]`, `/supplier/listings`; invalidate `['listings']`, `['notifications']`. |

### 1.3 Transaksi Berbayar / Escrow & Sengketa (Epic E4)

| Server Action | Akses | Story / SR | Ringkasan & Invalidasi Cache |
| --- | --- | --- | --- |
| `createOrderAction` | Peminta (profil lengkap) | `US-401`, `SR-043`, `SR-401-01`–`04` | Buat pesanan + kurangi stok atomik + validasi `expectedUnitPrice` (`PRICE_CHANGED`). Revalidate `/orders`, `/listings/[id]`; invalidate `['listings']`, `['orders']`. |
| `initiateOrderPaymentAction` | Peminta pemilik | `US-402`, `SR-402-01`, `SR-402-02` | Buat sesi checkout melalui `PaymentGatewayAdapter` dan kembalikan `checkoutUrl`. Revalidate `/orders/[id]`; invalidate `['orders', 'detail', id]`. |
| `cancelOrderAction` | Peminta pemilik | `US-402`, `SR-402-01`, `SR-401-04` | Batalkan manual pesanan `pending_payment` + pulihkan stok atomik. Revalidate `/orders`, `/orders/[id]`, `/listings/[id]`; invalidate `['orders']`, `['listings']`. |
| `confirmOrderReceiptAction` | Peminta pemilik | `US-403`, `SR-402-01`–`05` | Konfirmasi barang diterima (`paid`) + inisiasi payout idempoten. Revalidate `/orders/[id]`, `/supplier/orders`; invalidate `['orders']`, `['notifications']`. |
| `createOrderDisputeAction` | Peminta pemilik | `US-405`, `SR-405-01`, `SR-401-04` | Ajukan laporan masalah (`paid`, belum ada payout) + hentikan auto-confirm. Revalidate `/orders/[id]`, `/admin/disputes`; invalidate `['orders']`, `['notifications']`. |
| `decideOrderDisputeAction` | Admin | `US-405`, `SR-405-01`, `SR-405-02` | Keputusan final satu kali (`release_to_supplier` \| `refund_to_requester`), mencatat keputusan + settlement atomik lalu mengeksekusi settlement di luar transaksi DB. Rate limit `30/10m` per Admin. Revalidate `/admin`, `/admin/disputes`, `/admin/disputes/[id]`. |
| `retryDisputeSettlementAction` | Admin | `US-405`, `SR-402-04`, `SR-405-02` | Jalankan ulang settlement `failed`/`pending` atau rekonsiliasi status settlement `processing` memakai `idempotency_key` asli tanpa membuat record settlement baru atau mengubah keputusan Admin. Rate limit `20/10m` per Admin. Revalidate `/admin`, `/admin/disputes`, `/admin/disputes/[id]`. |

### 1.4 Barang Gratis & Notifikasi (Epic E5 & In-App)

| Server Action | Akses | Story / SR | Ringkasan & Invalidasi Cache |
| --- | --- | --- | --- |
| `createFreeRequestAction` | Peminta (profil lengkap) | `US-501`, `SR-044`, `SR-049`, `SR-053` | Ajukan permintaan gratis + cek kuota, jeda 10m, & expiry runtime. Revalidate `/free-requests`, `/listings/[id]`; invalidate `['listings', listingId, 'my-request-status']`. |
| `cancelFreeRequestAction` | Peminta pemilik | `US-505`, `SR-046`, `SR-044` | Batalkan permintaan `pending` + aktifkan jeda 10m. Revalidate `/free-requests`; invalidate `['listings', listingId, 'my-request-status']`. |
| `approveFreeRequestAction` | Pemasok pemilik barang | `US-502`, `SR-046`, `SR-047`, `SR-053` | Setujui permintaan `pending` + kurangi stok atomik. Revalidate `/supplier/listings/[id]/requests`, `/listings/[id]`; invalidate `['listings']`, `['notifications']`. |
| `rejectFreeRequestAction` | Pemasok pemilik barang | `US-502`, `SR-046` | Tolak permintaan `pending` (`reason` opsional 2–300 char). Revalidate `/supplier/listings/[id]/requests`; invalidate `['notifications']`. |
| `cancelFreeRequestApprovalAction` | Pemasok pemilik barang | `US-502`, `SR-046`, `SR-047`, `SR-051` | Batalkan persetujuan + pulihkan stok sekali + tutup akses kontak WA. Revalidate `/supplier/listings/[id]/requests`; invalidate `['free-requests', id, 'contact']`, `['notifications']`. |
| `markNotificationReadAction` | Pemilik notifikasi | `US-408`, `US-504`, `SR-035`, `SR-402-01` | Tandai satu notifikasi dibaca (diizinkan _optimistic update_ terbatas di TanStack Query). Invalidate `['notifications']`. |
| `markAllNotificationsReadAction` | Authenticated | `US-408`, `US-504`, `SR-035` | Tandai seluruh notifikasi pengguna dibaca. Invalidate `['notifications']`. |

---

## 2. Katalog Route Handlers Selektif (HTTP Endpoints)

Route Handlers hanya dipertahankan untuk kebutuhan autentikasi, integrasi eksternal/internal, unggah/unduh berkas biner, dan _client-side dynamic reads_ TanStack Query (`ADR-011`, `ADR-012`).

### 2.1 Autentikasi, Webhook, Cron, & Berkas (Wajib HTTP Route Handler)

| Method & Path | Akses | Story / SR | Ringkasan |
| --- | --- | --- | --- |
| `POST /api/auth/sign-up/email` | Publik | `US-101`, `SR-015`–`SR-017` | Registrasi email + kata sandi (8–128 char) + `role` (`pemasok`\|`peminta`) via Better Auth. |
| `POST /api/auth/sign-in/email` | Publik | `US-102`, `SR-001`, `SR-003`, `SR-005` | Login via Better Auth; sesi baru mengganti lama; respons gagal identik. |
| `POST /api/auth/sign-out` | Authenticated | `US-102`, `SR-002` | Invalidasi sesi di DB & hapus cookie (klien wajib menjalankan `queryClient.clear()`). |
| `POST /api/v1/files/verification` | Pemasok | `US-103`, `US-105`, `SR-025`, `SR-031` | Unggah 1 berkas multipart JPG/PNG/PDF (maks 4 MB, `ADR-005`), cek _magic bytes_, header `429 Retry-After`. |
| `GET /api/v1/files/verification/{fileId}` | Pemilik, Admin | `US-103`, `US-104`, `SR-025`, `SR-026` | Stream unduhan biner dari private bucket (`Content-Disposition: attachment`). |
| `POST /api/v1/files/listing-photos` | Pemasok terverifikasi | `US-201`, `US-203`, `SR-059`, `SR-060` | Unggah foto barang multipart **JPG/PNG saja** (cek _magic bytes_, maks 5 foto). |
| `POST /api/v1/webhooks/payment` | Payment Provider (`x-callback-token`) | `US-402`, `SR-402-03`–`05` | Callback Payment Sessions / Payment Request Xendit (_fail-closed_ + verifikasi API + idempoten via `webhook_events`). |
| `POST /api/v1/webhooks/refund` | Payment Provider (`x-callback-token`) | `US-402`, `US-405`, `SR-402-03`–`05` | Callback asinkron Refund V3 (`refund.succeeded`, `refund.failed`). |
| `POST /api/v1/webhooks/payout` | Payment Provider (`x-callback-token`) | `US-403`, `US-406`, `SR-402-03`–`05` | Callback asinkron Payout V3 (`v3_payout.succeeded`, `failed`, `rejected`, `reversed`, `pending_compliance`). |
| `POST /api/internal/cron/tick` | Internal Cron (`X-Cron-Secret`) | `US-402`, `US-406`, `US-501`, `ADR-009` | Jalankan job expiry, auto-confirm, retry settlement, & cleanup berkala. |

### 2.2 Selective `GET` Route Handlers (Khusus TanStack Query Client Reads)

| Method & Path | Akses | Story / SR | Alasan Memakai Route Handler `GET` + TanStack Query |
| --- | --- | --- | --- |
| `GET /api/v1/me` | Authenticated | `US-102`, `SR-034`, `SR-054` | Ringkasan identitas sesi klien (`role`, `verificationStatus`, `isProfileComplete`) tanpa membaca sesi pada SSR halaman publik. |
| `GET /api/v1/regions` | Publik | `US-103`, `US-201`, `US-304`, `SR-028` | Daftar kota/kabupaten & kecamatan (`ADR-010`) untuk dropdown dinamis form & filter (cacheable). |
| `GET /api/v1/listings` | Publik | `US-301`, `US-304`, `SR-027`, `SR-062`, `SR-063` | Pencarian & filter kombinasi katalog interaktif di klien (`type`, `category`, `regencyId`, `districtId`, `q`, `sort`, `page`, `limit`). |
| `GET /api/v1/listings/{id}/my-request-status` | Peminta | `US-302`, `SR-054` | Status permintaan gratis Peminta aktif pada halaman detail barang publik (dipisah total dari SSR publik). |
| `GET /api/v1/orders/{id}` | Peminta, Pemasok terkait, Admin | `US-402`, `US-404`, `US-407`, `SR-404-02` | Polling status pesanan pasca-redirect checkout (`pending_payment → paid`) hingga webhook selesai; WhatsApp hanya saat `paid`..final. |
| `GET /api/v1/free-requests/{id}/contact` | Pemasok / Peminta terkait | `US-503`, `SR-050`, `SR-051` | Ambil tautan WhatsApp (`wa.me`) secara _on-demand_ hanya saat `status === 'approved'` (`staleTime: 0`, `gcTime: 0`). |
| `GET /api/v1/notifications` | Authenticated | `US-408`, `US-504`, `SR-402-01` | Polling & refetch berkala notifikasi in-app di navbar/panel (bebas WhatsApp & data pembayaran sensitif). |

---

## 3. Pembacaan Langsung oleh Server Components (Tanpa HTTP Endpoint)

Operasi baca awal berikut dilakukan langsung di Next.js Server Components dengan memanggil **Domain Services** (sehingga endpoint REST terpisah untuknya **dihapus**):

- Detail barang publik (`/listings/[id]` — `US-302`, `SR-027`, `SR-062`), bebas sesi per `SR-054`.
- Profil akun milik sesi aktif (`/profile` — `US-103`, `US-105`).
- Antrean & detail verifikasi Pemasok untuk Admin (`/admin/verifications`, `/admin/verifications/[id]` — `US-104`, `US-105`).
- Daftar postingan milik Pemasok (`/supplier/listings` — `US-202`).
- Riwayat pesanan Peminta (`/orders` — `US-407`, `limit <= 30`) dan pesanan masuk Pemasok (`/supplier/orders` — `US-404`).
- Daftar sengketa E4 untuk Admin (`/admin/disputes` — `US-405`).
- Daftar permintaan barang gratis milik Peminta (`/free-requests` — `US-505`) dan permintaan masuk per barang Pemasok (`/supplier/listings/[id]/requests` — `US-502`).
