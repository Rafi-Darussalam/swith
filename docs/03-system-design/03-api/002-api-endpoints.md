# API Endpoints Catalog

**Nama project:** Swith  
**Status:** Draft (Belum Disetujui Tim — masih dapat berubah)  
**Dokumen terkait:** [001-api-overview.md](./001-api-overview.md), [003-request-response-contracts.md](./003-request-response-contracts.md), [04-authentication-authorization/004-access-control-matrix.md](../04-authentication-authorization/004-access-control-matrix.md)

---

## 1. Autentikasi, Sesi, & Master Wilayah

| Method & Path | Akses | Story / SR | Ringkasan |
|---|---|---|---|
| `POST /api/auth/sign-up/email` | Publik | `US-101`, `SR-015`–`SR-017` | Registrasi email + kata sandi (8–128 char) + `role` (`pemasok`\|`peminta`). |
| `POST /api/auth/sign-in/email` | Publik | `US-102`, `SR-001`, `SR-003`, `SR-005` | Login; sesi baru mengganti lama; respons gagal identik. |
| `POST /api/auth/sign-out` | Authenticated | `US-102`, `SR-002` | Invalidasi sesi di DB & hapus cookie. |
| `GET /api/v1/me` | Authenticated | `US-102`, `SR-034` | Identitas akun, `role`, `verificationStatus` / `isProfileComplete` dari DB. |
| `GET /api/v1/regions` | Publik | `US-103`, `US-201`, `US-304`, `SR-028` | Daftar kota/kabupaten & kecamatan wilayah cakupan (`ADR-010`). |

## 2. Profil Usaha, Berkas, & Verifikasi Admin (Epic E1)

| Method & Path | Akses | Story / SR | Ringkasan |
|---|---|---|---|
| `GET /api/v1/profile` | Pemasok, Peminta | `US-103`, `US-105`, `SR-026` | Profil milik sesi aktif (Admin ditolak `403`, `SR-030`). |
| `POST /api/v1/files/verification` | Pemasok | `US-103`, `US-105`, `SR-025`, `SR-031` | Unggah 1 berkas JPG/PNG/PDF (usulan maks 4 MB, `ADR-005`), cek magic bytes. |
| `GET /api/v1/files/verification/{fileId}` | Pemilik, Admin | `US-103`, `US-104`, `SR-025`, `SR-026` | Stream unduhan dari private bucket (`Content-Disposition: attachment`). |
| `POST /api/v1/profile/supplier/submissions` | Pemasok | `US-103`, `US-105`, `SR-030`, `SR-037`–`SR-042` | Kirim pengajuan pertama atau revisi (revisi wajib `currentPassword`, rate limit `SR-041`). |
| `PUT /api/v1/profile/requester` | Peminta | `US-103`, `US-105`, `SR-030`, `SR-038`, `SR-041`, `SR-042` | Simpan atau ubah profil Peminta (edit wajib `currentPassword`). |
| `GET /api/v1/admin/verifications` | Admin | `US-104`, `SR-032` | Antrean pengiriman Pemasok `pending` (terlama dulu). |
| `GET /api/v1/admin/verifications/{submissionId}` | Admin | `US-104`, `US-105`, `SR-029`, `SR-036` | Detail pengiriman, daftar berkas, riwayat keputusan, & diff revisi. |
| `POST /api/v1/admin/verifications/{submissionId}/decision` | Admin | `US-104`, `US-105`, `SR-033`, `SR-036`, `SR-039` | Setujui atau tolak (alasan 10–500 char) pengiriman `pending`. |

## 3. Pengelolaan Barang & Katalog Publik (Epic E2 & E3)

| Method & Path | Akses | Story / SR | Ringkasan |
|---|---|---|---|
| `GET /api/v1/listings` | Publik | `US-301`, `US-303`, `US-304`, `SR-027`, `SR-054`, `SR-062`, `SR-063` | Katalog barang `active` saja, pencarian & filter tervalidasi, field daftar putih. |
| `GET /api/v1/listings/{id}` | Publik | `US-302`, `US-303`, `SR-027`, `SR-040`, `SR-054`, `SR-062` | Detail barang `active` + profil aktif Pemasok (tanpa WhatsApp & tanpa data per pengguna). |
| `GET /api/v1/listings/{id}/my-request-status` | Peminta | `US-302`, `SR-054` | Status permintaan gratis Peminta sesi aktif pada barang tersebut (terpisah dari respons publik). |
| `POST /api/v1/files/listing-photos` | Pemasok terverifikasi | `US-201`, `US-203`, `SR-059`, `SR-060` | Unggah foto barang **JPG/PNG saja** (cek magic bytes, usulan maks 4 MB/foto, maks 5 foto). |
| `POST /api/v1/listings` | Pemasok terverifikasi | `US-201`, `SR-058`, `SR-060` | Buat postingan barang baru (minimal 1 foto JPG/PNG). |
| `GET /api/v1/supplier/listings` | Pemasok terverifikasi | `US-202`, `SR-052`, `SR-060` | Daftar postingan milik Pemasok (`active`, `out_of_stock`, `closed`). |
| `PATCH /api/v1/listings/{id}` | Pemilik | `US-203`, `SR-047`, `SR-057`, `SR-058`, `SR-060`, `SR-061` | Edit barang; wajib `version` saat ubah stok; kunci `listingType`/`unit` saat ada permintaan/pesanan aktif. |
| `POST /api/v1/listings/{id}/close` | Pemilik | `US-204`, `SR-046`, `SR-060`, `SR-061` | Tutup postingan + tolak atomik semua permintaan gratis `pending`. |

## 4. Transaksi Berbayar / Escrow & Sengketa (Epic E4)

| Method & Path | Akses | Story / SR | Ringkasan |
|---|---|---|---|
| `POST /api/v1/orders` | Peminta (profil lengkap) | `US-401`, `SR-043`, `SR-401-01`–`04` | Buat pesanan + kurangi stok atomik + cek `expectedUnitPrice`. |
| `POST /api/v1/orders/{id}/pay` | Peminta pemilik | `US-402`, `SR-402-01`, `SR-402-02` | Buat sesi checkout sandbox (`checkoutUrl`). |
| `POST /api/v1/orders/{id}/cancel` | Peminta pemilik | `US-402`, `SR-402-01`, `SR-401-04` | Batalkan manual pesanan `pending_payment` + kembalikan stok. |
| `POST /api/v1/orders/{id}/confirm-receipt` | Peminta pemilik | `US-403`, `SR-402-01`–`05` | Konfirmasi barang diterima (`paid`) + inisiasi payout idempoten. |
| `POST /api/v1/orders/{id}/dispute` | Peminta pemilik | `US-405`, `SR-405-01`, `SR-401-04` | Ajukan laporan masalah (`paid`, belum ada payout) + hentikan auto-confirm. |
| `GET /api/v1/orders` | Peminta | `US-407`, `SR-407-01`, `SR-404-01` | Riwayat pesanan milik Peminta (`limit <= 30`, terbaru dulu). |
| `GET /api/v1/supplier/orders` | Pemasok terverifikasi | `US-404`, `SR-402-01`, `SR-404-01` | Daftar pesanan masuk untuk barang milik Pemasok. |
| `GET /api/v1/orders/{id}` | Peminta, Pemasok terkait, Admin | `US-404`, `US-405`, `US-407`, `SR-404-02` | Detail pesanan; WhatsApp hanya dikembalikan pada status `paid`..final. |
| `GET /api/v1/admin/disputes` | Admin | `US-405`, `SR-405-01` | Daftar seluruh laporan masalah E4. |
| `POST /api/v1/admin/disputes/{disputeId}/decision` | Admin | `US-405`, `SR-405-01`, `SR-405-02` | Keputusan final satu kali (`release_to_supplier`\|`refund_to_requester`). |

## 5. Barang Gratis, Notifikasi, Webhook, & Cron (Epic E5 & Internal)

| Method & Path | Akses | Story / SR | Ringkasan |
|---|---|---|---|
| `POST /api/v1/free-requests` | Peminta (profil lengkap) | `US-501`, `SR-044`, `SR-049`, `SR-053` | Ajukan permintaan gratis + cek kuota, jeda 10m, & expiry runtime. |
| `GET /api/v1/free-requests/mine` | Peminta | `US-505`, `SR-048`, `SR-052`, `SR-053` | Daftar permintaan milik Peminta (tanpa WhatsApp). |
| `POST /api/v1/free-requests/{id}/cancel` | Peminta pemilik | `US-505`, `SR-046`, `SR-044` | Batalkan permintaan `pending` + aktifkan jeda 10m. |
| `GET /api/v1/supplier/listings/{listingId}/free-requests` | Pemasok pemilik barang | `US-502`, `SR-048`, `SR-051`, `SR-052` | Daftar permintaan masuk (terlama dulu, tanpa WhatsApp; Admin ditolak). |
| `POST /api/v1/free-requests/{id}/approve` | Pemasok pemilik barang | `US-502`, `SR-046`, `SR-047`, `SR-053` | Setujui permintaan `pending` + kurangi stok atomik. |
| `POST /api/v1/free-requests/{id}/reject` | Pemasok pemilik barang | `US-502`, `SR-046` | Tolak permintaan `pending` (`reason` opsional 2–300 char). |
| `POST /api/v1/free-requests/{id}/cancel-approval` | Pemasok pemilik barang | `US-502`, `SR-046`, `SR-047`, `SR-051` | Batalkan persetujuan + pulihkan stok sekali + tutup kontak. |
| `GET /api/v1/free-requests/{id}/contact` | Pemasok / Peminta terkait | `US-503`, `SR-050`, `SR-051` | Ambil tautan WhatsApp (`wa.me`) hanya saat `status === 'approved'`. |
| `GET /api/v1/notifications` | Authenticated | `US-408`, `US-504`, `SR-402-01` | Daftar notifikasi in-app (bebas WhatsApp & data pembayaran sensitif). |
| `PATCH /api/v1/notifications/{id}/read` | Pemilik notifikasi | `US-408`, `SR-035`, `SR-402-01` | Tandai satu notifikasi dibaca. |
| `POST /api/v1/notifications/read-all` | Authenticated | `US-408`, `SR-035` | Tandai seluruh notifikasi dibaca. |
| `POST /api/v1/webhooks/payment` | Payment Provider (Signature) | `US-402`, `SR-402-03`–`05` | Callback pembayaran/settlement (*fail-closed* + idempoten). |
| `POST /api/internal/cron/tick` | Internal Cron (`X-Cron-Secret`) | `US-402`, `US-406`, `US-501`, `ADR-009` | Jalankan job expiry, auto-confirm, retry settlement, & cleanup berkala. |
