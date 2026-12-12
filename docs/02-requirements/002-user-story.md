# User Story

**Nama project:** Swith  
**Status:** Dikonfirmasi  
**Dokumen terkait:** `001-product-backlog.md`, `003-acceptance-criteria.md`, `project-scope.md`

Status story: To Do, In Progress, Done. Semua story awalnya **To Do**.

---

## Epic E1: Akun & Verifikasi

### US-101: Registrasi

- **As a:** Pengguna baru
- **I want:** Mendaftar dan memilih peran Pemasok atau Peminta
- **So that:** Dapat memakai platform
- **Priority:** Must
- **Status:** To Do

### US-102: Login dan logout

- **As a:** Pengguna
- **I want:** Masuk dan keluar dari akun
- **So that:** Data saya aman
- **Priority:** Must
- **Status:** To Do

### US-103: Profil usaha

- **As a:** Pengguna
- **I want:** Mengisi profil saya
- **So that:** Pemasok dapat diverifikasi Admin dan Peminta dikenali Pemasok
- **Priority:** Must
- **Status:** To Do

### US-104: Verifikasi oleh Admin

- **As a:** Admin
- **I want:** Menyetujui atau menolak Pemasok
- **So that:** Hanya Pemasok yang jelas identitasnya yang dapat memposting barang dan menerima dana
- **Priority:** Must
- **Status:** To Do

### US-105: Edit profil

- **As a:** Pengguna
- **I want:** Mengubah data profil saya
- **So that:** Informasi usaha tetap akurat
- **Priority:** Should
- **Status:** To Do

---

## Epic E2: Pengelolaan Barang

### US-201: Posting barang

- **As a:** Pemasok terverifikasi
- **I want:** Memposting barang
- **So that:** Peminta dapat menemukannya
- **Priority:** Must
- **Status:** To Do

### US-202: Daftar postingan saya

- **As a:** Pemasok
- **I want:** Melihat semua postingan saya
- **So that:** Saya dapat mengelolanya
- **Priority:** Must
- **Status:** To Do

### US-203: Edit postingan

- **As a:** Pemasok
- **I want:** Mengubah postingan
- **So that:** Informasinya tetap benar
- **Priority:** Must
- **Status:** To Do

### US-204: Tutup postingan

- **As a:** Pemasok
- **I want:** Menutup postingan
- **So that:** Barang yang tidak tersedia lagi tidak dipesan
- **Priority:** Must
- **Status:** To Do

---

## Epic E3: Pencarian & Penemuan

### US-301: Daftar barang publik

- **As a:** Pengunjung
- **I want:** Melihat daftar barang tanpa login
- **So that:** Saya dapat menilai manfaat platform sebelum mendaftar
- **Priority:** Must
- **Status:** To Do

### US-302: Detail barang

- **As a:** Pengunjung
- **I want:** Melihat detail barang
- **So that:** Saya bisa memutuskan memesan atau meminta
- **Priority:** Must
- **Status:** To Do

### US-303: Lencana terverifikasi

- **As a:** Pengunjung
- **I want:** Melihat tanda pemasok terverifikasi
- **So that:** Saya lebih percaya pada barang yang ditawarkan
- **Priority:** Must
- **Status:** To Do

### US-304: Pencarian dan filter

- **As a:** Pengunjung
- **I want:** Mencari dan memfilter barang
- **So that:** Saya cepat menemukan yang sesuai kebutuhan
- **Priority:** Must
- **Status:** To Do

---

## Epic E4: Transaksi Berbayar (Escrow)

**Status pesanan:** Menunggu pembayaran → Dibayar (dana tertahan) → Selesai (dana dilepas). Cabang: **Dibatalkan** (hanya sebelum dibayar atau pembayaran kedaluwarsa) dan **Dilaporkan** (diputuskan Admin).

### US-401: Membuat pesanan

- **As a:** Peminta dengan profil lengkap
- **I want:** Memesan barang berbayar sejumlah tertentu
- **So that:** Barang itu tersedia untuk saya
- **Priority:** Must
- **Status:** To Do

### US-402: Pembayaran escrow (sandbox)

- **As a:** Peminta
- **I want:** Membayar lewat platform
- **So that:** Uang saya aman sampai barang diterima
- **Priority:** Must
- **Status:** To Do

### US-403: Konfirmasi barang diterima

- **As a:** Peminta
- **I want:** Mengonfirmasi barang sudah diterima
- **So that:** Dana dilepas ke Pemasok
- **Priority:** Must
- **Status:** To Do

### US-404: Pesanan masuk (Pemasok)

- **As a:** Pemasok
- **I want:** Melihat pesanan masuk
- **So that:** Saya dapat menyiapkan barang
- **Priority:** Must
- **Status:** To Do

### US-405: Laporkan masalah

- **As a:** Peminta
- **I want:** Melaporkan barang yang tidak sesuai deskripsi
- **So that:** Dana saya tidak dilepas begitu saja
- **Priority:** Should
- **Status:** To Do

### US-406: Konfirmasi otomatis

- **As a:** Pemasok
- **I want:** Dana dilepas otomatis bila Peminta tidak merespons
- **So that:** Dana saya tidak tertahan selamanya
- **Priority:** Should
- **Status:** To Do

### US-407: Riwayat pesanan

- **As a:** Peminta
- **I want:** Melihat riwayat pesanan saya
- **So that:** Saya dapat melacak transaksi
- **Priority:** Should
- **Status:** To Do

### US-408: Notifikasi status pesanan

- **As a:** Pengguna
- **I want:** Diberi tahu saat ada pesanan atau perubahan status
- **So that:** Saya tidak ketinggalan
- **Priority:** Should
- **Status:** To Do

---

## Epic E5: Barang Gratis

**Status permintaan:** Menunggu → Disetujui. Cabang: **Ditolak** (oleh Pemasok, atau otomatis saat postingan ditutup), **Dibatalkan** (oleh Peminta, hanya saat Menunggu), **Kedaluwarsa** (tidak diputuskan dalam batas waktu), dan **Dibatalkan Pemasok** (persetujuan dibatalkan, stok kembali). Tidak ada status "Selesai", karena pengambilan barang diatur di luar platform.

**Transisi yang sah:** Menunggu → Disetujui, Ditolak, Dibatalkan, atau Kedaluwarsa. Disetujui → Dibatalkan Pemasok. Status lain bersifat akhir.

### US-501: Ajukan permintaan barang gratis

- **As a:** Peminta dengan profil lengkap
- **I want:** Meminta barang gratis
- **So that:** Pemasok tahu saya membutuhkannya
- **Priority:** Must
- **Status:** To Do

### US-502: Setujui atau tolak permintaan

- **As a:** Pemasok
- **I want:** Menyetujui atau menolak permintaan, dan membatalkan persetujuan bila barang tidak jadi diambil
- **So that:** Barang gratis sampai ke pihak yang tepat
- **Priority:** Must
- **Status:** To Do

### US-503: Kontak terbuka setelah disetujui

- **As a:** Pemasok dan Peminta pada permintaan yang disetujui
- **I want:** Saling mendapat kontak
- **So that:** Kami bisa mengatur pengambilan barang
- **Priority:** Must
- **Status:** To Do

### US-504: Notifikasi permintaan

- **As a:** Pengguna
- **I want:** Diberi tahu soal permintaan barang gratis
- **So that:** Prosesnya tidak tertunda
- **Priority:** Should
- **Status:** To Do

### US-505: Permintaan saya

- **As a:** Peminta
- **I want:** Melihat dan membatalkan permintaan barang gratis saya
- **So that:** Saya tahu statusnya dan tidak menahan jatah permintaan bila tidak jadi
- **Priority:** Must
- **Status:** To Do
