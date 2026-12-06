# Error Handling

**Nama project:** Swith  
**Status:** Draft (Belum Disetujui Tim — masih dapat berubah)  
**Dokumen terkait:** [001-api-overview.md](./001-api-overview.md), [05-security/005-security-monitoring-and-audit.md](../05-security/005-security-monitoring-and-audit.md)

---

## 1. Struktur Error Standar (`SR-024`)

Klien hanya menerima kode error dan pesan aman; *stack trace*, query SQL, dan detail internal hanya ditulis ke log server (`SR-021`, `SR-024`).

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

## 2. Pemetaan HTTP Status Code

| Status | Kode / Kondisi di Swith |
|---|---|
| `400 Bad Request` | Validasi input gagal (`VALIDATION_ERROR`: format email/WhatsApp, jumlah `<= 0` atau desimal, alasan terlalu pendek/panjang, magic bytes file tidak cocok `SR-025`/`SR-059`, filter ilegal `SR-063`). |
| `401 Unauthorized` | Belum login, sesi kedaluwarsa, atau kredensial login gagal (pesan & status identik untuk email tidak ada maupun sandi salah, `SR-005`). |
| `403 Forbidden` | Peran tidak sesuai, Pemasok belum terverifikasi (`SR-060`), Peminta profil belum lengkap (`PROFILE_INCOMPLETE`), Origin tidak tepercaya (`SR-035`), atau verifikasi kata sandi ulang gagal (`SR-042`). |
| `404 Not Found` | Resource tidak ditemukan **atau** bukan milik pelaku — respons identik untuk mencegah enumerasi kepemilikan (`SR-026`, `SR-048`, `SR-060`, `SR-402-01`). |
| `409 Conflict` | Konflik state/konkurensi: `ALREADY_DECIDED`, `PENDING_SUBMISSION_EXISTS`, `PRICE_CHANGED`, `STALE_VERSION` (edit stok), `STOCK_INSUFFICIENT`, `INVALID_STATE_TRANSITION`. |
| `422 Unprocessable Entity` | Pelanggaran aturan bisnis: `NO_CHANGES` (revisi identik), `QUOTA_EXCEEDED` (`SR-043`, `SR-044`), `COOLDOWN_ACTIVE` (jeda 10m pasca batal), `FIELD_LOCKED` (`SR-057`). |
| `429 Too Many Requests` | Rate limit terlampaui (`SR-001`, `SR-016`, `SR-031`, `SR-041`, `SR-044`), disertai header `Retry-After`. |
| `500 Internal Server Error` | Error tak terduga; pesan generik ke klien, detail lengkap hanya di log server (`SR-021`, `SR-024`). |
