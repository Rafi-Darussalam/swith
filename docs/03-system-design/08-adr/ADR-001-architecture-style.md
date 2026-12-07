# ADR-001: Gaya Arsitektur Modular Monolith

- **Status:** `Proposed` (Draft — belum disetujui tim, masih dapat berubah)
- **Konteks:** Swith adalah web marketplace UMKM untuk lomba dengan waktu pengerjaan MVP 14 hari (deadline 17 Desember 2026) (`001-project-vision.md`, `003-project-scope.md`).
- **Pernyataan Masalah:** Bagaimana menyusun arsitektur aplikasi agar mendukung transaksi ACID lintas domain (stok, pesanan, permintaan gratis, notifikasi) sekaligus cepat dibangun dan mudah di-deploy dalam 14 hari?
- **Keputusan (Usulan):** Menggunakan **Modular Monolith** dalam satu repositori Next.js dengan pemisahan modul domain yang ketat (`auth`, `profile`, `listing`, `order`, `free-request`, `notification`, `storage`, `region`).
- **Alternatif yang Dipertimbangkan:**
  1. *Microservices:* Ditolak karena menambah kompleksitas deployment, *distributed transaction*, dan overhead koordinasi yang tidak dibenarkan skala MVP.
  2. *Monolith tanpa batas modul:* Ditolak karena berisiko mencampur logika state machine dan aturan otorisasi lintas epic.
- **Konsekuensi:** Transaksi atomik (`SR-046`, `SR-047`, `SR-061`, `SR-401-04`) sederhana dalam satu transaksi SQL; deployment cukup satu aplikasi utama; batas modul tetap memudahkan ekstraksi layanan di masa depan.
- **Persyaratan Terkait:** `001-project-vision.md`, `SR-046`, `SR-047`, `SR-061`, `SR-401-04`.
