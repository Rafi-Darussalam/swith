# Data Protection, Encryption, and Conscious Deviations

**Nama project:** Swith  
**Status:** Accepted (Desain disetujui — bukan klaim kepatuhan ASVS penuh; kontrol berstatus _Unverified_ hingga diuji)  
**Dokumen terkait:** [003-application-security.md](./003-application-security.md), [07-infrastructure/002-environment-configuration.md](../07-infrastructure/002-environment-configuration.md)

---

## 1. Enkripsi & Manajemen Rahasia

- **Data in Transit (`SR-010`):** Wajib HTTPS (TLS 1.2/1.3) dengan HSTS dan pengalihan HTTP → HTTPS. Koneksi ke PostgreSQL, Object Storage, dan Payment Provider menggunakan TLS.
- **Data at Rest:** Kata sandi di-hash dengan `scrypt` (`SR-012`); enkripsi disk aktif di managed PostgreSQL dan Object Storage.
- **Secrets Management:** Seluruh rahasia (`DATABASE_URL`, `BETTER_AUTH_SECRET`, storage service key, API key & webhook secret payment gateway, `CRON_SECRET`) disimpan hanya di _environment variables_ / _secret manager_ platform hosting—tidak pernah di-commit ke Git.

## 2. Minimisasi Data & Daftar Putih Field

- **Halaman Publik (`SR-027`, `SR-062`):** Hanya mengembalikan field publik barang aktif dan profil aktif Pemasok (nama usaha, jenis, wilayah, lencana). WhatsApp, berkas, rekening pencairan, jumlah permintaan, dan profil Peminta tidak pernah dikirim.
- **Transaksi & Notifikasi (`SR-051`, `SR-052`, `SR-404-01`, `SR-404-02`):** Kontak WhatsApp hanya dibuka setelah `Dibayar` (E4) atau `Disetujui` (E5 via endpoint terpisah); notifikasi bebas WhatsApp dan detail/token pembayaran.

## 3. Deviasi Sadar & Butir Belum Diverifikasi (`004-security-requirements.md` §4, §6, §7.4)

- **Deviasi Sadar MVP (disetujui untuk ditunda ke pasca-MVP dengan mitigasi parsial):** Daftar kata sandi umum (`ASVS 6.2.4`), verifikasi kepemilikan email, MFA (`6.3.3`), batas absolut sesi (`7.3.2`), persetujuan dua Admin (`2.3.5`), pemindaian antivirus unggahan (`5.4.3`), pembersihan metadata EXIF (`14.2.8`), retensi berkas/PII (`14.1.1`, `14.1.2`), dan pengiriman log ke sistem terpisah (`16.4.2`, `16.4.3`).
- **Pre-Implementation Checklist (Perlu Verifikasi Sebelum Implementasi Final):**
  1. Verifikasi teks & level 5 rujukan ASVS 5.0.0 yang belum dicek ke repositori resmi (`15.3.3`, `7.5.1`, `1.2.2`, `3.4.6`, `14.3.x`).
  2. Verifikasi perilaku aktual versi Better Auth yang dipasang (`scrypt`, `maxPasswordLength: 128`, `input: false`, hook registrasi, rate limit `/sign-up`, helper verifikasi ulang kata sandi).
