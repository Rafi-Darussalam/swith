# ADR-007: Usulan Konfigurasi Better Auth, Provisioning Admin, dan Logging Terstruktur

- **Status:** `Proposed` (Draft — belum disetujui tim, mengacu `004-security-requirements.md`, masih dapat berubah)
- **Konteks:** `004-security-requirements.md` §5 & §6 merujuk pada Better Auth serta mencatat kebutuhan logging JSON lintas story (`SR-008`, `SR-018`–`SR-024`).
- **Pernyataan Masalah:** Bagaimana mengonfigurasi autentikasi, pembuatan Admin pertama, dan logging agar bebas kebocoran data sensitif?
- **Keputusan (Usulan):**
  1. **Better Auth:** Mengunci versi npm eksplisit, mengaktifkan `useSecureCookies: true` di produksi, **menonaktifkan** `session.cookieCache` (`SR-034`), mengisi `trustedOrigins` hanya domain produksi (`SR-035`), dan memverifikasi di awal sprint bahwa `scrypt`, `maxPasswordLength: 128` (`SR-011`), opsi `input: false` untuk `role` (`SR-015`), serta helper verifikasi ulang kata sandi (`SR-042`) berfungsi sesuai spesifikasi.
  2. **Provisioning Admin (`SR-014`):** Skrip CLI `scripts/create-admin.ts` yang dijalankan terkontrol di lingkungan server dengan kata sandi acak/secret; tidak ada akun Admin bawaan di seed publik.
  3. **Logging (`SR-018`–`SR-024`):** Logger JSON terstruktur (`pino`) ke `stdout` dengan *redaction* otomatis untuk `password`, `currentPassword`, `cookie`, `authorization`, `token`.
  4. **Email pada log login gagal (`SR-008`, `SR-022`):** Mencatat hanya hash SHA-256 terpotong dari input email yang gagal (bukan teks mentah) agar kata sandi yang salah ketik di kolom email tidak bocor ke log.
- **Alternatif yang Dipertimbangkan:** *Auth.js / NextAuth* atau implementasi sesi kustom (namun memerlukan penyesuaian ulang catatan di `004-security-requirements.md`).
- **Konsekuensi:** Menunggu konfirmasi tim apakah tetap memakai Better Auth atau mengevaluasi opsi lain.
- **Persyaratan Terkait:** `SR-003`, `SR-004`, `SR-007`, `SR-008`, `SR-011`, `SR-012`, `SR-014`, `SR-015`, `SR-018`–`SR-024`, `SR-034`, `SR-035`, `SR-042`.
