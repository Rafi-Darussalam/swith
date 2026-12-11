# ADR-005: Penyimpanan Berkas di Supabase Storage & Batas Ukuran 4 MB

- **Status:** `Accepted`
- **Tanggal diterima:** 10 Desember 2026
- **Konteks:** Pemasok mengunggah 1–3 berkas verifikasi usaha (`SR-025`, `SR-026`) dan foto barang JPG/PNG (`US-201`, `SR-059`). Hosting Vercel (`ADR-002`) membatasi *request body* Route Handler sebesar 4,5 MB, sehingga batas awal [5 MB] di AC berisiko terpotong oleh platform sebelum mencapai validator server.
- **Pernyataan Masalah:** Layanan penyimpanan mana yang dipakai dan berapa batas ukuran unggahan yang aman?
- **Keputusan:**
  1. Menggunakan **Supabase Storage** dengan dua bucket terpisah: `private-verification` (akses publik dimatikan total) dan `public-listings` (publik baca saja).
  2. Batas ukuran berkas verifikasi dan foto barang adalah **4 MB** per berkas, dikirim **satu berkas per request**, agar unggahan dapat melewati Route Handler Next.js dengan validasi *magic bytes* penuh di server (`SR-025`, `SR-059`).
  3. **Cara unggah:** Berkas dikirim ke server, isinya diperiksa dengan *magic bytes* (gambar tidak ditulis ulang, metadata foto tidak dibuang), lalu server menyimpannya ke Supabase. Klien tidak punya akses tulis langsung ke bucket.
  4. **Penamaan dan penyajian berkas verifikasi:** Nama file acak (UUID). Berkas hanya disajikan lewat proxy stream `GET /api/v1/files/verification/{fileId}` setelah cek kepemilikan atau peran Admin, dengan `Content-Disposition: attachment` dan `X-Content-Type-Options: nosniff` (`SR-025`, `SR-026`).
  5. **Penyajian foto barang:** Foto dibuka langsung dari bucket publik `public-listings` agar halaman cepat. Nama file UUID dan hanya JPG/PNG.
  6. **Nasib berkas lama:**
     - Berkas verifikasi disimpan semua di bucket privat, termasuk berkas profil aktif lama setelah revisi disetujui dan berkas dari revisi yang ditolak, untuk keterlacakan riwayat keputusan (`SR-036`). Ini selaras dengan deviasi retensi di `004-security-requirements.md` bagian 4.
     - Foto barang lama dihapus saat diganti lewat edit postingan (`US-203`).
- **Alternatif yang Dipertimbangkan:** *Cloudflare R2 / AWS S3* (tidak dipilih); *Signed URL upload langsung* (tidak dipilih, karena
