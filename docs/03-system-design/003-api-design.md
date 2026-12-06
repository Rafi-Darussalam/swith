# API Design

**Nama project:** Swith  
**Status:** Draft (Belum Disetujui Tim — masih dapat berubah)  
**Dokumen terkait:**
- [001-system-architecture.md](./001-system-architecture.md)
- [002-database-design.md](./002-database-design.md)
- [004-authentication-authorization.md](./004-authentication-authorization.md)
- [005-security-design.md](./005-security-design.md)
- [006-technical-decisions.md](./006-technical-decisions.md)
- [003-acceptance-criteria.md](../02-requirements/003-acceptance-criteria.md)
- [004-security-requirements.md](../02-requirements/004-security-requirements.md)

---

## Daftar Isi

1. [Arsitektur dan Gaya Komunikasi API](#1-arsitektur-dan-gaya-komunikasi-api)
2. [Konvensi Endpoint, Header, dan Versioning](#2-konvensi-endpoint-header-dan-versioning)
3. [Format Respons Standar dan Penanganan Error](#3-format-respons-standar-dan-penanganan-error)
4. [Pagination, Filtering, Sorting, dan Idempotency](#4-pagination-filtering-sorting-dan-idempotency)
5. [Definisi Endpoint per Domain Bisnis](#5-definisi-endpoint-per-domain-bisnis)
   - [5.1 Autentikasi & Sesi (Better Auth)](#51-autentikasi--sesi-better-auth)
   - [5.2 Master Wilayah](#52-master-wilayah)
   - [5.3 Profil Usaha & Berkas Verifikasi (E1)](#53-profil-usaha--berkas-verifikasi-e1)
   - [5.4 Verifikasi Admin (E1)](#54-verifikasi-admin-e1)
   - [5.5 Pengelolaan Barang & Katalog Publik (E2 & E3)](#55-pengelolaan-barang--katalog-publik-e2--e3)
   - [5.6 Transaksi Berbayar / Escrow & Sengketa (E4)](#56-transaksi-berbayar--escrow--sengketa-e4)
   - [5.7 Permintaan Barang Gratis & Kontak (E5)](#57-permintaan-barang-gratis--kontak-e5)
   - [5.8 Notifikasi In-App (E4 & E5)](#58-notifikasi-in-app-e4--e5)
   - [5.9 Webhook Penyedia Pembayaran (Internal/External Callback)](#59-webhook-penyedia-pembayaran-internalexternal-callback)
6. [Contoh Payload JSON Realistis](#6-contoh-payload-json-realistis)

---

## 1. Arsitektur dan Gaya Komunikasi API

- **Gaya API:** RESTful HTTP/JSON di atas **HTTPS** (`SR-010`), *same-origin* dengan aplikasi web frontend.
- **Autentikasi:** Session Cookie terkelola oleh Better Auth (`HttpOnly`, `Secure`, `SameSite=Lax`, prefix `__Secure-`, tanpa token di `localStorage`) (`SR-004`, `SR-007`).
- **Proteksi CSRF / Origin (`SR-035`):** Semua endpoint yang mengubah state menggunakan metode non-GET (`POST`, `PUT`, `PATCH`, `DELETE`) dan memvalidasi header `Origin` terhadap daftar `trustedOrigins` produksi.
- **Pemisahan Publik vs Privat (`SR-027`, `SR-052`, `SR-054`):**
  - Endpoint publik (`/api/v1/listings`, `/api/v1/listings/{id}`, `/api/v1/regions`) tidak membaca sesi pengguna dan hanya mengembalikan field dari daftar putih.
  - Endpoint terautentikasi wajib mengirim header `Cache-Control: no-store, private` agar tidak tersimpan di cache bersama.
- **Batasan Cakupan:** Tidak ada endpoint untuk chat, pengiriman/logistik, tawar-menawar harga, atau pendaftaran Admin (di luar cakupan `003-project-scope.md`).

---

## 2. Konvensi Endpoint, Header, dan Versioning

- **Versioning:** Prefix URL `/api/v1/...` untuk seluruh rute aplikasi. Rute bawaan Better Auth berada di `/api/auth/...`. Perubahan *breaking* pasca-MVP akan menggunakan `/api/v2/...`.
- **Penamaan Resource:** Plural *kebab-case* (`/free-requests`, `/order-disputes`), ID resource menggunakan UUID non-sequential (`SR-048`).
- **Aksi Transisi State Machine:** Menggunakan sub-resource kata kerja eksplisit berbasis `POST` (misalnya `POST /api/v1/orders/{id}/confirm-receipt`, `POST /api/v1/free-requests/{id}/approve`) agar setiap transisi divalidasi secara ketat di server (`SR-046`, `SR-402-02`) dan tidak menerima field `status` mentah dari klien (`SR-038`, `SR-049`).
- **Content-Type:** `application/json; charset=utf-8` untuk payload data; `multipart/form-data` khusus untuk unggahan berkas verifikasi dan foto barang.

---

## 3. Format Respons Standar dan Penanganan Error

Seluruh respons API menggunakan amplop JSON yang konsisten. Pesan error ke klien tidak pernah memuat *stack trace*, query SQL, atau rahasia sistem (`SR-024`).

### Respons Sukses (Single / Collection)
```json
{
  "data": {},
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 45,
    "totalPages": 3
  }
}
```

### Respons Error
```json
{
  "error": {
    "code": "STOCK_INSUFFICIENT",
    "message": "Stok tersisa tidak mencukupi untuk jumlah yang diminta.",
    "details": {
      "availableStock": 3
    }
  }
}
```

### Pemetaan HTTP Status Code

| Status | Penggunaan di Swith |
|---|---|
| `200 OK` | Baca data, update, atau transisi state berhasil |
| `201 Created` | Resource baru dibuat (registrasi, submission profil, postingan, pesanan, permintaan gratis) |
| `202 Accepted` | Pelepasan/pengembalian dana telah diinisiasi ke penyedia pembayaran namun masih `processing` (`US-403`) |
| `400 Bad Request` | Validasi input gagal (format email/WhatsApp, jumlah `<= 0` atau desimal, alasan terlalu pendek/panjang, tipe file tidak cocok magic bytes) |
| `401 Unauthorized` | Belum login, sesi kedaluwarsa, atau kredensial login gagal (pesan generik identik, `SR-005`) |
| `403 Forbidden` | Peran tidak sesuai, Pemasok belum terverifikasi, Peminta profil belum lengkap (`PROFILE_INCOMPLETE`), Origin tidak tepercaya (`SR-035`), atau verifikasi kata sandi ulang gagal (`SR-042`) |
| `404 Not Found` | Resource tidak ditemukan **atau** bukan milik pelaku — respons identik untuk mencegah enumerasi kepemilikan (`SR-048`, `SR-026`, `SR-402-01`) |
| `409 Conflict` | Konflik state/konkurensi: sudah diputuskan (`ALREADY_DECIDED`), sudah ada revisi/pesanan/permintaan pending, harga berubah (`PRICE_CHANGED`), stok berubah saat edit (`STALE_VERSION`), stok tidak mencukupi, atau transisi status tidak sah |
| `422 Unprocessable Entity` | Aturan bisnis dilanggar: revisi tidak ada perubahan (`NO_CHANGES`), batas kuota pesanan/permintaan terlampaui (`SR-043`, `SR-044`), jeda pembatalan 10 menit aktif |
| `429 Too Many Requests` | Rate limit terlampaui (`SR-001`, `SR-016`, `SR-031`, `SR-041`, `SR-044`), disertai header `Retry-After` |
| `500 Internal Server Error` | Error tak terduga; pesan generik ke klien, detail hanya di log server (`SR-021`, `SR-024`) |

---

## 4. Pagination, Filtering, Sorting, dan Idempotency

- **Pagination (`SR-407-01`):**
  - Parameter query: `page` (integer `>= 1`, default `1`) dan `limit` (integer `1..30`, default `20`).
  - Permintaan `limit > 30`, `page < 1`, atau non-integer ditolak dengan `400 Bad Request` (atau dibatasi ketat di server). Jika `page > totalPages`, kembalikan `data: []` tanpa error (`US-407`).
- **Filtering & Sorting Katalog (`US-304`):**
  - `q`: kata kunci pencarian (teks biasa, trimmed, maks 100 karakter).
  - `category`: `bahan_sisa_produksi` | `barang_berlebih` | `barang_bekas_layak_pakai`.
  - `type`: `paid` | `free`.
  - `regencyId`, `districtId`: divalidasi terhadap master wilayah.
  - Default sorting: `created_at DESC` (terbaru dulu) untuk katalog, riwayat pesanan, dan permintaan saya; `created_at ASC` (terlama dulu) untuk antrean verifikasi Admin (`US-104`) dan daftar permintaan masuk Pemasok (`US-502`).
- **Idempotency:**
  - Webhook pembayaran menggunakan `provider_event_id` di tabel `webhook_events` (`SR-402-04`).
  - Inisiasi pembayaran, pelepasan dana, dan pengembalian dana menggunakan `idempotency_key` deterministik per `(order_id, operation)` di server agar klik ganda atau retry worker tidak pernah memproses dana dua kali (`SR-402-04`).

---

## 5. Definisi Endpoint per Domain Bisnis

### 5.1 Autentikasi & Sesi (Better Auth)

| Method & Path | Akses | Story / SR | Deskripsi |
|---|---|---|---|
| `POST /api/auth/sign-up/email` | Publik | `US-101`, `SR-015`, `SR-016`, `SR-017` | Registrasi email + kata sandi (8–128 karakter, unicode & spasi) + `role` (`pemasok` \| `peminta` saja). Server memaksa status awal. Rate-limited. |
| `POST /api/auth/sign-in/email` | Publik | `US-102`, `SR-001`, `SR-003`, `SR-005` | Login email + kata sandi. Membuat sesi baru & mengakhiri sesi lama. Respons gagal identik. Rate-limited (`[5]`/`[15]`m). |
| `POST /api/auth/sign-out` | Authenticated | `US-102`, `SR-002` | Menghapus sesi di server & membersihkan cookie sesi. |
| `GET /api/v1/me` | Authenticated | `US-102`, `SR-034` | Mengembalikan identitas akun aktif, `role`, `verificationStatus` (Pemasok), `isProfileComplete` (Peminta, dihitung di server), dan `redirectDefaultPath`. |

### 5.2 Master Wilayah

| Method & Path | Akses | Story / SR | Deskripsi |
|---|---|---|---|
| `GET /api/v1/regions` | Publik | `US-103`, `US-201`, `US-304`, `SR-028` | Daftar kota/kabupaten dan kecamatan wilayah cakupan (tahap demo: **Kota Bandung**, 30 kecamatan, `ADR-010`). |

### 5.3 Profil Usaha & Berkas Verifikasi (E1)

| Method & Path | Akses | Story / SR | Deskripsi |
|---|---|---|---|
| `GET /api/v1/profile` | Pemasok, Peminta | `US-103`, `US-105`, `SR-026` | Mengambil profil milik pengguna sesi aktif (untuk Pemasok: profil aktif, status verifikasi, revisi terakhir + alasan penolakan jika ada). Admin ditolak (`403`). |
| `POST /api/v1/files/verification` | Pemasok | `US-103`, `US-105`, `SR-025`, `SR-031` | Unggah 1 berkas (JPG/PNG/PDF, maks **4 MB** per `ADR-005`). Validasi magic bytes di server. Rate limit `10`/`10`m. Mengembalikan `fileId`. |
| `GET /api/v1/files/verification/{fileId}` | Pemilik (Pemasok), Admin | `US-103`, `US-104`, `SR-025`, `SR-026` | Mengunduh berkas dari Supabase Storage bucket privat dengan header `Content-Disposition: attachment` & `X-Content-Type-Options: nosniff`. Pengguna lain → `404`. |
| `POST /api/v1/profile/supplier/submissions` | Pemasok | `US-103`, `US-105`, `SR-030`, `SR-037`–`SR-042`, `ADR-004` | Kirim pengajuan pertama (saat `unsubmitted`/`rejected`) atau kirim revisi (saat `verified`, wajib sertakan `currentPassword` per `SR-042`, rate limit `3`/`24`j per `SR-041`). Menyertakan data tujuan pencairan dana (`payoutChannel`, `payoutAccountNumber`, `payoutAccountHolder`) yang bersifat privat (`SR-027`). |
| `PUT /api/v1/profile/requester` | Peminta | `US-103`, `US-105`, `SR-030`, `SR-038`, `SR-041`, `SR-042` | Simpan profil pertama atau ubah profil Peminta. Bila profil sudah ada sebelumnya, wajib sertakan `currentPassword` (`SR-042`) dan terkena rate limit `[3]`/`[24]`j (`SR-041`). |

### 5.4 Verifikasi Admin (E1)

| Method & Path | Akses | Story / SR | Deskripsi |
|---|---|---|---|
| `GET /api/v1/admin/verifications` | Admin | `US-104`, `SR-032` | Daftar antrean pengiriman profil Pemasok berstatus `pending`, diurutkan dari terlama (`created_at ASC`), termasuk penanda `initial`/`revision`. |
| `GET /api/v1/admin/verifications/{submissionId}` | Admin | `US-104`, `US-105`, `SR-029`, `SR-036` | Detail pengiriman beserta daftar `fileId`, riwayat keputusan sebelumnya, dan diff nilai lama vs baru (jika `revision`). |
| `POST /api/v1/admin/verifications/{submissionId}/decision` | Admin | `US-104`, `US-105`, `SR-033`, `SR-036`, `SR-039` | Menyetujui (`approve`) atau menolak (`reject` + `reason` 10–500 karakter) pengiriman `pending`. Keputusan kedua → `409 ALREADY_DECIDED`. |

### 5.5 Pengelolaan Barang & Katalog Publik (E2 & E3)

| Method & Path | Akses | Story / SR | Deskripsi |
|---|---|---|---|
| `GET /api/v1/listings` | Publik | `US-301`, `US-303`, `US-304`, `SR-027`, `SR-054` | Katalog barang berstatus `active` saja dengan pencarian `q` & filter (`category`, `type`, `regencyId`, `districtId`) + pagination. Tanpa data per pengguna dan tanpa WhatsApp/jumlah permintaan. |
| `GET /api/v1/listings/{id}` | Publik | `US-302`, `US-303`, `SR-027`, `SR-054` | Detail barang publik + profil publik Pemasok (nama usaha, jenis, wilayah, lencana terverifikasi). Tanpa WhatsApp & tanpa status per pengguna. |
| `GET /api/v1/listings/{id}/my-request-status` | Peminta | `US-302`, `SR-054` | Endpoint terautentikasi terpisah untuk mengecek apakah Peminta sesi aktif memiliki permintaan gratis `pending` pada barang tersebut. |
| `POST /api/v1/files/listing-photos` | Pemasok terverifikasi | `US-201`, `ADR-006` | Unggah foto barang ke Supabase Storage bucket publik (JPG/PNG/WebP, maks **4 MB**, cek magic bytes; maks **5 foto** per postingan). |
| `POST /api/v1/listings` | Pemasok terverifikasi | `US-201`, `ADR-006` | Membuat postingan barang baru (1–5 foto). |
| `GET /api/v1/supplier/listings` | Pemasok terverifikasi | `US-202`, `SR-052` | Daftar semua postingan milik Pemasok (`active`, `out_of_stock`, `closed`), termasuk `pendingRequestCount` untuk barang gratis. |
| `PATCH /api/v1/listings/{id}` | Pemilik (Pemasok terverifikasi) | `US-203`, `SR-047`, `SR-057`, `ADR-006` | Edit barang. Wajib menyertakan `version` saat mengubah stok (`409 STALE_VERSION` jika stok sudah berubah). Menolak perubahan `listingType`/`unit` bila ada permintaan gratis `pending`/`approved` **atau** pesanan berbayar aktif (`pending_payment`/`paid`/`disputed`). |
| `POST /api/v1/listings/{id}/close` | Pemilik (Pemasok terverifikasi) | `US-204`, `SR-046` | Menutup postingan; secara atomik menolak semua permintaan gratis `pending` pada barang tersebut. |

### 5.6 Transaksi Berbayar / Escrow & Sengketa (E4)

| Method & Path | Akses | Story / SR | Deskripsi |
|---|---|---|---|
| `POST /api/v1/orders` | Peminta (profil lengkap) | `US-401`, `SR-043`, `SR-401-01`, `SR-401-02`, `SR-401-04` | Membuat pesanan barang berbayar `active`. Menerima `listingId`, `quantity`, dan `expectedUnitPrice` (untuk deteksi perubahan harga → `409 PRICE_CHANGED`). Total dihitung di server. |
| `POST /api/v1/orders/{id}/pay` | Peminta pemilik | `US-402`, `SR-402-01`, `SR-402-02` | Memulai pembayaran pada pesanan `pending_payment`; mengembalikan `checkoutUrl` penyedia pembayaran sandbox. |
| `POST /api/v1/orders/{id}/cancel` | Peminta pemilik | `US-402`, `SR-402-01`, `SR-401-04` | Membatalkan manual pesanan `pending_payment` dan mengembalikan stok secara atomik. |
| `POST /api/v1/orders/{id}/confirm-receipt` | Peminta pemilik | `US-403`, `SR-402-01`–`SR-402-05` | Mengonfirmasi barang diterima pada status `paid` dan memicu pelepasan dana idempoten ke Pemasok. |
| `POST /api/v1/orders/{id}/dispute` | Peminta pemilik | `US-405`, `SR-405-01`, `SR-401-04` | Mengajukan laporan masalah dengan alasan tertulis pada pesanan `paid` yang belum memulai payout. Menghentikan auto-confirm. |
| `GET /api/v1/orders` | Peminta | `US-407`, `SR-407-01`, `SR-404-01`, `SR-404-02` | Riwayat pesanan milik Peminta (`created_at DESC`, maks `limit=30`). |
| `GET /api/v1/supplier/orders` | Pemasok terverifikasi | `US-404`, `SR-402-01`, `SR-404-01`, `SR-404-02` | Daftar pesanan masuk untuk barang milik Pemasok. |
| `GET /api/v1/orders/{id}` | Peminta pemilik, Pemasok pemilik barang, Admin | `US-404`, `US-405`, `US-407`, `SR-404-02` | Detail pesanan. Kontak WhatsApp lawan transaksi hanya dikembalikan jika status `paid`, `disputed`, `completed`, atau `refunded` (dan tidak pernah pada `pending_payment`/`cancelled`). |
| `GET /api/v1/admin/disputes` | Admin | `US-405`, `SR-405-01` | Daftar seluruh laporan masalah E4. |
| `POST /api/v1/admin/disputes/{disputeId}/decision` | Admin | `US-405`, `SR-405-01`, `SR-405-02`, `SR-401-04` | Keputusan final satu kali (`release_to_supplier` \| `refund_to_requester`, `decisionNote` opsional). |

### 5.7 Permintaan Barang Gratis & Kontak (E5)

| Method & Path | Akses | Story / SR | Deskripsi |
|---|---|---|---|
| `POST /api/v1/free-requests` | Peminta (profil lengkap) | `US-501`, `SR-044`, `SR-049`, `SR-053` | Ajukan permintaan barang gratis (`listingId`, `quantity`, `note` opsional). Cek kuota, jeda 10m pasca batal, dan expiry runtime. |
| `GET /api/v1/free-requests/mine` | Peminta | `US-505`, `SR-048`, `SR-052`, `SR-053` | Daftar permintaan milik Peminta (`created_at DESC`). Tidak memuat WhatsApp. |
| `POST /api/v1/free-requests/{id}/cancel` | Peminta pemilik | `US-505`, `SR-046`, `SR-044` | Membatalkan permintaan berstatus `pending`. Mengaktifkan jeda `[10]` menit untuk barang yang sama. |
| `GET /api/v1/supplier/listings/{listingId}/free-requests` | Pemasok pemilik barang | `US-502`, `SR-048`, `SR-051`, `SR-052` | Daftar permintaan pada barang gratis milik Pemasok (`created_at ASC`). Menampilkan salinan profil Peminta & label belum diverifikasi, **tanpa WhatsApp**. Admin ditolak (`403`/`404`). |
| `POST /api/v1/free-requests/{id}/approve` | Pemasok pemilik barang | `US-502`, `SR-046`, `SR-047`, `SR-053` | Menyetujui permintaan `pending` (belum kedaluwarsa) dan mengurangi stok atomik. |
| `POST /api/v1/free-requests/{id}/reject` | Pemasok pemilik barang | `US-502`, `SR-046` | Menolak permintaan `pending` dengan `reason` opsional (2–300 karakter). |
| `POST /api/v1/free-requests/{id}/cancel-approval` | Pemasok pemilik barang | `US-502`, `SR-046`, `SR-047`, `SR-051` | Membatalkan persetujuan (`approved` → `cancelled_by_supplier`), mengembalikan stok sekali, dan menutup akses kontak. |
| `GET /api/v1/free-requests/{id}/contact` | Pemasok pemilik barang atau Peminta pemilik permintaan | `US-503`, `SR-050`, `SR-051` | Endpoint terpisah untuk mengambil tautan WhatsApp (`https://wa.me/62...`) lawan transaksi, hanya berhasil jika `status === 'approved'`. |

### 5.8 Notifikasi In-App (E4 & E5)

| Method & Path | Akses | Story / SR | Deskripsi |
|---|---|---|---|
| `GET /api/v1/notifications` | Authenticated | `US-408`, `US-504`, `SR-402-01`, `SR-404-01`, `SR-051` | Daftar notifikasi milik pengguna sesi aktif (paginated, terbaru dulu), tanpa WhatsApp dan tanpa data pembayaran sensitif. |
| `PATCH /api/v1/notifications/{id}/read` | Pemilik notifikasi | `US-408`, `SR-035`, `SR-402-01` | Menandai notifikasi sudah dibaca. |
| `POST /api/v1/notifications/read-all` | Authenticated | `US-408`, `SR-035` | Menandai seluruh notifikasi pengguna sebagai sudah dibaca. |

### 5.9 Webhook Penyedia Pembayaran (Internal/External Callback)

| Method & Path | Akses | Story / SR | Deskripsi |
|---|---|---|---|
| `POST /api/v1/webhooks/payment` | iPaymu (Signature Verified) | `US-402`, `US-403`, `US-405`, `SR-402-03`, `SR-402-04`, `SR-402-05` | Menerima callback notify iPaymu (pembayaran/settlement). Tidak menggunakan session cookie maupun Origin browser; diamankan oleh verifikasi signature iPaymu *fail-closed* dan pengecekan idempotensi `webhook_events`. |
| `POST /api/internal/cron/tick` | Internal Cron (`pg_cron` / `cron-job.org`) | `US-402`, `US-406`, `US-501`, `ADR-009` | Endpoint internal terproteksi secret header (`X-Cron-Secret`) yang dipicu tiap 5 menit untuk expiry pesanan 60m, auto-confirm 7h, retry payout/refund, cleanup permintaan gratis 14h, dan pembersihan `rate_limit_buckets`. |

---

## 6. Contoh Payload JSON Realistis

### 6.1 Membuat Pesanan Berbayar (`POST /api/v1/orders` — `US-401`)

**Request:**
```json
{
  "listingId": "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e6f",
  "quantity": 10,
  "expectedUnitPrice": 15000
}
```

**Response (`201 Created`):**
```json
{
  "data": {
    "id": "0193d8c1-44aa-7120-8c33-9f8e7d6c5b4a",
    "orderCode": "SW-20261206-84K2",
    "status": "pending_payment",
    "quantity": 10,
    "unitPriceSnapshot": 15000,
    "totalAmount": 150000,
    "listingTitleSnapshot": "Kain Perca Katun Combed 30s Campur",
    "listingUnitSnapshot": "kg",
    "paymentExpiresAt": "2026-12-06T05:10:00Z",
    "createdAt": "2026-12-06T04:10:00Z"
  }
}
```

**Response Konflik Harga (`409 Conflict` — `SR-401-02`):**
```json
{
  "error": {
    "code": "PRICE_CHANGED",
    "message": "Harga barang telah berubah sebelum pesanan dibuat. Silakan periksa harga terbaru.",
    "details": {
      "currentUnitPrice": 16500
    }
  }
}
```

### 6.2 Keputusan Verifikasi Admin (`POST /api/v1/admin/verifications/{submissionId}/decision` — `US-104`)

**Request (Penolakan):**
```json
{
  "decision": "reject",
  "reason": "Foto tempat usaha buram dan tidak memperlihatkan aktivitas atau papan nama usaha. Mohon unggah ulang foto yang jelas."
}
```

**Response (`200 OK`):**
```json
{
  "data": {
    "submissionId": "0193d801-1122-7a00-8899-aabbccddeeff",
    "status": "rejected",
    "reviewedAt": "2026-12-06T04:20:00Z"
  }
}
```

### 6.3 Mengambil Kontak Lawan Transaksi Barang Gratis (`GET /api/v1/free-requests/{id}/contact` — `US-503`)

**Response (`200 OK`, hanya saat `status === 'approved'`):**
```json
{
  "data": {
    "counterpartyName": "CV Konveksi Bandung Jaya",
    "whatsappNumber": "6281234567890",
    "whatsappUrl": "https://wa.me/6281234567890?text=Halo%2C%20saya%20ingin%20koordinasi%20pengambilan%20Kain%20Perca%20Katun%20Combed%2030s%20melalui%20Swith."
  }
}
```
