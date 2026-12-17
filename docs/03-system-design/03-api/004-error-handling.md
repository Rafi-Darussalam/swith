# Error Handling (Server Actions & Route Handlers)

**Nama project:** Swith  
**Status:** Confirmed (`ADR-011` berstatus `Accepted`)  
**Dokumen terkait:** [001-api-overview.md](./001-api-overview.md), [003-request-response-contracts.md](./003-request-response-contracts.md), [05-security/005-security-monitoring-and-audit.md](../05-security/005-security-monitoring-and-audit.md)

---

## 1. Prinsip Umum (`SR-024`)

- Klien hanya menerima kode error kanonik dan pesan aman; _stack trace_, query SQL, nama tabel, dan detail internal hanya ditulis ke structured log server (`SR-021`, `SR-024`).
- **Domain Services** melempar `DomainError` terstruktur (`code`, `httpStatus`, `safeMessage`, `details?`). Lapisan transport memetakannya secara konsisten:
  - **Server Actions** → `{ ok: false, error: { code, message, fieldErrors?, details?, retryAfterSeconds? } }` (tidak melempar _unhandled exception_ agar pesan tidak disamarkan oleh Next.js production).
  - **Route Handlers** → HTTP status code sesuai tabel di bawah dengan body `{ "error": { "code", "message", "details?" } }`.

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

## 2. Pemetaan Kode Error Kanonik & HTTP Status Code

| Kode Error Kanonik | HTTP Status (Route Handler) | Kondisi di Swith |
| --- | --- | --- |
| `VALIDATION_ERROR` | `400 Bad Request` | Validasi input gagal (format email/WhatsApp, jumlah `<= 0` atau desimal, alasan terlalu pendek/panjang, _magic bytes_ file tidak cocok `SR-025`/`SR-059`, filter ilegal `SR-063`, cursor katalog malformed/versi tidak didukung/tidak cocok dengan fingerprint filter `ADR-019`). Pada Server Actions disertai `fieldErrors`. |
| `UNAUTHENTICATED` / `INVALID_CREDENTIALS` | `401 Unauthorized` | Belum login, sesi kedaluwarsa, atau kredensial login gagal (pesan & status identik untuk email tidak ada maupun sandi salah, `SR-005`). |
| `FORBIDDEN` / `PROFILE_INCOMPLETE` / `SUPPLIER_UNVERIFIED` / `INVALID_ORIGIN` / `INVALID_PASSWORD` | `403 Forbidden` | Peran tidak sesuai, Pemasok belum terverifikasi (`SR-060`), Peminta profil belum lengkap (`PROFILE_INCOMPLETE`), Origin tidak tepercaya (`SR-035`), atau verifikasi kata sandi ulang gagal (`SR-042`). |
| `NOT_FOUND` | `404 Not Found` | Resource tidak ditemukan **atau** bukan milik pelaku — respons identik untuk mencegah enumerasi kepemilikan (`SR-026`, `SR-048`, `SR-060`, `SR-402-01`). |
| `ALREADY_DECIDED` / `EXPIRED` / `PENDING_SUBMISSION_EXISTS` / `PRICE_CHANGED` / `STALE_VERSION` / `STOCK_INSUFFICIENT` / `INVALID_STATE_TRANSITION` | `409 Conflict` | Konflik state/konkurensi pada transaksi; `EXPIRED` menyatakan permintaan gratis sudah melewati masa berlaku 14 hari atau sudah direkonsiliasi ke status `expired`. |
| `NO_CHANGES` / `QUOTA_EXCEEDED` / `FIELD_LOCKED` | `422 Unprocessable Entity` | Pelanggaran aturan bisnis: revisi identik, kuota pesanan/permintaan tercapai (`SR-043`, `SR-044`), atau penguncian `listingType`/`unit` (`SR-057`). |
| `RATE_LIMITED` / `COOLDOWN_ACTIVE` | `429 Too Many Requests` | Rate limit atau jeda 10 menit pasca pembatalan Peminta terlampaui (`SR-001`, `SR-016`, `SR-031`, `SR-041`, `SR-044`); Server Action mengirim `retryAfterSeconds`. |
| `INTERNAL_ERROR` | `500 Internal Server Error` | Error tak terduga; pesan generik ke klien, detail lengkap hanya di log server (`SR-021`, `SR-024`). |
