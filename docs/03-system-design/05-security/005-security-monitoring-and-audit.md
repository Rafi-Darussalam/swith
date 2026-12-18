# Security Monitoring, Audit Trails, and Security Testing

**Nama project:** Swith  
**Status:** Accepted (Desain disetujui — kontrol berstatus _Unverified_ hingga diuji)  
**Dokumen terkait:** [004-security-requirements.md](../../02-requirements/004-security-requirements.md), [07-infrastructure/005-observability.md](../07-infrastructure/005-observability.md)

---

## 1. Structured Security Logging (`SR-008`, `SR-018`–`SR-024`)

- **Format:** Logger JSON terstruktur (usulan `pino`, `ADR-007`) untuk mencegah _log injection_ (`SR-023`).
- **Field Wajib (`SR-018`):** `timestamp` (UTC ISO-8601), `component`, `actorId` (atau IP klien terpercaya), `event`, `outcome` (`success`|`denied`|`error`), `requestId`.
- **Kejadian yang Dicatat:**
  - Semua operasi autentikasi berhasil & gagal (`SR-008`).
  - Semua kegagalan otorisasi (`SR-019`).
  - Semua percobaan melewati kontrol keamanan (`SR-020` — diperbarui sesuai `master`): rate limit, peran/status terlarang, redirect eksternal, unggahan berkas/foto ditolak, keputusan verifikasi ganda, revisi ganda, field edit terlarang, **data barang tidak valid (`SR-058`), akses postingan tanpa hak (`SR-060`), transisi status barang tidak sah (`SR-061`)**, parameter pencarian ilegal (`SR-063`), kuota pesanan/permintaan terlampaui, transisi permintaan ilegal, stok tidak cukup, Origin tidak tepercaya.
  - Error tak terduga (`SR-021`) dan kejadian audit E4 (pembayaran masuk, verifikasi webhook gagal, sengketa, keputusan Admin, payout/refund, serta setiap percobaan retry/rekonsiliasi settlement termasuk `executionMode` dan `retryCount`).
- **Redaksi (`SR-022`):** Kata sandi, cookie/token sesi utuh, dan rahasia API tidak pernah dicatat; email pada login gagal dicatat dalam bentuk hash terpotong agar kata sandi yang salah ketik di kolom email tidak bocor.

## 2. Audit Trail Aplikasi (Immutable)

- **Keputusan Verifikasi Admin (`SR-036`):** Tersimpan di `supplier_profile_submissions` (Admin, waktu UTC, hasil, alasan); tidak dapat diubah/dihapus dari aplikasi; identitas Admin tersembunyi dari Pemasok.
- **Riwayat Status Permintaan Gratis (`SR-056`):** Tersimpan append-only di `free_request_status_history` (pelaku/`system`, waktu UTC, status asal → tujuan, alasan sistem).

## 3. Rencana Pengujian Keamanan (Sebelum Rilis)

1. **Automated Security Integration Tests:** Menguji seluruh kolom "Cara verifikasi" untuk `SR-001`–`SR-063` dan `SR-401-01`–`SR-407-01`, termasuk uji konkurensi paralel (stok, keputusan ganda, webhook duplikat).
2. **Header & Cookie Verification:** Cek `Set-Cookie` (`__Secure-`, `HttpOnly`, `Secure`, `SameSite=Lax`), `X-Frame-Options`, `Cache-Control: no-store, private`, dan `Content-Disposition: attachment`.
3. **Secret & Dependency Audit:** `npm audit` dan verifikasi nol kredensial Admin bawaan di repositori (`SR-014`).
