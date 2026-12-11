# ADR-006: Usulan Angka Batas Bisnis, Foto Barang E2, & Penguncian Field E4

- **Status:** `Proposed` (Draft — belum disetujui tim, masih dapat berubah)
- **Konteks:** Sejumlah angka batas placeholder `[...]` pada `003-acceptance-criteria.md` serta aturan jumlah foto barang E2 (`US-201`, `SR-059`) dan penguncian field barang E4 (selaras `SR-057`) perlu disepakati tim sebelum implementasi.
- **Pernyataan Masalah:** Nilai batas apa yang diusulkan sebagai konstanta konfigurasi di server?
- **Keputusan (Usulan):** Mengusulkan nilai berikut pada modul konfigurasi server (masih dapat disesuaikan tim):

| Parameter | Rujukan | Nilai Usulan |
| --- | --- | --- |
| Login gagal maksimal / jendela | `US-102`, `SR-001` | `5` kali / `15` menit per IP |
| Registrasi maksimal / jendela | `US-101`, `SR-016` | `5` kali / `15` menit per IP |
| Masa sesi tidak aktif (_idle_) | `US-102`, `SR-006` | `7` hari (`updateAge: 1` hari) |
| Berkas verifikasi Pemasok | `US-103`, `SR-025`, `SR-031` | 1–3 berkas, **JPG/PNG/PDF**, maks `4 MB` (usulan Vercel), laju `10` / `10` menit |
| Foto barang publik (`US-201`) | `US-201`, `US-203`, `SR-059` | 1–5 foto per postingan, **JPG atau PNG saja** (sesuai `SR-059`), maks `4 MB` (usulan Vercel) |
| Laju edit profil / revisi | `US-105`, `SR-041` | `3` perubahan / `24` jam per akun |
| Pesanan `Menunggu pembayaran` maks/akun | `US-401`, `SR-043` | `3` pesanan (dan maks `1` per barang) |
| Kedaluwarsa pesanan belum dibayar | `US-402`, `SR-043` | `60` menit |
| Panjang alasan laporan masalah E4 | `US-405`, `SR-405-01` | `10`–`500` karakter |
| Durasi konfirmasi otomatis E4 | `US-406` | `7` hari sejak `paid_at` |
| Maksimal data per halaman riwayat pesanan | `US-407`, `SR-407-01` | `30` data per halaman |
| Batas permintaan barang gratis `Menunggu` | `US-501`, `SR-044` | `5` per Peminta, `20` per barang, `10` pengajuan / `10` menit |
| Jeda pengajuan ulang pasca batal (E5) | `US-501`, `SR-044` | `10` menit |
| Kedaluwarsa permintaan barang gratis | `US-501`, `SR-053` | `14` hari sejak `created_at` (UTC) |
| Batas atas jumlah pesanan/stok | `SR-049`, `SR-058` | `1` sampai `1.000.000` (`INTEGER`) |

- **Usulan Penguncian Field Barang pada E4 (selaras `SR-057`):** Selama terdapat pesanan berbayar berstatus `pending_payment`, `paid`, atau `disputed` pada suatu barang, `listing_type` (`paid`/`free`) dan `unit` tidak dapat diubah di server; harga tetap boleh diubah karena pesanan berjalan sudah mengunci `unit_price_snapshot` (`SR-401-02`).
- **Konsekuensi:** Seluruh nilai ditempatkan sebagai konstanta terpusat sehingga mudah diubah saat tim menyepakati angka final.
- **Persyaratan Terkait:** `US-201`, `US-203`, `SR-001`, `SR-006`, `SR-016`, `SR-025`, `SR-031`, `SR-041`, `SR-043`, `SR-044`, `SR-049`, `SR-053`, `SR-057`–`SR-059`, `SR-405-01`, `SR-407-01`.
