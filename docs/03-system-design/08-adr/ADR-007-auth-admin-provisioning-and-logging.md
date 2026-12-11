# ADR-007: Konfigurasi Better Auth, Provisioning Admin, dan Logging Terstruktur

- **Status:** `Accepted`
- **Tanggal diterima:** 10 Desember 2026
- **Konteks:** `004-security-requirements.md` bagian 5 dan 6 merujuk pada Better Auth serta mencatat kebutuhan logging JSON lintas story (`SR-008`, `SR-018` sampai `SR-024`).
- **Pernyataan Masalah:** Bagaimana mengonfigurasi autentikasi, pembuatan Admin pertama, dan logging agar bebas kebocoran data sensitif?
- **Keputusan:**
  1. **Better Auth:**
     - Menggunakan Better Auth dengan versi npm yang dikunci eksplisit (angka versi ditentukan saat implementasi).
     - Mengaktifkan `useSecureCookies: true` di produksi.
     - Menonaktifkan `session.cookieCache` (`SR-034`).
     - Mengisi `trustedOrigins` hanya dengan domain produksi (`SR-035`).
     - Menyerahkan penyimpanan data rate limit login dan pendaftaran ke `ADR-008`.
  2. **Pengecekan fitur Better Auth:** Di hari pertama implementasi, tim memverifikasi bahwa `scrypt`, `maxPasswordLength: 128` (`SR-011`), opsi `input: false` untuk `role` (`SR-015`), hook sebelum pendaftaran, dan verifikasi ulang kata sandi (`SR-042`) berfungsi sesuai spesifikasi. Bila ada yang tidak berfungsi, aturan itu ditegakkan lewat kode sendiri di server dan celahnya dicatat sebagai deviasi di `004-security-requirements.md`.
  3. **Provisioning Admin (`SR-014`):** Skrip CLI `scripts/create-admin.ts` yang dijalankan terkontrol dengan kata sandi acak atau secret. Tidak ada akun Admin bawaan di seed publik.
  4. **Logging (`SR-018` sampai `SR-024`):** Logger JSON terstruktur (`pino`) ke `stdout`, yang masuk ke log Vercel. Retensi log mengikuti batas paket Vercel. Data `password`, `currentPassword`, `cookie`, `authorization`, dan `token` disamarkan otomatis (*redaction*).
  5. **Email pada log login gagal (`SR-008`, `SR-022`):** Mencatat hanya hash SHA-256 terpotong dari input email yang gagal (bukan teks mentah), agar kata sandi yang salah ketik di kolom email tidak bocor ke log.
- **Alternatif yang Dipertimbangkan:** *Auth.js / NextAuth* atau implementasi sesi kustom. Tidak dipilih karena memerlukan penyesuaian ulang catatan di `004-security-requirements.md`.
- **Konsekuensi:** Beberapa perilaku Better Auth yang dirujuk `004-security-requirements.md` belum diverifikasi, sehingga pengecekan di hari pertama implementasi wajib. Retensi log mengikuti paket Vercel dan log tidak dilindungi dari perubahan bila aplikasi dibobol, sesuai deviasi di `004-security-requirements.md` bagian 4.
- **Persyaratan Terkait:** `SR-003`, `SR-004`, `SR-006`, `SR-007`, `SR-008`, `SR-011`, `SR-012`, `SR-014`, `SR-015`, `SR-018` sampai `SR-024`, `SR-034`, `SR-035`, `SR-042`.
