# Access Control Matrix

**Nama project:** Swith  
**Status:** Draft (Belum Disetujui Tim — masih dapat berubah)  
**Dokumen terkait:** [002-authorization-and-rbac.md](./002-authorization-and-rbac.md), [03-api/002-api-endpoints.md](../03-api/002-api-endpoints.md)

---

## Matriks Kontrol Akses per Peran & Status Akun

| Resource / Aksi | Pengunjung | Pemasok (Belum Terverifikasi) | Pemasok (Terverifikasi) | Peminta (Profil Belum Lengkap) | Peminta (Profil Lengkap) | Admin |
| --- | :-: | :-: | :-: | :-: | :-: | :-: |
| Lihat & cari katalog barang publik (`US-301`–`304`, `SR-062`, `SR-063`) | Ya | Dialihkan ke status | Ya | Ya | Ya | Ya |
| Lihat status verifikasi & isi profil pertama (`US-103`) | Tidak | Ya (sendiri) | Ya (lihat profil) | Ya (lengkapi) | Ya (lihat profil) | Tidak (`SR-030`) |
| Edit profil / kirim revisi + re-auth (`US-105`, `SR-042`) | Tidak | Tidak (kirim ulang jika ditolak) | Ya (revisi ke Admin) | Tidak | Ya (langsung) | Tidak |
| Unggah berkas verifikasi (`SR-025`) | Tidak | Ya (belum/ditolak) | Ya (untuk revisi) | Tidak | Tidak | Tidak |
| Unduh berkas verifikasi (`SR-026`) | Tidak | Ya (sendiri) | Ya (sendiri) | Tidak | Tidak | Ya (semua) |
| Antrean verifikasi & keputusan Pemasok (`US-104`) | Tidak | Tidak | Tidak | Tidak | Tidak | Ya (`SR-032`) |
| Posting, baca, edit, tutup barang (`US-201`–`204`, `SR-060`) | Tidak | Tidak | Ya (milik sendiri) | Tidak | Tidak | Tidak |
| Buat pesanan berbayar (`US-401`) | Tidak | Tidak | Tidak | Diarahkan lengkapi | Ya | Tidak |
| Bayar, batal, konfirmasi terima, lapor masalah (`US-402`, `403`, `405`) | Tidak | Tidak | Tidak | Tidak | Ya (sendiri) | Tidak |
| Lihat pesanan masuk (`US-404`) | Tidak | Tidak | Ya (barang sendiri) | Tidak | Tidak | Tidak |
| Lihat riwayat pesanan (`US-407`) | Tidak | Tidak | Tidak | Ya (sendiri) | Ya (sendiri) | Tidak |
| Daftar & putus sengketa E4 (`US-405`) | Tidak | Tidak | Tidak | Tidak | Tidak | Ya (`SR-405-01`) |
| Ajukan permintaan barang gratis (`US-501`) | Tidak | Tidak | Tidak | Diarahkan lengkapi | Ya | Tidak |
| Lihat & batalkan permintaan gratis saya (`US-505`) | Tidak | Tidak | Tidak | Ya (sendiri) | Ya (sendiri) | Tidak |
| Lihat & putus permintaan gratis masuk (`US-502`) | Tidak | Tidak | Ya (barang sendiri) | Tidak | Tidak | **Tidak (`SR-048`)** |
| Buka kontak WhatsApp lawan transaksi (`US-404`, `US-503`) | Tidak | Tidak | Ya (`paid`..final / `approved`) | Tidak | Ya (`paid`..final / `approved`) | Tidak |
| Baca & tandai notifikasi (`US-408`, `US-504`) | Tidak | Ya (sendiri) | Ya (sendiri) | Ya (sendiri) | Ya (sendiri) | Ya (sendiri) |
