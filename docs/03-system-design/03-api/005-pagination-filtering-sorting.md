# Pagination, Filtering, and Sorting

**Nama project:** Swith  
**Status:** Accepted  
**Dokumen terkait:** [002-api-endpoints.md](./002-api-endpoints.md), [03-api/003-request-response-contracts.md](./003-request-response-contracts.md), [02-database/004-indexing-and-performance.md](../02-database/004-indexing-and-performance.md), [08-adr/ADR-019-cursor-pagination-for-public-listings.md](../08-adr/ADR-019-cursor-pagination-for-public-listings.md)

---

## 1. Cursor Pagination Katalog Publik (`US-301`, `US-304`, `ADR-019`)

Strategi cursor hanya berlaku untuk `GET /api/v1/listings`. Ini tidak mengubah kontrak pagination resource lain.

- Request pertama: `GET /api/v1/listings?limit=20` tanpa `cursor`.
- Request lanjutan: kirim `cursor` opaque bertanda tangan HMAC-SHA256 dari `meta.nextCursor` sebelumnya.
- `limit`: integer `1..30`, default `20`.
- Parameter `page` legacy dan parameter query yang tidak dikenal ditolak sebagai `400 VALIDATION_ERROR`; endpoint tidak menyediakan fallback offset.
- Urutan deterministik: `created_at DESC, id DESC`.
- Posisi cursor meliputi timestamp dan ID. Timestamp mempertahankan presisi mikrodetik PostgreSQL dalam representasi UTC enam digit.
- Kondisi seek untuk urutan descending: `created_at < cursor.createdAt` atau `created_at = cursor.createdAt AND id < cursor.id`.
- Cursor memiliki versi, fingerprint SHA-256 atas filter/sorting yang dinormalisasi, dan signature HMAC-SHA256 menggunakan `BETTER_AUTH_SECRET` server. Signature diverifikasi dengan perbandingan constant-time. Cursor rusak, dimanipulasi, versi tidak didukung, atau dipakai dengan filter berbeda ditolak sebagai `400 VALIDATION_ERROR`.
- Query mengambil `limit + 1`; baris ekstra hanya digunakan untuk menentukan `hasNextPage`. Response hanya memuat maksimal `limit` listing, dan cursor berikutnya dibuat dari record terakhir yang dikembalikan.
- `hasNextPage: false` selalu disertai `nextCursor: null`. Tidak diperlukan `count()`, `total`, atau `totalPages` untuk katalog scroll.
- Filter status aktif, pencarian, kategori, tipe, regency, dan district diterapkan bersama kondisi cursor. Pencarian title/description tetap merupakan kondisi `OR` di dalam predikat gabungan.

### Perilaku saat data berubah

- Listing yang berubah menjadi nonaktif setelah batch pertama dikecualikan oleh query batch berikutnya.
- Listing baru yang dibuat setelah pengguna mulai scroll memiliki posisi lebih baru dari cursor yang sedang dipakai dan umumnya tidak masuk ke rangkaian batch yang sedang berjalan.
- Refresh katalog memulai query dengan cursor awal `null` dan dapat menampilkan perubahan terbaru.
- Cursor tidak menjamin snapshot transaksi lintas seluruh sesi scroll; kontrak ini menjamin urutan deterministik dan tidak mengandalkan offset.

## 2. Strategi Pagination Resource Lain

Pagination tidak ditetapkan secara global. Pertahankan kontrak existing setiap resource hingga ada keputusan tersendiri.

| Resource | Strategi | Ketentuan yang dipertahankan |
| --- | --- | --- |
| Katalog publik `GET /api/v1/listings` | Cursor | `cursor`, `limit`, `hasNextPage`, `nextCursor`; `ADR-019`. |
| Notifikasi `GET /api/v1/notifications` | Page/limit | `page` default 1 dan `limit` 1..30 default 20; response metadata total mengikuti kontrak notifikasi. |
| Riwayat pesanan | Sesuai pembacaan Domain Service yang ada | Tidak diubah oleh ADR-019. |
| Permintaan gratis dan daftar resource lain | Sesuai kontrak masing-masing | Jangan mengubahnya hanya karena katalog menggunakan cursor. |

## 3. Filtering & Pencarian Katalog (`US-304`, `SR-028`, `SR-063`)

Parameter yang diizinkan pada `GET /api/v1/listings`:

- `q`: pencarian pada `title` dan `description`, trimmed, maksimum 100 karakter, menggunakan query terparameterisasi.
- `category`: daftar putih `bahan_sisa_produksi` | `barang_berlebih` | `barang_bekas_layak_pakai`.
- `type`: daftar putih `paid` | `free`. UI yang memilih kedua tipe menghilangkan parameter ini; endpoint menerima satu tipe saja.
- `regencyId`, `districtId`: divalidasi terhadap master wilayah aktif; district harus sesuai dengan regency bila regency dipilih.
- `sort`: saat ini hanya `newest`.
- Seluruh filter yang diterapkan harus dikirim kembali pada setiap request cursor. Fingerprint cursor memastikan konteks filter tidak berubah.
- **Invarian Wajib (`SR-062`, `SR-063`):** Seluruh query katalog publik memaksa predikat `status = 'active'`; barang `closed` atau `out_of_stock` tidak pernah muncul.

## 4. Aturan Sorting Default

| Daftar | Mekanisme Baca | Urutan Default | Rujukan |
| --- | --- | --- | --- |
| Katalog publik | RSC initial read + `GET /api/v1/listings` untuk batch lanjutan | `created_at DESC, id DESC` | `US-301`, `ADR-019` |
| Riwayat pesanan Peminta | RSC (Domain Service) | `created_at DESC` (terbaru) | `US-407` |
| Permintaan saya | RSC `/free-requests` (Domain Service) | `created_at DESC, id DESC` (terbaru, tie-breaker deterministik) | `US-505` |
| Antrean verifikasi Admin | RSC (Domain Service) | `created_at ASC` (terlama dulu) | `US-104` |
| Permintaan gratis masuk Pemasok | RSC (Domain Service) | `created_at ASC` (terlama dulu) | `US-502` |
