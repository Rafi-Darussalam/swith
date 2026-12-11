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

**Response (`200 OK` — bebas WhatsApp, berkas, rekening, dan data per pengguna):**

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
    "page": 1,
    "limit": 20,
    "total": 45,
    "totalPages": 3
  }
}
```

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
