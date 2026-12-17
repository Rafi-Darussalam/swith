# Workflow: Listing Management and Public Discovery (Epic E2 & E3)

**Nama project:** Swith  
**Status:** Accepted  
**Story & SR:** `US-201`–`US-204`, `US-301`–`US-304`, `SR-027`, `SR-046`, `SR-047`, `SR-057`–`SR-063`

---

## 1. State Machine Status Barang (`SR-061`)

```mermaid
stateDiagram-v2
    [*] --> active: Pemasok terverifikasi posting (stok > 0, US-201)
    active --> out_of_stock: Stok menjadi 0 (pesanan E4 / approve E5)
    out_of_stock --> active: Stok kembali > 0 (batal pesanan / batal approve / edit stok)
    active --> closed: Pemasok menutup postingan (US-204)
    out_of_stock --> closed: Pemasok menutup postingan (US-204)
    closed --> closed: Pengembalian stok tidak mengaktifkan kembali (SR-061)
```

## 2. Aturan Alur Pengelolaan Barang

1. **Posting (`US-201`):** Hanya Pemasok berstatus `verified` di DB (`SR-060`). Semua field divalidasi di server (`SR-058`). Minimal 1 foto **JPG/PNG** tervalidasi _magic bytes_ (`SR-059`).
2. **Edit (`US-203`):**
   - Cek kepemilikan berbasis sesi (`SR-060`).
   - `listing_type` (`paid`/`free`) dan `unit` terkunci bila ada permintaan gratis `pending`/`approved` (`SR-057`) atau pesanan berbayar aktif (`ADR-006`).
   - Edit stok memakai _optimistic lock_ `version`; bila stok sudah berubah sejak formulir dimuat, server menolak (`409 STALE_VERSION`) agar formulir memuat ulang stok terbaru (`SR-047`).
   - Penggantian foto melewati validasi `SR-059` yang sama.
3. **Tutup Postingan (`US-204`):** Dalam satu transaksi atomik (`SR-046`, `SR-061`), status menjadi `closed`, postingan hilang dari katalog publik (`SR-062`), dan seluruh permintaan gratis berstatus `pending` otomatis berubah menjadi `rejected` dengan alasan sistem.
4. **Katalog & Pencarian Publik (`US-301`–`US-304`):** Hanya menampilkan barang `status = 'active'` dengan field daftar putih (`SR-062`), profil aktif Pemasok (`SR-040`, `SR-027`), dan filter tervalidasi (`SR-063`). Katalog menggunakan cursor pagination dengan urutan `createdAt DESC, id DESC`, batch default 20/maksimum 30, serta lookahead `limit + 1` tanpa `count()` per scroll (`ADR-019`). Cursor mempertahankan presisi mikrodetik dan terikat pada filter/sort; initial batch dibaca melalui RSC dan batch berikutnya diambil dengan `useInfiniteQuery`.
