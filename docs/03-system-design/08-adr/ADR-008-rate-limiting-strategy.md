# ADR-008: Strategi Rate Limiting Berbasis PostgreSQL & Penanganan IP Proxy

- **Status:** `Accepted`
- **Tanggal diterima:** 11 Desember 2026
- **Konteks:** Deployment serverless di Vercel (`ADR-002`) tidak mempertahankan memori lokal antar request atau instance, sedangkan `SR-001`, `SR-016`, `SR-031`, `SR-041`, dan `SR-044` membutuhkan pembatasan laju yang persisten.
- **Pernyataan Masalah:** Bagaimana menyimpan counter rate limit secara persisten tanpa menambah beban operasional berlebih?
- **Keputusan:**
  1. Menggunakan tabel **`rate_limit_buckets`** di PostgreSQL (`ADR-003`, lewat pooler) dengan query atomik `INSERT ... ON CONFLICT DO UPDATE` (reset otomatis bila `window_ends_at < NOW()`).
  2. Semua endpoint yang dibatasi memakai tabel ini. Rate limit bawaan Better Auth tidak diandalkan, agar aturannya seragam.
  3. Membaca IP klien hanya dari header IP yang diinjeksi Vercel sebagai edge tepercaya. Header serupa yang dikirim klien diabaikan. Nama header dipastikan saat implementasi.
  4. Endpoint pra-login (`sign-in`, `sign-up`) dibatasi per IP (di-hash). Endpoint pasca-login (edit profil, ajukan permintaan gratis) dibatasi per `userId`. Unggah berkas dibatasi per `userId` dan IP.
  5. Bila pengecekan rate limit gagal (misalnya database error), permintaan **ditolak** (*fail-closed*) untuk semua endpoint yang dibatasi.
- **Alternatif yang Dipertimbangkan:** *Upstash Redis* (lebih cepat di trafik tinggi, namun menambah satu vendor dan kredensial baru); *In-memory* (hanya layak bila hosting single-instance container dan menerima reset saat restart). Keduanya tidak dipilih.
- **Konsekuensi:** Tidak ada vendor tambahan. Baris kedaluwarsa di `rate_limit_buckets` dibersihkan berkala oleh cron (`ADR-009`). Gangguan database membuat endpoint yang dibatasi tidak dapat dipakai sementara.
- **Persyaratan Terkait:** `SR-001`, `SR-016`, `SR-020`, `SR-031`, `SR-041`, `SR-044`.
