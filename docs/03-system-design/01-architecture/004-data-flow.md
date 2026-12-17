# Data Flow

**Nama project:** Swith  
**Status:** Accepted  
**Dokumen terkait:** [003-component-architecture.md](./003-component-architecture.md), [09-frontend/002-data-fetching-and-state-management.md](../09-frontend/002-data-fetching-and-state-management.md), [06-business-workflows/003-paid-order-and-escrow.md](../06-business-workflows/003-paid-order-and-escrow.md)

---

## 1. Pemisahan Aliran Data Publik vs Privat (`SR-027`, `SR-054`, `SR-062`)

```mermaid
flowchart LR
    subgraph PublicPath["Jalur Publik (Tanpa Sesi pada SSR)"]
        P1["RSC /listings"] --> P2["Domain Service: first batch<br/>cursor=null, limit=20"]
        P2 --> P3["HydrationBoundary<br/>dehydrate QueryClient"]
        P3 --> P4["Client useInfiniteQuery<br/>IntersectionObserver sentinel"]
        P4 --> P5["GET /api/v1/listings<br/>cursor + applied filters"]
        P5 --> P6["Domain Service: keyset query<br/>status='active', created_at DESC, id DESC"]
        P6 --> P7["Proyeksi Daftar Putih<br/>Tanpa WhatsApp, berkas, rekening, data privat"]
        P4 -. "next batch" .-> P5
    end

    subgraph PrivatePath["Jalur Terautentikasi (Cache-Control: no-store, private)"]
        A1["Server Action (Mutasi) /<br/>Selective GET RH (TanStack Query) + Session Cookie"] --> A2["Origin Check (mutasi) + DB Session Check"]
        A2 --> A3["Role + State Gate + Ownership Check"]
        A3 --> A4["Domain Service + Proyeksi Sesuai Peran & Status<br/>(Kontak hanya saat Dibayar/Disetujui)"]
    end
```

> **Catatan `SR-054` pada Halaman Publik:** RSC halaman katalog & detail barang publik tidak membaca sesi pengguna. Widget berbasis sesi (badge notifikasi, `my-request-status`) hanya mengambil data secara terpisah di sisi klien melalui TanStack Query + Route Handler `GET` terautentikasi (`Cache-Control: no-store, private`) — lihat [09-frontend/002-data-fetching-and-state-management.md](../09-frontend/002-data-fetching-and-state-management.md) dan [ADR-019](../08-adr/ADR-019-cursor-pagination-for-public-listings.md).

## 2. Aliran Data Snapshot vs Referensi Aktif (`SR-040`, `SR-045`, `SR-401-02`)

| Jenis Data | Pola Aliran | Alasan |
| --- | --- | --- |
| **Profil Pemasok di Katalog & Kontak** | Dibaca live melalui `supplier_profiles.active_submission_id` (`SR-040`). | Revisi menunggu Admin tidak bocor ke publik; begitu disetujui Admin, nilai baru langsung berlaku tanpa login ulang (`SR-034`). |
| **Data Peminta pada Pesanan & Permintaan Gratis** | Disalin (_snapshot_) ke `orders` / `free_requests` saat dibuat (`SR-045`). | Peminta tidak diverifikasi Admin; perubahan profil Peminta sesudahnya tidak mengubah data pada transaksi berjalan. |
| **Harga, Nama, & Satuan Barang pada Transaksi** | Disalin (_snapshot_) ke `orders` (`unit_price_snapshot`, `total_amount`, `title`, `unit`) dan `free_requests` (`title`, `unit`) saat dibuat (`SR-401-02`, `US-203`). | Edit postingan oleh Pemasok tidak mengubah nilai pesanan atau permintaan yang sudah berjalan. |

## 3. Aliran Berkas Verifikasi vs Foto Barang (`SR-025`, `SR-026`, `SR-059`)

1. **Berkas Verifikasi Pemasok (Privat — JPG/PNG/PDF):** Browser → Route Handler (`POST /api/v1/files/verification`) → cek ukuran & _magic bytes_ → tulis key UUID ke **Private Bucket** → simpan metadata di `verification_files`. Unduhan selalu melewati `GET /api/v1/files/verification/{fileId}` (cek pemilik/Admin + `Content-Disposition: attachment`).
2. **Foto Barang (Publik — JPG/PNG saja per `SR-059`):** Browser → Route Handler (`POST /api/v1/files/listing-photos`) → cek status Pemasok terverifikasi (`SR-060`), ukuran, & _magic bytes_ JPG/PNG → tulis key UUID ke **Public Bucket** → disajikan sebagai gambar statis (bukan konten aktif).
