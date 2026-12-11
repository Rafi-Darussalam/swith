# ADR-001: Gaya Arsitektur Modular Monolith

- **Status:** `Accepted`
- **Tanggal diterima:** 9 Desember 2026
- **Konteks:** Swith adalah web marketplace UMKM untuk lomba dengan waktu pengerjaan MVP 14 hari (deadline 17 Desember 2026) (`001-project-vision.md`, `003-project-scope.md`).
- **Pernyataan Masalah:** Bagaimana menyusun arsitektur aplikasi agar mendukung transaksi ACID lintas domain (stok, pesanan, permintaan gratis, notifikasi) sekaligus cepat dibangun dan mudah di-deploy dalam 14 hari?
- **Keputusan:** Menggunakan **Modular Monolith** dalam satu repositori Next.js dengan pemisahan modul domain yang ketat. Modul:
  - `auth`: registrasi, login, sesi.
  - `profile`: profil Pemasok dan Peminta.
  - `listing`: postingan barang dan pemilik tunggal data stok.
  - `order`: pesanan berbayar.
  - `free-request`: permintaan barang gratis.
  - `notification`: notifikasi di dalam aplikasi.
  - `storage`: penyimpanan dan penyajian berkas.
  - `region`: daftar wilayah.
- **Aturan Batas Modul:**
  1. Setiap modul hanya dipakai lewat satu pintu masuk (file `index`). Modul lain tidak boleh memakai bagian dalamnya.
  2. Modul tidak boleh mengakses tabel milik modul lain secara langsung.
  3. Stok hanya diubah lewat fungsi milik `listing`. `order` dan `free-request` memanggil fungsi itu di dalam satu transaksi database yang sama dengan perubahan status.
  4. Aturan ini dicek dengan aturan lint.
- **Alternatif yang Dipertimbangkan:**
  1. _Microservices:_ Ditolak karena menambah kompleksitas deployment, _distributed transaction_, dan overhead koordinasi yang tidak dibenarkan skala MVP.
  2. _Monolith tanpa batas modul:_ Ditolak karena berisiko mencampur logika state machine dan aturan otorisasi lintas epic.
- **Konsekuensi:** Transaksi atomik (`SR-046`, `SR-047`, `SR-061`, `SR-401-04`) sederhana dalam satu transaksi SQL. Deployment cukup satu aplikasi utama.
- **Catatan:** Batas modul yang jelas tidak menutup kemungkinan memisahkan layanan di masa depan. Ini bukan bagian dari scope MVP dan bukan dasar keputusan ini.
- **Keputusan di ADR Lain:** Pilihan database, versi Next.js, integrasi penyedia pembayaran (escrow), mekanisme tugas terjadwal, dan logging ditetapkan di ADR terpisah.
- **Persyaratan Terkait:** `001-project-vision.md`, `003-project-scope.md`, `SR-043`, `SR-046`, `SR-047`, `SR-053`, `SR-061`, `SR-401-04`.
