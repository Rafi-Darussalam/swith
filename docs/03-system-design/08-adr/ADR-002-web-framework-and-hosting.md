# ADR-002: Framework Web Next.js (App Router) & Hosting Vercel

- **Status:** `Accepted`
- **Tanggal diterima:** 10 Desember 2026
- **Konteks:** Tim membutuhkan framework web TypeScript full-stack yang cepat untuk MVP 14 hari (`K2: 30%`, `K3: 25%`), halaman publik bebas data per pengguna (`SR-054`), dan HTTPS wajib (`SR-010`).
- **Pernyataan Masalah:** Framework web dan platform hosting mana yang digunakan untuk membangun dan men-deploy Swith?
- **Keputusan:**
  - **Framework:** Menggunakan Next.js (App Router) full-stack TypeScript, sesuai arsitektur modular monolith (`ADR-001`). Alasan: Next.js adalah framework utama yang sebelumnya sudah dipakai tim, sehingga pengerjaan MVP 14 hari lebih cepat.
    - Halaman katalog dan detail barang publik dirender tanpa membaca sesi pengguna (`SR-054`).
    - Seluruh Route Handler mutasi memasang validasi header `Origin` (`SR-035`).
    - Respons terautentikasi memakai `Cache-Control: no-store, private` (`SR-054`).
    - Semua halaman memakai `X-Frame-Options: DENY` / `frame-ancestors 'none'` (`SR-055`).
  - **Hosting:** Menggunakan Vercel.
    - Batas unggahan berkas diturunkan dari [5 MB] menjadi **4 MB** per berkas agar sesuai batas request body serverless Vercel (4,5 MB).
    - Setiap berkas diunggah dalam satu request tersendiri.
- **Alternatif yang Dipertimbangkan (untuk Hosting):**
  1. *Railway / Render / VPS (container Node.js):* Tidak terkena batas request body 4,5 MB Vercel dan dapat menjalankan cron/worker di container yang sama, namun setup Edge TLS dan preview deployment sedikit lebih manual. Tidak dipilih.
  2. *Cloudflare Workers / Pages:* Cepat, tetapi perlu pengecekan kompatibilitas runtime Node.js untuk Prisma 7 dan validasi magic bytes file. Tidak dipilih.
- **Konsekuensi:** Batas unggahan 4 MB per berkas berlaku untuk US-103, US-201, dan US-203 (`SR-025`, `SR-059`). Batas ini perlu diselaraskan dengan keputusan batas unggahan (`ADR-005`) dan penyimpanan rate limit persisten (`ADR-008`).
- **Keputusan di ADR Lain:** Mekanisme tugas terjadwal (pembatalan pesanan, kedaluwarsa permintaan, konfirmasi otomatis) ditetapkan di ADR terpisah.
- **Persyaratan Terkait:** `K2`, `K3`, `SR-010`, `SR-025`, `SR-035`, `SR-054`, `SR-055`, `SR-059`.
