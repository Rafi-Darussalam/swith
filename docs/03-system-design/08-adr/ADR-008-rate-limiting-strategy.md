# ADR-008: Usulan Strategi Rate Limiting Berbasis PostgreSQL & Penanganan IP Proxy

- **Status:** `Proposed` (Draft — belum disetujui tim, masih dapat berubah)
- **Konteks:** Deployment serverless (jika memakai Vercel) tidak mempertahankan memori lokal antar request/instance, sedangkan `SR-001`, `SR-016`, `SR-031`, `SR-041`, dan `SR-044` membutuhkan pembatasan laju persisten.
- **Pernyataan Masalah:** Bagaimana menyimpan counter rate limit secara persisten tanpa menambah beban operasional berlebih?
- **Keputusan (Usulan):**
  1. Menggunakan tabel **`rate_limit_buckets`** di PostgreSQL dengan query atomik `INSERT ... ON CONFLICT DO UPDATE` (reset otomatis bila `window_ends_at < NOW()`).
  2. Membaca IP klien secara aman hanya dari header yang diinjeksi reverse proxy/edge terpercaya (misalnya header edge Vercel), bukan header acak dari klien.
  3. Endpoint pra-login (`sign-in`, `sign-up`) dibatasi per IP (di-hash); endpoint pasca-login (`edit profil`, `ajukan permintaan gratis`) dibatasi per `userId` (dan unggah berkas per `userId` + IP).
- **Alternatif yang Dipertimbangkan:** _Upstash Redis_ (lebih cepat di trafik tinggi, namun menambah 1 vendor & kredensial baru); _In-memory_ (hanya layak bila hosting single-instance container dan menerima reset saat restart).
- **Konsekuensi:** Nol vendor tambahan; baris kedaluwarsa di `rate_limit_buckets` dibersihkan berkala oleh cron (`ADR-009`).
- **Persyaratan Terkait:** `SR-001`, `SR-016`, `SR-031`, `SR-041`, `SR-044`.
