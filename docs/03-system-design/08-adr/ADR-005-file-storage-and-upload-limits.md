# ADR-005: Usulan Penyimpanan Berkas di Supabase Storage & Batas Ukuran 4 MB

- **Status:** `Proposed` (Draft — belum disetujui tim, masih dapat berubah)
- **Konteks:** Pemasok mengunggah 1–3 berkas verifikasi usaha (`SR-025`, `SR-026`) dan foto barang JPG/PNG (`US-201`, `SR-059`). Jika hosting yang disetujui tim adalah Vercel (batas *request body* Route Handler 4,5 MB), batas awal `[5 MB]` di AC berisiko terpotong oleh platform sebelum mencapai validator server.
- **Pernyataan Masalah:** Layanan penyimpanan mana yang dipakai dan berapa batas ukuran unggahan yang aman?
- **Keputusan (Usulan):**
  1. Menggunakan **Supabase Storage** dengan dua bucket terpisah: `private-verification` (akses publik dimatikan total) dan `public-listings` (publik baca saja).
  2. Mengusulkan batas ukuran berkas verifikasi dan foto barang **4 MB** per berkas (bila hosting di Vercel) agar unggahan dapat melewati proxy Route Handler Next.js dengan validasi *magic bytes* penuh di server (`SR-025`, `SR-059`).
  3. Penamaan file acak UUID; berkas verifikasi disajikan hanya melalui proxy stream `GET /api/v1/files/verification/{fileId}` setelah cek kepemilikan/Admin dengan `Content-Disposition: attachment` dan `X-Content-Type-Options: nosniff`.
  4. Berkas profil aktif lama tetap dipertahankan di bucket privat setelah revisi disetujui untuk keterlacakan riwayat keputusan (`SR-036`), selaras deviasi sadar retensi di `004-security-requirements.md` §4.
- **Alternatif yang Dipertimbangkan:** *Cloudflare R2 / AWS S3*; *Signed URL upload langsung* (jika ingin tetap 5 MB di Vercel); atau tetap **5 MB** via proxy bila hosting di container (Railway/Render/VPS).
- **Konsekuensi:** Jika batas 4 MB disetujui tim, `003-acceptance-criteria.md` (`US-103`, `US-201`) perlu disinkronkan.
- **Persyaratan Terkait:** `US-103`, `US-105`, `US-201`, `US-203`, `SR-025`, `SR-026`, `SR-031`, `SR-036`, `SR-059`.
