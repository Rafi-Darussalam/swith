# Pagination, Filtering, and Sorting

**Nama project:** Swith  
**Status:** Draft (Belum Disetujui Tim — angka batas masih `Proposed` di [ADR-006](../08-adr/ADR-006-business-limits-and-listing-locks.md))  
**Dokumen terkait:** [002-api-endpoints.md](./002-api-endpoints.md), [02-database/004-indexing-and-performance.md](../02-database/004-indexing-and-performance.md)

---

## 1. Pagination (`US-407`, `SR-407-01`)

- Parameter query: `page` (bilangan bulat `>= 1`, default `1`) dan `limit` (bilangan bulat `1..30`, default `20`).
- Validasi ketat di server: `page <= 0`, `limit > 30`, atau nilai non-integer ditolak `400 Bad Request` (atau dibatasi maksimal `30`).
- Jika `page > totalPages`, server mengembalikan `data: []` dengan `200 OK` tanpa error (`US-407`).

## 2. Filtering & Pencarian Katalog (`US-304`, `SR-028`, `SR-063`)

Parameter yang diizinkan pada `GET /api/v1/listings` (parameter lain diabaikan/ditolak secara aman):

- `q`: kata kunci pencarian pada `title` dan `description` (teks biasa, trimmed, maks 100 karakter, diproses via _parameterized query_).
- `category`: daftar putih `bahan_sisa_produksi` | `barang_berlebih` | `barang_bekas_layak_pakai`.
- `type`: daftar putih `paid` | `free`.
- `regencyId`, `districtId`: divalidasi terhadap tabel master wilayah (`SR-028`).
- **Invarian Wajib (`SR-062`, `SR-063`):** Seluruh query publik selalu memaksa predikat `status = 'active'` sehingga barang `closed` atau `out_of_stock` tidak pernah muncul di hasil pencarian.

## 3. Aturan Sorting Default

| Daftar | Mekanisme Baca | Urutan Default | Rujukan |
| --- | --- | --- | --- |
| Katalog publik | RSC `/listings` & `GET /api/v1/listings` (TanStack Query) | `created_at DESC` (terbaru) | `US-301` |
| Riwayat pesanan Peminta | RSC `/orders` (Domain Service) | `created_at DESC` (terbaru) | `US-407` |
| Permintaan saya | RSC `/free-requests` (Domain Service) | `created_at DESC` (terbaru) | `US-505` |
| Antrean verifikasi Admin | RSC `/admin/verifications` (Domain Service) | `created_at ASC` (terlama dulu) | `US-104` |
| Permintaan gratis masuk Pemasok | RSC `/supplier/listings/[id]/requests` (Domain Service) | `created_at ASC` (terlama dulu) | `US-502` |
