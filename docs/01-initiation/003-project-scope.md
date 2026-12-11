# Project Scope

**Nama project:** Swith  
**Status:** Disetujui **Dokumen terkait:** `project-vision.md`, `problem-statement.md`

---

## 1. Pengguna Sasaran

| Sisi                           | Siapa                                  |
| ------------------------------ | -------------------------------------- |
| **Pemasok** (pemilik surplus)  | Pabrik, toko, bengkel/usaha (B2B/UMKM) |
| **Peminta** (pihak yang butuh) | UMKM, pengrajin, pengepul              |

## 2. Jenis Barang

- **Bahan sisa produksi** (kategori utama), contoh: kain perca, kayu, plastik, logam, kemasan.
- **Barang berlebih** (overstock).
- **Barang bekas layak pakai.**

Barang dapat **dijual** atau **diberikan gratis** sesuai pilihan pemasok.

## 3. Model Platform

Platform **mempertemukan dan memfasilitasi pembayaran**.

- **Barang berbayar:** wajib dibayar lewat platform dengan konsep **escrow**. Uang ditahan sampai pembeli konfirmasi barang diterima, lalu dilepas ke penjual. Penahanan dana dijalankan lewat **penyedia pembayaran berlisensi**, bukan platform yang memegang uang sendiri.
- **Barang gratis:** tidak melibatkan pembayaran. Kedua pihak berkoordinasi sendiri soal pengambilan.
- **Pengiriman/pengambilan barang:** tetap di luar platform. Pembeli dan penjual sepakat sendiri.

## 4. Cakupan Wilayah

Tahap awal difokuskan di **Bandung dan sekitarnya (Jawa Barat)**.

## 5. Prinsip Kepercayaan

Platform membangun kepercayaan dasar antar pengguna: identitas Pemasok terverifikasi Admin (ditandai lencana), deskripsi barang yang jelas, pembayaran escrow untuk barang berbayar, dan profil dasar Peminta yang dikenali Pemasok. Peminta tidak diverifikasi identitasnya, karena risiko transaksinya ditanggung escrow dan pembatasan perilaku. Mekanisme detailnya dibahas di dokumen lain.

## 6. Di Dalam Cakupan (In-Scope)

- Mempertemukan pemasok dan peminta di wilayah Bandung dan sekitarnya.
- Penawaran barang yang dijual maupun gratis, untuk tiga jenis barang di atas.
- Pembayaran escrow untuk barang berbayar lewat penyedia pembayaran berlisensi.
- Prinsip kepercayaan antar pengguna.

## 7. Di Luar Cakupan (Non-Goals)

- Pengiriman/logistik (diurus sendiri oleh pembeli dan penjual).
- Platform memegang uang sendiri tanpa penyedia pembayaran berlisensi.
- Konsumen individu dan barang bekas rumah tangga umum.
- Limbah berbahaya (B3), karena butuh izin khusus dan berisiko tinggi.
- Skala nasional di tahap awal.
