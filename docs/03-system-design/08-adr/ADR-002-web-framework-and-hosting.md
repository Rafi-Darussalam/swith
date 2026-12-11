# ADR-002: Framework Web Next.js (App Router) & Usulan Hosting Vercel

- **Status:** `Partially Accepted` — **Next.js (App Router): `Accepted`**; **Hosting Vercel: `Proposed` (belum disetujui tim, masih dapat berubah)**
- **Konteks:** Tim membutuhkan framework web TypeScript full-stack yang cepat untuk MVP 14 hari (`K2: 30%`, `K3: 25%`), halaman publik bebas data per pengguna (`SR-054`), dan HTTPS wajib (`SR-010`).
- **Pernyataan Masalah:** Framework web dan platform hosting mana yang digunakan untuk membangun dan men-deploy Swith?
- **Keputusan:**
  - **Sudah Pasti (`Accepted`):** Menggunakan **Next.js (App Router)** full-stack TypeScript. Halaman katalog & detail barang publik dirender tanpa membaca sesi pengguna (`SR-054`); seluruh Route Handler mutasi memasang validasi header `Origin` (`SR-035`), `Cache-Control: no-store, private` untuk respons terautentikasi (`SR-054`), serta `X-Frame-Options: DENY` / `frame-ancestors 'none'` (`SR-055`).
  - **Usulan (`Proposed` — belum disetujui tim):** Hosting di **Vercel**.
- **Alternatif yang Dipertimbangkan (untuk Hosting):**
  1. _Railway / Render / VPS (container Node.js):_ Tidak terkena batas _request body_ 4,5 MB Vercel dan dapat menjalankan cron/worker di container yang sama, namun setup Edge TLS & preview deployment sedikit lebih manual.
  2. _Cloudflare Workers / Pages:_ Cepat, tetapi perlu pengecekan kompatibilitas runtime Node.js untuk Prisma 7 & validasi _magic bytes_ file.
- **Konsekuensi:** Jika tim menyetujui Vercel, batas _request body_ serverless 4,5 MB perlu diselaraskan dengan batas unggahan (`ADR-005`) dan penyimpanan rate limit persisten (`ADR-008`). Jika tim memilih container hosting, batas 5 MB dapat dipertahankan.
- **Persyaratan Terkait:** `K2`, `K3`, `SR-010`, `SR-035`, `SR-054`, `SR-055`.
