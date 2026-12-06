# Data Flow

**Nama project:** Swith  
**Status:** Draft (Belum Disetujui Tim — masih dapat berubah)  
**Dokumen terkait:** [003-component-architecture.md](./003-component-architecture.md), [06-business-workflows/003-paid-order-and-escrow.md](../06-business-workflows/003-paid-order-and-escrow.md)

---

## 1. Pemisahan Aliran Data Publik vs Privat (`SR-027`, `SR-054`, `SR-062`)

```mermaid
flowchart LR
    subgraph PublicPath["Jalur Publik (Cacheable, Tanpa Sesi)"]
        P1["GET /api/v1/listings<br/>GET /api/v1/listings/{id}"] --> P2["Query hanya status='active'<br/>Join active_submission_id Pemasok"]
        P2 --> P3["Proyeksi Daftar Putih<br/>(Tanpa WhatsApp, berkas, rekening, jumlah permintaan)"]
    end

    subgraph PrivatePath["Jalur Terautentikasi (Cache-Control: no-store, private)"]
        A1["Request + Session Cookie"] --> A2["Origin Check (mutasi) + DB Session Check"]
        A2 --> A3["Role + State Gate + Ownership Check"]
        A3 --> A4["Proyeksi Sesuai Peran & Status<br/>(Kontak hanya saat Dibayar/Disetujui)"]
    end
```

## 2. Aliran Data Snapshot vs Referensi Aktif (`SR-040`, `SR-045`, `SR-401-02`)

| Jenis Data | Pola Aliran | Alasan |
|---|---|---|
| **Profil Pemasok di Katalog & Kontak** | Dibaca live melalui `supplier_profiles.active_submission_id` (`SR-040`). | Revisi menunggu Admin tidak bocor ke publik; begitu disetujui Admin, nilai baru langsung berlaku tanpa login ulang (`SR-034`). |
| **Data Peminta pada Pesanan & Permintaan Gratis** | Disalin (*snapshot*) ke `orders` / `free_requests` saat dibuat (`SR-045`). | Peminta tidak diverifikasi Admin; perubahan profil Peminta sesudahnya tidak mengubah data pada transaksi berjalan. |
| **Harga, Nama, & Satuan Barang pada Transaksi** | Disalin (*snapshot*) ke `orders` (`unit_price_snapshot`, `total_amount`, `title`, `unit`) dan `free_requests` (`title`, `unit`) saat dibuat (`SR-401-02`, `US-203`). | Edit postingan oleh Pemasok tidak mengubah nilai pesanan atau permintaan yang sudah berjalan. |

## 3. Aliran Berkas Verifikasi vs Foto Barang (`SR-025`, `SR-026`, `SR-059`)

1. **Berkas Verifikasi Pemasok (Privat — JPG/PNG/PDF):** Browser → Route Handler (`POST /api/v1/files/verification`) → cek ukuran & *magic bytes* → tulis key UUID ke **Private Bucket** → simpan metadata di `verification_files`. Unduhan selalu melewati `GET /api/v1/files/verification/{fileId}` (cek pemilik/Admin + `Content-Disposition: attachment`).
2. **Foto Barang (Publik — JPG/PNG saja per `SR-059`):** Browser → Route Handler (`POST /api/v1/files/listing-photos`) → cek status Pemasok terverifikasi (`SR-060`), ukuran, & *magic bytes* JPG/PNG → tulis key UUID ke **Public Bucket** → disajikan sebagai gambar statis (bukan konten aktif).
