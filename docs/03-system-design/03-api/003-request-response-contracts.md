# Request and Response Contracts

**Nama project:** Swith  
**Status:** Draft (Belum Disetujui Tim — masih dapat berubah)  
**Dokumen terkait:** [002-api-endpoints.md](./002-api-endpoints.md), [004-error-handling.md](./004-error-handling.md)

---

## 1. Amplop Respons Standar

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

## 2. Contoh Kontrak Endpoint Utama

### 2.1 Membuat Pesanan Berbayar (`POST /api/v1/orders` — `US-401`)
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

### 2.2 Detail Barang Publik (`GET /api/v1/listings/{id}` — `US-302`, `SR-027`, `SR-062`)
**Response (`200 OK` — bebas WhatsApp, berkas, rekening, dan data per pengguna):**
```json
{
  "data": {
    "id": "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e6f",
    "title": "Kain Perca Katun Combed 30s Campur",
    "category": "bahan_sisa_produksi",
    "listingType": "paid",
    "description": "Sisa potongan konveksi bersih, warna campur.",
    "stockQuantity": 25,
    "unit": "kg",
    "pricePerUnit": 15000,
    "location": {
      "regencyName": "Kota Bandung",
      "districtName": "Cicendo"
    },
    "photos": ["https://cdn.example/public-listings/0193d8b4.jpg"],
    "supplier": {
      "businessName": "CV Konveksi Bandung Jaya",
      "businessType": "pabrik",
      "regencyName": "Kota Bandung",
      "districtName": "Cicendo",
      "isVerified": true
    }
  }
}
```

### 2.3 Keputusan Verifikasi Admin (`POST /api/v1/admin/verifications/{submissionId}/decision` — `US-104`)
**Request:**
```json
{
  "decision": "reject",
  "reason": "Foto tempat usaha buram dan tidak memperlihatkan papan nama usaha. Mohon unggah ulang."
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

### 2.4 Mengambil Kontak Lawan Transaksi Barang Gratis (`GET /api/v1/free-requests/{id}/contact` — `US-503`, `SR-050`, `SR-051`)
**Response (`200 OK`, hanya saat `status === 'approved'`):**
```json
{
  "data": {
    "counterpartyName": "CV Konveksi Bandung Jaya",
    "whatsappNumber": "6281234567890",
    "whatsappUrl": "https://wa.me/6281234567890?text=Halo%2C%20saya%20ingin%20koordinasi%20pengambilan%20barang%20melalui%20Swith."
  }
}
```
