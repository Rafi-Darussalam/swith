# Product Backlog

**Nama project:** Swith  
**Status:** Dikonfirmasi  
**Dokumen terkait:** `project-vision.md`, `problem-statement.md`, `project-scope.md`, `user-story.md`, `acceptance-criteria.md`

---

## 1. Ketentuan Backlog

- Backlog hanya berisi **user story fitur MVP** untuk lomba (deadline 17 Desember 2026).
- Item teknis dan deliverable (hosting, seed data, video demo) ada di dokumen terpisah.
- Hal di luar MVP dan non-goals di `project-scope.md` tidak dimasukkan.
- Tidak ada alokasi sprint. Itu bagian sprint planning.

### Peran

| Peran       | Keterangan                                           |
| ----------- | ---------------------------------------------------- |
| **Pemasok** | Pabrik, toko, bengkel/usaha pemilik surplus          |
| **Peminta** | UMKM, pengrajin, pengepul yang membutuhkan barang    |
| **Admin**   | Memverifikasi Pemasok dan memutuskan laporan masalah |

### Aturan Lintas Epic

- Siapa pun tanpa login dapat mencari dan melihat detail barang.
- Posting barang hanya untuk Pemasok yang sudah **terverifikasi Admin**. Memesan dan mengajukan permintaan hanya untuk Peminta dengan **profil lengkap** (tanpa verifikasi Admin).
- Pembayaran memakai **sandbox** penyedia pembayaran berlisensi. Platform tidak memegang uang sendiri.
- Harga tetap per satuan, pemesanan sesuai stok, tanpa tawar-menawar.
- Tidak ada chat di dalam aplikasi. Notifikasi hanya di dalam aplikasi.

### Skala Prioritas dan Estimasi

| Prioritas  | Arti                                           |
| ---------- | ---------------------------------------------- |
| **Must**   | Wajib ada untuk MVP                            |
| **Should** | Penting, dikerjakan setelah semua Must selesai |

Tidak ada prioritas Could, karena waktu pengerjaan hanya 14 hari.

**Kriteria juri (K):** K1 = Kesesuaian Tema & Solusi (25%), K2 = Fungsionalitas & Kinerja (30%), K3 = UI/UX & Estetika (25%), K4 = Demo Video (20%).

**Estimasi:** story points (Fibonacci: 1, 2, 3, 5, 8). Angka masih estimasi awal.

---

## 2. Ringkasan Epic

| ID  | Epic                        | Must (SP) | Should (SP) | Total SP |
| --- | --------------------------- | --------- | ----------- | -------- |
| E1  | Akun & Verifikasi           | 11        | 5           | 16       |
| E2  | Pengelolaan Barang          | 12        | 0           | 12       |
| E3  | Pencarian & Penemuan        | 12        | 0           | 12       |
| E4  | Transaksi Berbayar (Escrow) | 21        | 13          | 34       |
| E5  | Barang Gratis               | 17        | 2           | 19       |
|     | **Total**                   | **73**    | **20**      | **93**   |

---

## 3. Daftar Backlog

Diurutkan per epic, Must lebih dulu. Rincian story ada di `user-story.md`, acceptance criteria di `acceptance-criteria.md`.

| No | ID | Epic | Judul | Prioritas | Kriteria | SP |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | US-101 | E1 | Registrasi | Must | K2 | 3 |
| 2 | US-102 | E1 | Login dan logout | Must | K2 | 2 |
| 3 | US-103 | E1 | Profil usaha | Must | K1, K2 | 3 |
| 4 | US-104 | E1 | Verifikasi oleh Admin | Must | K1, K2 | 3 |
| 5 | US-105 | E1 | Edit profil | Should | K3 | 5 |
| 6 | US-201 | E2 | Posting barang | Must | K1, K2 | 5 |
| 7 | US-202 | E2 | Daftar postingan saya | Must | K2 | 2 |
| 8 | US-203 | E2 | Edit postingan | Must | K2 | 3 |
| 9 | US-204 | E2 | Tutup postingan | Must | K2 | 2 |
| 10 | US-301 | E3 | Daftar barang publik | Must | K1, K2, K3 | 3 |
| 11 | US-302 | E3 | Detail barang | Must | K1, K3 | 3 |
| 12 | US-303 | E3 | Lencana terverifikasi | Must | K1 | 1 |
| 13 | US-304 | E3 | Pencarian dan filter | Must | K2, K3 | 5 |
| 14 | US-401 | E4 | Membuat pesanan | Must | K1, K2 | 5 |
| 15 | US-402 | E4 | Pembayaran escrow (sandbox) | Must | K2 | 8 |
| 16 | US-403 | E4 | Konfirmasi barang diterima | Must | K2 | 5 |
| 17 | US-404 | E4 | Pesanan masuk (Pemasok) | Must | K2 | 3 |
| 18 | US-405 | E4 | Laporkan masalah | Should | K1, K2 | 5 |
| 19 | US-406 | E4 | Konfirmasi otomatis | Should | K2 | 3 |
| 20 | US-407 | E4 | Riwayat pesanan | Should | K3 | 2 |
| 21 | US-408 | E4 | Notifikasi status pesanan | Should | K3 | 3 |
| 22 | US-501 | E5 | Ajukan permintaan barang gratis | Must | K1, K2 | 5 |
| 23 | US-502 | E5 | Setujui atau tolak permintaan | Must | K2 | 8 |
| 24 | US-503 | E5 | Kontak terbuka setelah disetujui | Must | K2 | 2 |
| 25 | US-505 | E5 | Permintaan saya | Must | K2, K3 | 2 |
| 26 | US-504 | E5 | Notifikasi permintaan | Should | K3 | 2 |
