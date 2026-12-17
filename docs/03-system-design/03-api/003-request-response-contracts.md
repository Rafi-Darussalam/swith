# Request, Action, and Response Contracts

**Nama project:** Swith  
**Status:** Confirmed (`ADR-011` berstatus `Accepted`)  
**Dokumen terkait:** [002-api-endpoints.md](./002-api-endpoints.md), [004-error-handling.md](./004-error-handling.md)

---

## 1. Amplop Respons Standar

### 1.1 Server Actions (`ActionResult<T>`)

Seluruh Server Actions mengembalikan _discriminated union_ agar error bisnis dan _field errors_ tersampaikan dengan aman di production build (`SR-024`):

```ts
type ActionResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      error: {
        code: string;
        message: string;
        fieldErrors?: Record<string, string[]>;
        details?: Record<string, unknown>;
        retryAfterSeconds?: number;
      };
    };
```

### 1.2 Selective `GET` Route Handlers (HTTP JSON Envelope)

Amplop umum `{ data }` tidak menetapkan strategi pagination global. Metadata pagination ditentukan per resource: katalog publik memakai cursor menurut `ADR-019`, sedangkan notifikasi dan resource lain mempertahankan kontrak masing-masing.

```json
{
  "data": {}
}
```

---

## 2. Contoh Kontrak Operasi Utama

### 2.1 Membuat Pesanan Berbayar (`createOrderAction` — Server Action, `US-401`)

**Input:**

```json
{
  "listingId": "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e6f",
  "quantity": 10,
  "expectedUnitPrice": 15000
}
```

**Return (`ActionResult<CreateOrderOutput>` — Sukses):**

```json
{
  "ok": true,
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

**Return (`ActionResult` — Harga Berubah, `SR-401-02`):**

```json
{
  "ok": false,
  "error": {
    "code": "PRICE_CHANGED",
    "message": "Harga barang telah berubah sebelum pesanan dibuat. Silakan periksa harga terbaru.",
    "details": {
      "currentUnitPrice": 16500
    }
  }
}
```

### 2.2 Keputusan Verifikasi Admin (`decideSupplierVerificationAction` — Server Action, `US-104`)

**Input:**

```json
{
  "submissionId": "0193d801-1122-7a00-8899-aabbccddeeff",
  "decision": "reject",
  "reason": "Foto tempat usaha buram dan tidak memperlihatkan papan nama usaha. Mohon unggah ulang."
}
```

**Return (`ActionResult<VerificationDecisionOutput>`):**

```json
{
  "ok": true,
  "data": {
    "submissionId": "0193d801-1122-7a00-8899-aabbccddeeff",
    "status": "rejected",
    "reviewedAt": "2026-12-06T04:20:00Z"
  }
}
```

### 2.3 Katalog Barang Publik (`GET /api/v1/listings` — Selective Route Handler untuk TanStack Query, `US-301`, `US-304`, `SR-027`, `SR-062`)

**Request pertama:**

`GET /api/v1/listings?limit=20&sort=newest`

**Request lanjutan:**

`GET /api/v1/listings?limit=20&sort=newest&cursor={opaque-cursor}`

Filter opsional tetap dikirim pada setiap request: `q`, `category`, `type`, `regencyId`, dan `districtId`. Kategori menggunakan enum `bahan_sisa_produksi`, `barang_berlebih`, atau `barang_bekas_layak_pakai`; tipe menggunakan `paid` atau `free`. Jika kedua tipe dipilih di UI, parameter `type` dihilangkan.

**Response (`200 OK` — hanya proyeksi field publik, tanpa WhatsApp, berkas, rekening, dan data per pengguna):**

```json
{
  "data": [
    {
      "id": "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e6f",
      "title": "Kain Perca Katun Combed 30s Campur",
      "category": "bahan_sisa_produksi",
      "listingType": "paid",
      "stockQuantity": 25,
      "unit": "kg",
      "pricePerUnit": 15000,
      "location": {
        "regencyName": "Kota Bandung",
        "districtName": "Cicendo"
      },
      "thumbnailUrl": "https://cdn.example/public-listings/0193d8b4.jpg",
      "supplier": {
        "businessName": "CV Konveksi Bandung Jaya",
        "businessType": "pabrik",
        "isVerified": true
      }
    }
  ],
  "meta": {
    "limit": 20,
    "hasNextPage": true,
    "nextCursor": "opaque-cursor"
  }
}
```

Pada batch terakhir, `hasNextPage` bernilai `false` dan `nextCursor` bernilai `null`. Katalog tidak mengirim `page`, `total`, atau `totalPages` dan tidak melakukan `count()` untuk infinite scrolling. Cursor terikat pada filter/sort, berversi, ditandatangani HMAC-SHA256 memakai secret server, dan harus dianggap opaque oleh klien. Parameter `page` legacy atau parameter yang tidak dikenal ditolak sebagai `400 VALIDATION_ERROR`; cursor malformed atau berbeda konteks filter juga menggunakan envelope error standar.

**Response batch terakhir (`200 OK`):**

```json
{
  "data": [],
  "meta": {
    "limit": 20,
    "hasNextPage": false,
    "nextCursor": null
  }
}
```

**Cursor tidak valid atau digunakan bersama filter yang berbeda (`400 Bad Request`):**

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Cursor tidak valid atau tidak sesuai dengan filter pencarian."
  }
}
```

Parameter legacy `page`, parameter yang tidak dikenal, limit di luar rentang, enum yang tidak diizinkan, cursor malformed, versi cursor yang tidak didukung, dan signature/filter fingerprint yang tidak cocok menggunakan envelope validasi yang sama.

### 2.4 Mengambil Kontak Lawan Transaksi Barang Gratis (`GET /api/v1/free-requests/{id}/contact` — Selective Route Handler, `US-503`, `SR-050`, `SR-051`)

**Response (`200 OK`, `Cache-Control: no-store, private`, hanya saat `status === 'approved'`):**

```json
{
  "data": {
    "counterpartyName": "CV Konveksi Bandung Jaya",
    "whatsappNumber": "6281234567890",
    "whatsappUrl": "https://wa.me/6281234567890?text=Halo%2C%20saya%20ingin%20koordinasi%20pengambilan%20barang%20melalui%20Swith."
  }
}
```

### 2.5 Unggah Berkas Verifikasi & Foto Barang (`POST /api/v1/files/verification`, `POST /api/v1/files/listing-photos` — `ADR-005`, `SR-025`, `SR-059`)

- **Content-Type:** `multipart/form-data`
- **Field Form:** `file` (wajib, 1 berkas per request, maks **4 MB**).
  - `/files/verification`: JPG, PNG, atau PDF (bucket privat `private-verification`).
  - `/files/listing-photos`: JPG atau PNG saja (bucket publik `public-listings`).

**Response (`201 Created` — Foto Barang):**

```json
{
  "data": {
    "fileId": "0193d910-1234-7000-8000-abcdef123456",
    "storageKey": "listings/0193d910-1234-7000-8000-abcdef123456.jpg",
    "publicUrl": "https://cdn.example/public-listings/listings/0193d910-1234-7000-8000-abcdef123456.jpg",
    "mimeType": "image/jpeg",
    "sizeBytes": 842150
  }
}
```

> Untuk `/files/verification`, `publicUrl` tidak dikembalikan (`null` atau dihilangkan) karena berkas hanya dapat diakses lewat proxy terotorisasi `GET /api/v1/files/verification/{fileId}` (`SR-026`). Bila melebihi rate limit, server mengembalikan `429 Too Many Requests` dengan header `Retry-After`.

### 2.6 Ringkasan Sesi Klien (`GET /api/v1/me` — `US-102`, `SR-034`, `SR-054`)

**Response (`200 OK`, `Cache-Control: no-store, private`):**

```json
{
  "data": {
    "userId": "0193d700-0001-7000-8000-112233445566",
    "role": "pemasok",
    "verificationStatus": "verified",
    "isProfileComplete": true
  }
}
```

### 2.7 Status Permintaan Gratis Saya pada Detail Barang (`GET /api/v1/listings/{id}/my-request-status` — `US-302`, `SR-054`)

**Response (`200 OK`, `Cache-Control: no-store, private`):**

```json
{
  "data": {
    "hasActiveRequest": true,
    "requestId": "0193d920-5555-7000-8000-998877665544",
    "status": "pending",
    "requestedQuantity": 5,
    "cooldownEndsAt": null
  }
}
```

### 2.8 Detail & Polling Status Pesanan (`GET /api/v1/orders/{id}` — `US-402`, `US-404`, `US-407`, `SR-404-02`)

**Response (`200 OK`, `Cache-Control: no-store, private`):**

```json
{
  "data": {
    "id": "0193d8c1-44aa-7120-8c33-9f8e7d6c5b4a",
    "orderCode": "SW-20261206-84K2",
    "status": "paid",
    "quantity": 10,
    "unitPriceSnapshot": 15000,
    "totalAmount": 150000,
    "listingTitleSnapshot": "Kain Perca Katun Combed 30s Campur",
    "listingUnitSnapshot": "kg",
    "paymentExpiresAt": "2026-12-06T05:10:00Z",
    "paidAt": "2026-12-06T04:15:30Z",
    "counterpartyWhatsappUrl": "https://wa.me/6281234567890?text=Halo%2C%20terkait%20pesanan%20SW-20261206-84K2%20di%20Swith."
  }
}
```

> `counterpartyWhatsappUrl` hanya disertakan (`non-null`) saat `status` bernilai `paid` hingga status final transaksi (`SR-404-02`); saat `pending_payment`, `cancelled`, atau `expired` nilainya `null`.

### 2.9 Daftar Notifikasi In-App (`GET /api/v1/notifications` — `US-408`, `US-504`)

- **Query Params:** `page` (default `1`), `limit` (`1..30`, default `20`, sesuai `005-pagination-filtering-sorting.md`).

**Response (`200 OK`, `Cache-Control: no-store, private`):**

```json
{
  "data": [
    {
      "id": "0193d930-7777-7000-8000-1234567890ab",
      "type": "order_paid",
      "title": "Pembayaran Diterima",
      "message": "Pesanan SW-20261206-84K2 telah dibayar dan siap dikoordinasikan.",
      "aggregatedCount": 1,
      "targetPath": "/supplier/orders",
      "isRead": false,
      "createdAt": "2026-12-06T04:15:31Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 12,
    "totalPages": 1,
    "unreadCount": 3
  }
}
```

- `aggregatedCount` menyatakan jumlah permintaan yang tergabung pada notifikasi `free_request_incoming`; untuk notifikasi status dan kategori lain nilainya `1`.
- `targetPath` dibentuk server dari allowlist rute internal. Pada branch ini `free_request_incoming` diarahkan ke `/supplier/listings`; notifikasi status Peminta memakai `/` sebagai fallback aman karena halaman `/free-requests` belum terdaftar. Deep link ke halaman permintaan memerlukan route frontend yang terdaftar dan berada di luar scope backend US504.
- Field penerima, kontak, dan field internal database tidak dikembalikan.

### 2.10 Webhook Pembayaran iPaymu (`POST /api/v1/webhooks/payment` — `ADR-004`, `SR-402-03`–`05`)

- **Header Keamanan:** Signature HMAC/verifikasi dari iPaymu (diverifikasi secara *fail-closed* sebelum memproses body; bila tidak valid/hilang → `401 Unauthorized`).
- **Payload Notify (iPaymu Sandbox / Adapter):**

```json
{
  "trx_id": "123456",
  "sid": "session-id-ipaymu",
  "reference_id": "SW-20261206-84K2",
  "status": "berhasil",
  "status_code": 1,
  "amount": 150000
}
```

- **Aturan Pemrosesan:**
  - Server wajib memverifikasi ulang status transaksi ke API iPaymu (`PaymentGatewayAdapter`) sebelum mengubah status pesanan ke `paid` (`ADR-004`).
  - Idempoten lewat tabel `webhook_events` (`provider_event_id` unik): duplikat callback tetap mengembalikan `200 OK` tanpa memicu mutasi ulang (`SR-402-04`).

**Response (`200 OK`):**

```json
{
  "ok": true
}
```

### 2.11 Mengajukan Permintaan Barang Gratis (`createFreeRequestAction` — Server Action, `US-501`, `SR-044`, `SR-049`, `SR-053`)

**Input mentah (`z.input<typeof createFreeRequestSchema>`):**

```json
{
  "listingId": "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e6f",
  "quantity": "12",
  "note": "Untuk kebutuhan produksi"
}
```

- **Aturan validasi & transformasi (`z.strictObject`):**
  - `listingId`: string UUID valid.
  - `quantity`: dikirim sebagai string digit ASCII (`/^[0-9]+$/`, ditolak bila berupa angka JSON langsung, `0`, negatif, desimal, notasi `1e3`, atau digit non-ASCII) lalu ditransformasikan oleh Zod menjadi `number` bilangan bulat aman (`1..1_000_000`).
  - `note`: string opsional; di-trim oleh Zod. Jika kosong (`""` atau spasi saja) disimpan sebagai `null`, jika terisi harus sepanjang `2..300` karakter dan diperlakukan sebagai teks biasa (`SR-029`).
  - Properti tambahan di luar `listingId`, `quantity`, dan `note` ditolak (`VALIDATION_ERROR`).

**Return (`ActionResult<FreeRequestOutput>` — Sukses):**

```json
{
  "ok": true,
  "data": {
    "id": "0193d920-5555-7000-8000-998877665544",
    "listingId": "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e6f",
    "quantity": 12,
    "note": "Untuk kebutuhan produksi",
    "status": "pending",
    "expiresAt": "2026-12-31T04:00:00Z",
    "createdAt": "2026-12-17T04:00:00Z"
  }
}
```

**Return (`ActionResult` — Error Kontrak, konsisten dengan [004-error-handling.md](./004-error-handling.md)):**

- **`VALIDATION_ERROR` (status ekuivalen `400`):**
  ```json
  {
    "ok": false,
    "error": {
      "code": "VALIDATION_ERROR",
      "message": "Jumlah harus berupa digit ASCII tanpa tanda, spasi, atau pecahan",
      "fieldErrors": {
        "quantity": [
          "Jumlah harus berupa digit ASCII tanpa tanda, spasi, atau pecahan"
        ]
      }
    }
  }
  ```
- **`UNAUTHENTICATED` (`401`):**
  ```json
  {
    "ok": false,
    "error": {
      "code": "UNAUTHENTICATED",
      "message": "Silakan login terlebih dahulu."
    }
  }
  ```
- **`FORBIDDEN` (`403` — peran bukan `peminta` atau Pemasok belum terverifikasi):**
  ```json
  {
    "ok": false,
    "error": {
      "code": "FORBIDDEN",
      "message": "Barang dari Pemasok yang belum terverifikasi tidak menerima permintaan."
    }
  }
  ```
- **`PROFILE_INCOMPLETE` (`403`):**
  ```json
  {
    "ok": false,
    "error": {
      "code": "PROFILE_INCOMPLETE",
      "message": "Lengkapi profil Peminta sebelum mengajukan permintaan barang gratis."
    }
  }
  ```
- **`NOT_FOUND` (`404`):**
  ```json
  {
    "ok": false,
    "error": {
      "code": "NOT_FOUND",
      "message": "Barang tidak ditemukan."
    }
  }
  ```
- **`INVALID_STATE_TRANSITION` (`409` — listing berbayar, `closed`, atau `out_of_stock`):**
  ```json
  {
    "ok": false,
    "error": {
      "code": "INVALID_STATE_TRANSITION",
      "message": "Permintaan hanya dapat diajukan pada barang gratis."
    }
  }
  ```
- **`STOCK_INSUFFICIENT` (`409`):**
  ```json
  {
    "ok": false,
    "error": {
      "code": "STOCK_INSUFFICIENT",
      "message": "Stok barang tidak mencukupi untuk jumlah permintaan ini."
    }
  }
  ```
- **`QUOTA_EXCEEDED` (`422` — permintaan `pending` duplikat per pasangan, batas 5/Peminta, atau batas 20/barang):**
  ```json
  {
    "ok": false,
    "error": {
      "code": "QUOTA_EXCEEDED",
      "message": "Maksimal 5 permintaan Menunggu dapat dimiliki sekaligus."
    }
  }
  ```
- **`COOLDOWN_ACTIVE` (`422` — jeda 10 menit pasca pembatalan Peminta):**
  ```json
  {
    "ok": false,
    "error": {
      "code": "COOLDOWN_ACTIVE",
      "message": "Tunggu 10 menit setelah membatalkan permintaan sebelum mengajukan kembali pada barang ini.",
      "retryAfterSeconds": 600
    }
  }
  ```
- **`RATE_LIMITED` (`429` — batas laju terlampaui atau penyimpanan rate limit tidak tersedia):**
  ```json
  {
    "ok": false,
    "error": {
      "code": "RATE_LIMITED",
      "message": "Batas pengajuan tercapai. Silakan coba lagi setelah beberapa saat.",
      "retryAfterSeconds": 600
    }
  }
  ```
- **`INTERNAL_ERROR` (`500`):**
  ```json
  {
    "ok": false,
    "error": {
      "code": "INTERNAL_ERROR",
      "message": "Permintaan barang gratis belum dapat dibuat. Silakan coba lagi."
    }
  }
  ```

### 2.12 Daftar Permintaan Barang Gratis Peminta (RSC read model, `US-505`)

Tidak ada REST endpoint baru. Server Component memanggil `getRequesterFreeRequests(actor)` dengan actor dari sesi server.

**Response item allowlist:**

```ts
interface RequesterFreeRequestListItem {
  id: string;
  listingTitle: string;
  quantity: number;
  unit: string;
  note: string | null;
  status: "pending" | "approved" | "rejected" | "cancelled" | "expired" | "cancelled_by_supplier";
  submittedAt: string;
  rejectionReason: string | null;
}
```

Query selalu memakai `requesterUserId = actor.userId`, snapshot barang, `select` eksplisit, dan urutan `createdAt DESC, id DESC`. Hasil kosong adalah array kosong. ID akun, WhatsApp snapshot/aktif, dan profil Pemasok tidak termasuk response. Runtime expiry direkonsiliasi sebelum query daftar.

### 2.13 Pembatalan Permintaan Peminta (`cancelFreeRequestAction`, `US-505`)

**Input strict:**

```json
{
  "freeRequestId": "0193d801-1122-7a00-8899-aabbccddeeff"
}
```

Tidak ada actor, owner, status, timestamp, maupun listing ID yang diterima dari klien; actor diambil dari sesi server.

**Return sukses (`ActionResult<RequesterCancelledFreeRequestOutput>`):**

```json
{
  "ok": true,
  "data": {
    "id": "0193d801-1122-7a00-8899-aabbccddeeff",
    "listingId": "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e6f",
    "status": "cancelled",
    "cancelledAt": "2026-12-16T06:00:00.000Z"
  }
}
```

Hanya pemilik dengan role `peminta` dapat membatalkan status `pending`. Permintaan yang sudah expired mengembalikan `EXPIRED`; permintaan yang telah diputuskan mengembalikan `ALREADY_DECIDED`; tidak ditemukan dan bukan milik actor sama-sama `NOT_FOUND`. Pembatalan tidak mengubah stok dan tidak membuat notifikasi status.
