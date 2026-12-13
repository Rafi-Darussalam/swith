# ADR-010: Usulan Master Data Wilayah Kota Bandung (Tahap Demo Lomba)

- **Status:** `Accepted`
- **Konteks:** Daftar Kota/Kabupaten dan Kecamatan dipakai sebagai daftar putih terpusat di profil (`US-103`), postingan barang (`US-201`), dan filter katalog (`US-304`, `SR-028`, `SR-063`).
- **Pernyataan Masalah:** Wilayah administratif mana yang di-seed pada tahap demo lomba?
- **Keputusan:** Untuk tahap demo lomba, dataset statis resmi Kemendagri/BPS yang di-seed ke tabel `regencies` dan `districts` difokuskan pada **Kota Bandung** saja (30 kecamatan). Struktur relasional `regencies` → `districts` tetap dipertahankan agar penambahan wilayah Bandung Raya (Kab. Bandung, Kab. Bandung Barat, Kota Cimahi, Kab. Sumedang) cukup berupa penambahan data seed tanpa migrasi skema.
- **Alternatif yang Dipertimbangkan:** _Bandung Raya (5 wilayah)_ atau _Bandung Inti (4 wilayah)_ — cakupan lebih luas sesuai frase "Bandung dan sekitarnya" di `003-project-scope.md`, namun memperpanjang daftar filter dan seed data untuk demo lomba 14 hari.
- **Konsekuensi:** Keputusan cakupan demo dikunci pada Kota Bandung saja; perluasan Bandung Raya menjadi penambahan data seed berikutnya tanpa perubahan skema.
- **Persyaratan Terkait:** `003-project-scope.md`, `US-103`, `US-201`, `US-304`, `SR-028`, `SR-063`.
