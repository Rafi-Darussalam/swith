# /listings — Functional UI Components & States

## 1. Scope

Dokumen ini mendefinisikan kebutuhan desain fungsional untuk katalog publik /listings pada Swith.

Fokus desain:
- Pencarian listing berdasarkan judul dan deskripsi.
- Filter kategori, tipe listing, kota/kabupaten, dan kecamatan.
- Penyajian hasil listing dan navigasi detail.
- Infinite scroll untuk mengambil batch hasil berikutnya.
- Penanganan loading, error, empty, retry, dan end-of-results.

**Di luar scope:** global navigation dan header, footer, dashboard pengguna, halaman detail listing, checkout dan transaksi, serta pengelolaan listing supplier.

## 2. Apa yang dimaksud dengan komponen?

Komponen adalah bagian antarmuka yang memiliki fungsi tertentu dan dapat dikenali sebagai satu kesatuan. Contohnya search input menerima kata kunci, category filter membatasi hasil, listing grid menyusun hasil, dan infinite-scroll sentinel memicu permintaan batch berikutnya saat area hasil mendekati viewport.

Komponen tidak harus selalu berupa satu file atau satu React component. Pembagian ini mengidentifikasi bagian UI yang perlu dirancang dan perilakunya.

## 3. Functional Components

| Komponen | Fungsi | Perilaku |
|---|---|---|
| Search input | Mencari listing berdasarkan judul atau deskripsi. | Menerima input, menyediakan aksi clear, dan menerapkan kata kunci setelah debounce sekitar 300 ms. |
| Category filter | Memfilter berdasarkan kategori barang. | Menggunakan nilai API bahan_sisa_produksi, barang_berlebih, atau barang_bekas_layak_pakai; UI menampilkan label Indonesia. |
| Listing type filter | Memfilter listing gratis atau berbayar. | Mendukung multi-select. Kedua tipe dipilih berarti filter tipe tidak dikirim. |
| City filter | Memfilter berdasarkan kota/kabupaten. | Opsi dimuat dari master wilayah; nilai API adalah ID wilayah. |
| District filter | Memfilter berdasarkan kecamatan. | Opsi mengikuti kota/kabupaten yang dipilih; nonaktif sebelum kota dipilih. |
| Reset filters | Menghapus filter yang diterapkan. | Mengembalikan kategori, tipe, kota, dan kecamatan ke kondisi awal. |
| Active filter indicator | Menunjukkan jumlah filter yang diterapkan. | Jumlah mencerminkan applied filters, bukan draft yang belum diterapkan. |
| Results heading | Menandai area hasil katalog. | Menampilkan judul katalog dan jumlah item yang sudah dimuat bila diperlukan; bukan total seluruh hasil. |
| Listing grid | Menyajikan kumpulan hasil listing. | Menggunakan layout responsif dan mempertahankan item yang sudah tampil saat batch berikutnya diminta. |
| Listing card | Menampilkan ringkasan satu listing. | Mengarah ke detail berdasarkan ID listing aktual. |
| Infinite-scroll sentinel | Menentukan kapan batch berikutnya perlu dimuat. | IntersectionObserver mengamati elemen setelah grid; tidak memicu request saat batch sedang dimuat atau hasil sudah habis. |
| Loading-more state | Memberi tahu pengguna bahwa batch tambahan sedang dimuat. | Muncul di bawah grid tanpa mengganti hasil yang sudah ada. |
| Load-more fallback | Menyediakan alternatif manual untuk infinite scroll. | Tombol **Muat lebih banyak** menjalankan aksi yang sama dengan sentinel. |
| End-of-results | Menunjukkan seluruh hasil yang tersedia telah ditampilkan. | Ditampilkan ketika API tidak memberikan nextCursor. |
| Mobile filter sheet | Menyediakan kontrol filter pada perangkat mobile. | Menyimpan draft pilihan; Apply menerapkan draft, Reset membersihkan draft, dan close tanpa Apply membatalkan perubahan sementara. |

### 3.1 Isi Listing Card

| Informasi | Fungsi |
|---|---|
| Main image | Memberikan gambaran visual barang; tampilkan placeholder bila foto tidak tersedia. |
| Listing name | Menunjukkan nama barang. |
| Category | Menunjukkan kategori barang menggunakan label Indonesia. |
| Listing type | Menunjukkan apakah barang gratis atau berbayar. |
| Price per unit | Menunjukkan harga per unit jika berbayar; tidak menampilkan nominal untuk barang gratis. |
| Availability / stock | Menunjukkan jumlah stok yang tersedia. |
| Location | Menunjukkan kota/kabupaten dan kecamatan. |
| Supplier verification | Menunjukkan badge supplier terverifikasi bila berlaku. |
| Detail action | Membuka halaman detail listing menggunakan ID aktual. |

Catatan: informasi kontak supplier tidak ditampilkan pada katalog publik. Data berasal dari API; desain tidak mengasumsikan jumlah total hasil karena kontrak cursor tidak mengembalikan total atau totalPages.

## 4. UI States

### 4.1 Data Fetching States

| State | Kondisi | Tampilan |
|---|---|---|
| Initial loading | Batch pertama sedang diminta dan belum ada data. | Skeleton pada area grid. |
| Success | Data batch tersedia. | Menampilkan listing grid. |
| Background refetch | Data sudah tersedia dan sedang diperbarui. | Grid tetap terlihat dengan indikator pembaruan subtle. |
| Initial error | Permintaan batch pertama gagal dan belum ada data. | Pesan error dan tombol retry. |
| Refetch error | Pembaruan gagal, tetapi data sebelumnya tersedia. | Data tetap terlihat dengan informasi kegagalan dan opsi retry. |

### 4.2 Search and Filter States

| State | Kondisi | Tampilan |
|---|---|---|
| Default | Tidak ada kata kunci atau filter aktif. | Menampilkan listing publik yang tersedia. |
| Search input | Pengguna sedang mengetik. | Input berubah langsung; hasil baru diterapkan setelah debounce. |
| Search applied | Kata kunci telah diterapkan. | Query katalog dimulai kembali dari cursor awal. |
| Filter applied | Filter diterapkan. | Query memakai ID wilayah atau enum API yang valid. |
| Combined search and filter | Kata kunci dan filter digunakan bersamaan. | Hasil mengikuti seluruh kriteria. |
| District disabled | Kota/kabupaten belum dipilih. | Kontrol kecamatan tidak dapat digunakan. |
| District enabled | Kota/kabupaten sudah dipilih. | Pengguna dapat memilih kecamatan milik wilayah tersebut. |
| Mobile draft modified | Pengguna mengubah pilihan pada sheet. | Draft terlihat di sheet; hasil katalog belum berubah. |
| Mobile draft applied | Pengguna menekan Apply. | Draft menjadi applied filters dan query baru dimulai dari awal. |
| Mobile draft discarded | Sheet ditutup tanpa Apply. | Applied filters tetap tidak berubah. |

### 4.3 Results States

| State | Kondisi | Tampilan |
|---|---|---|
| Results available | Terdapat listing yang dapat ditampilkan. | Menampilkan kumpulan listing yang telah dimuat. |
| Empty | Batch pertama berhasil, tidak ada listing, dan tidak ada filter/kata kunci aktif. | Pesan bahwa belum ada listing tersedia. |
| Filtered empty | Batch pertama berhasil, tetapi tidak ada hasil untuk kriteria aktif. | Pesan tidak ada hasil yang cocok dan opsi reset pencarian/filter. |

**Empty** berarti katalog tidak memiliki listing yang dapat ditampilkan. **Filtered empty** berarti tidak ada listing yang memenuhi kata kunci atau filter saat ini.

### 4.4 Infinite Scroll States

| State | Kondisi | Tampilan |
|---|---|---|
| Ready for next batch | API mengembalikan hasNextPage true dan tidak ada request aktif. | Sentinel berada setelah grid; tombol fallback tersedia. |
| Loading next batch | Request cursor berikutnya sedang berjalan. | Indikator di bawah grid; hasil lama tetap terlihat. |
| Next batch error | Request cursor berikutnya gagal. | Hasil lama tetap terlihat; sentinel tidak mengulang request otomatis. |
| Next batch retry | Pengguna menekan retry pada error batch lanjutan. | Request cursor yang sama dicoba kembali. |
| End of results | nextCursor null atau hasNextPage false. | Sentinel dan tombol load-more tidak ditampilkan; tampilkan indikasi akhir bila sesuai desain. |

Tidak ada kontrol pindah ke nomor halaman, Previous, atau Next page. Katalog menggunakan batch cursor berurutan sesuai [ADR-019](../docs/03-system-design/08-adr/ADR-019-cursor-pagination-for-public-listings.md).

### 4.5 Mobile Filter States

| State | Kondisi | Tampilan |
|---|---|---|
| Closed | Sheet tidak terbuka. | Kontrol pembuka filter dan jumlah applied filter terlihat. |
| Open | Pengguna membuka sheet. | Sheet menampilkan draft yang disalin dari applied filters saat dibuka. |
| Draft modified | Pengguna mengubah pilihan. | Kontrol menampilkan perubahan sementara. |
| Applied | Pengguna menekan Apply. | Draft diterapkan, sheet ditutup, dan katalog memulai query filter baru. |
| Reset draft | Pengguna menekan Reset. | Pilihan draft dikosongkan; perubahan menjadi applied setelah Apply. |
| Discarded | Pengguna menutup sheet tanpa Apply. | Applied filters tetap seperti sebelum sheet dibuka. |

## 5. Interaksi Antar-Komponen

| Aksi pengguna / sistem | Dampak |
|---|---|
| Memasukkan kata kunci | Input berubah langsung; query mengikuti nilai yang sudah di-debounce. |
| Memilih kategori | Applied query menggunakan enum kategori API. |
| Memilih satu tipe listing | Query mengirim type=paid atau type=free. |
| Memilih kedua tipe atau tidak memilih tipe | Parameter type dihilangkan. |
| Memilih kota/kabupaten | Query memakai ID regency dan pilihan kecamatan di-reset. |
| Memilih kecamatan | Query memakai ID district dari regency yang dipilih. |
| Mengubah kota/kabupaten | District sebelumnya dibersihkan. |
| Reset filters desktop | Seluruh applied filters dikembalikan ke kondisi awal. |
| Mengubah draft filter mobile | Hasil katalog tidak berubah sampai Apply ditekan. |
| Menutup mobile filter sheet tanpa Apply | Draft dibuang dan applied filters tetap. |
| Sentinel masuk area observer | Sistem meminta cursor berikutnya jika tersedia dan tidak sedang fetch. |
| Menekan Muat lebih banyak | Sistem meminta cursor berikutnya secara manual. |
| Request batch lanjutan gagal | Item lama tetap terlihat dan pengguna mendapat opsi retry. |
| API mengembalikan nextCursor null | Sistem berhenti meminta batch baru. |
| Memilih listing | Pengguna diarahkan ke halaman detail berdasarkan ID aktual. |

## 6. Prioritas Desain

| Prioritas | Bagian | Alasan |
|---|---|---|
| 1 | Search input | Fungsi utama pencarian katalog. |
| 2 | Filter controls | Fungsi utama penyaringan hasil. |
| 3 | Listing card | Informasi utama untuk mengevaluasi barang. |
| 4 | Results grid | Menyajikan hasil pencarian secara responsif. |
| 5 | Infinite-scroll loading, error, dan end states | Membuat pemuatan batch lanjutan dapat dipahami dan dipulihkan. |
| 6 | Mobile filter sheet | Menyediakan penerapan draft filter pada layar kecil. |
| 7 | Initial loading, empty, dan initial error | Menangani kondisi selain keberhasilan normal. |

### Frame desain minimum

1. Desktop — katalog dengan hasil.
2. Mobile — katalog dengan hasil.
3. Mobile — filter terbuka dan draft diubah.
4. Mobile — filtered empty.
5. Mobile — initial loading.
6. Mobile — initial error.
7. Mobile — empty.
8. Desktop/mobile — loading next batch.
9. Desktop/mobile — next batch error dan retry.
10. Desktop/mobile — end-of-results.

## 7. Sumber dan Verifikasi

### Sumber kebutuhan produk

**Swith — Frontend Plan:**

[docs/04-development/plan-frontend-all-user-stories.md](https://github.com/Rafi-Darussalam/swith/blob/docs/plan-frontend-all-user-stories/docs/04-development/plan-frontend-all-user-stories.md)

Dokumen rencana frontend berada pada branch docs/plan-frontend-all-user-stories, bukan branch fitur ini. Gunakan user story katalog (US-301 dan US-304) untuk memverifikasi fungsi katalog publik, pencarian/filter, informasi hasil, dan akses guest. Referensi kebutuhan produk tersebut tidak diedit dari branch ini.

### Status asal kebutuhan

| Elemen | Status |
|---|---|
| Search | Kebutuhan produk |
| Category filter | Kebutuhan produk |
| Listing type filter | Kebutuhan produk |
| City dan district filter | Kebutuhan produk |
| Results list/grid dan informasi listing | Kebutuhan produk |
| Infinite scroll / cursor API | Keputusan implementasi katalog (ADR-019), bukan perubahan user story |
| Loading, empty, dan error states | Rekomendasi kelengkapan desain dan perilaku data |
| Background refetch | Rekomendasi UX |
| Active filter indicator | Rekomendasi UX |
| Mobile filter draft/apply | Keputusan interaksi UI untuk menjaga applied query tetap konsisten |
| Manual load-more fallback | Rekomendasi aksesibilitas dan fallback |

**Prinsip:** kebutuhan produk menjadi acuan untuk menentukan apa yang wajib tersedia. Rekomendasi UX dan keputusan implementasi menjelaskan bagaimana pengguna berinteraksi dan bagaimana katalog bekerja; keduanya tidak boleh dianggap sebagai perubahan user story yang belum disepakati.
