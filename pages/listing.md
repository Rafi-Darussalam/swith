# `/listings` — Functional UI Components & States

## 1. Scope

Dokumen ini mendefinisikan kebutuhan desain fungsional untuk halaman katalog publik `/listings` pada Swith.

Fokus desain:
- Pencarian listing.
- Filter listing.
- Penampilan hasil pencarian.
- Navigasi hasil.
- Penanganan berbagai kondisi UI.

**Di luar scope:**
- Global navigation dan header website.
- Footer.
- Dashboard pengguna.
- Halaman detail listing.
- Checkout dan transaksi.
- Pengelolaan listing oleh supplier.

---

## 2. Apa yang dimaksud dengan komponen?

Dalam konteks desain UI, komponen adalah bagian antarmuka yang memiliki fungsi tertentu dan dapat dikenali sebagai satu kesatuan.

Contohnya:
- Search input: menerima kata kunci pencarian.
- Category filter: memungkinkan pengguna memilih kategori.
- Pagination: memungkinkan pengguna berpindah halaman hasil.

Komponen tidak harus selalu berupa satu file atau satu React component. Pembagian ini digunakan untuk mengidentifikasi bagian UI yang perlu dirancang dan perilaku yang harus diperhatikan.

## 3. Functional Components

| Komponen | Fungsi | Perilaku |
|---|---|---|
| Search input | Mencari listing berdasarkan nama atau deskripsi. | Menerima kata kunci dan memperbarui hasil pencarian. |
| Category filter | Memfilter berdasarkan kategori barang. | Pengguna dapat memilih kategori yang tersedia. |
| Listing type filter | Memfilter listing gratis atau berbayar. | Pengguna memilih salah satu atau beberapa tipe sesuai dukungan produk. |
| City filter | Memfilter berdasarkan kota/kabupaten. | Mengubah hasil berdasarkan lokasi yang dipilih. |
| District filter | Memfilter berdasarkan kecamatan. | Pilihan kecamatan bergantung pada kota yang dipilih. |
| Reset filters | Menghapus filter yang diterapkan. | Mengembalikan filter ke kondisi awal. |
| Active filter indicator | Menunjukkan filter yang sedang diterapkan. | Menampilkan pilihan filter dan memungkinkan penghapusan filter individual. |
| Results list/grid | Menampilkan kumpulan listing yang ditemukan. | Menyesuaikan jumlah dan susunan hasil berdasarkan ukuran layar. |
| Listing item | Menampilkan informasi singkat suatu listing. | Mengarahkan pengguna ke halaman detail listing ketika dipilih. |
| Pagination | Menavigasi kumpulan hasil. | Berpindah ke halaman sebelumnya atau berikutnya. |
| Mobile filter sheet | Menyediakan kontrol filter pada perangkat mobile. | Membuka dan menutup panel filter. |

### 3.1. Isi Listing Item

Setiap item listing perlu menampilkan informasi berikut:

| Informasi | Fungsi |
|---|---|
| Main image | Memberikan gambaran visual barang. |
| Listing name | Menunjukkan nama barang. |
| Category | Menunjukkan kategori barang. |
| Listing type | Menunjukkan apakah barang gratis atau berbayar. |
| Price per unit | Menunjukkan harga per unit jika berbayar. |
| Availability / stock | Menunjukkan jumlah stok yang tersedia. |
| Location | Menunjukkan kota dan kecamatan. |
| Supplier verification | Menunjukkan status verifikasi supplier jika berlaku. |

Catatan:
- Informasi harga tidak perlu ditampilkan sebagai nominal untuk listing gratis.
- Badge verifikasi hanya ditampilkan jika supplier memenuhi status verifikasi.
- Informasi kontak supplier tidak ditampilkan pada katalog publik.

---

## 4. UI States

State adalah kondisi antarmuka ketika terjadi perubahan data, interaksi pengguna, atau proses sistem.

Satu komponen dapat memiliki beberapa state. Contohnya, search input dapat berada dalam kondisi kosong, berisi kata kunci, atau sedang digunakan untuk memperbarui hasil.

### 4.1. Data Fetching States

| State | Kondisi | Tampilan |
|---|---|---|
| Initial loading | Data pertama kali diminta dan belum tersedia. | Skeleton pada area hasil. |
| Success | Data berhasil diterima. | Menampilkan hasil listing. |
| Background refetch | Data sedang diperbarui, tetapi data sebelumnya tersedia. | Hasil lama tetap terlihat dengan indikator pembaruan yang tidak mengganggu. |
| Error | Permintaan gagal dan belum ada data yang bisa ditampilkan. | Pesan error dan tombol retry. |
| Refetch error | Pembaruan gagal, tetapi data sebelumnya masih tersedia. | Data lama tetap ditampilkan dengan informasi bahwa pembaruan gagal. |

### 4.2. Search and Filter States

| State | Kondisi | Tampilan |
|---|---|---|
| Default | Tidak ada kata kunci atau filter aktif. | Menampilkan seluruh listing yang tersedia. |
| Search applied | Pengguna memasukkan kata kunci. | Hasil mengikuti kata kunci. |
| Filter applied | Pengguna menerapkan satu atau beberapa filter. | Hasil mengikuti filter aktif. |
| Combined search and filter | Kata kunci dan filter digunakan bersamaan. | Hasil mengikuti kedua kondisi tersebut. |
| Filtered empty | Pencarian berhasil, tetapi tidak ada hasil yang cocok. | Pesan hasil tidak ditemukan dan opsi reset. |
| District disabled | Kota belum dipilih. | Kontrol kecamatan tidak dapat digunakan. |
| District enabled | Kota sudah dipilih. | Pengguna dapat memilih kecamatan yang relevan. |

### 4.3. Results States

| State | Kondisi | Tampilan |
|---|---|---|
| Results available | Terdapat listing yang dapat ditampilkan. | Menampilkan kumpulan listing. |
| Empty | Tidak ada listing yang tersedia. | Pesan bahwa belum ada listing. |
| Filtered empty | Listing tersedia secara umum, tetapi tidak ada yang cocok dengan pencarian atau filter. | Pesan tidak ada hasil yang cocok dan opsi menghapus filter. |

Perbedaan penting:
- **Empty:** tidak ada data yang tersedia untuk ditampilkan.
- **Filtered empty:** data mungkin tersedia, tetapi tidak ada yang memenuhi kriteria pencarian pengguna.

### 4.4. Pagination States

| State | Kondisi | Tampilan |
|---|---|---|
| First page | Pengguna berada di halaman pertama. | Previous disabled. |
| Middle page | Pengguna berada di halaman tengah. | Previous dan next tersedia. |
| Last page | Pengguna berada di halaman terakhir. | Next disabled. |
| Page loading | Data halaman berikutnya sedang diminta. | Indikator pemuatan hasil. |

### 4.5. Mobile Filter States

| State | Kondisi | Tampilan |
|---|---|---|
| Closed | Panel filter tidak terbuka. | Kontrol pembuka filter terlihat. |
| Open | Pengguna membuka panel filter. | Sheet menampilkan kontrol filter. |
| Filter modified | Pengguna mengubah pilihan filter. | Pilihan baru terlihat di dalam panel. |
| Applied | Pengguna menerapkan perubahan. | Panel ditutup dan hasil diperbarui. |

Jika desain menggunakan penerapan filter langsung, state draft dan tombol Apply tidak diperlukan. Tentukan salah satu pola interaksi saat membuat desain.

---

## 5. Interaksi Antar-Komponen

Berikut hubungan fungsional yang perlu diperhatikan saat mendesain.

| Aksi pengguna | Dampak |
|---|---|
| Memasukkan kata kunci | Hasil pencarian diperbarui. |
| Memilih kategori | Hasil disaring berdasarkan kategori. |
| Memilih tipe listing | Hasil disaring berdasarkan tipe. |
| Memilih kota | Hasil disaring dan pilihan kecamatan diperbarui. |
| Mengubah kota | Pilihan kecamatan sebelumnya di-reset. |
| Memilih kecamatan | Hasil disaring berdasarkan kecamatan. |
| Menghapus satu active filter | Filter tersebut dihapus dan hasil diperbarui. |
| Reset filters | Semua filter dikembalikan ke kondisi awal. |
| Memilih listing | Pengguna diarahkan ke halaman detail listing. |
| Memilih pagination | Hasil halaman yang dipilih dimuat. |
| Retry setelah error | Sistem mencoba mengambil data kembali. |

---

## 6. Prioritas Desain

Urutan desain yang disarankan:

| Prioritas | Bagian | Alasan |
|---|---|---|
| 1 | Search input | Fungsi utama pencarian katalog. |
| 2 | Filter controls | Fungsi utama penyaringan hasil. |
| 3 | Listing item | Informasi utama yang dibutuhkan pengguna untuk mengevaluasi barang. |
| 4 | Results list/grid | Menyajikan hasil pencarian. |
| 5 | Pagination | Navigasi hasil. |
| 6 | Mobile filter sheet | Menyediakan pengalaman filter pada layar kecil. |
| 7 | Loading, empty, dan error states | Menangani kondisi selain keberhasilan normal. |

### Frame desain minimum

1. Desktop — katalog dengan hasil.
2. Mobile — katalog dengan hasil.
3. Mobile — filter terbuka.
4. Mobile — filtered empty.
5. Mobile — initial loading.
6. Mobile — error.
7. Mobile — empty.

---

## 7. Sumber dan Verifikasi

### Sumber kebutuhan produk

**Swith — Frontend Plan:**

[docs/04-development/plan-frontend-all-user-stories.md](https://github.com/Rafi-Darussalam/swith/blob/docs/plan-frontend-all-user-stories.md)

Dokumen rencana frontend pada branch `docs/plan-frontend-all-user-stories`.

Gunakan user story katalog (US-301 dan US-304) untuk memverifikasi:
- Fungsi katalog publik.
- Pencarian dan filter.
- Informasi yang ditampilkan pada hasil.
- Pagination.
- Akses guest.

### Status asal kebutuhan

| Elemen | Status |
|---|---|
| Search | Kebutuhan produk |
| Category filter | Kebutuhan produk |
| Listing type filter | Kebutuhan produk |
| City dan district filter | Kebutuhan produk |
| Results list/grid | Kebutuhan produk |
| Informasi listing | Kebutuhan produk |
| Pagination | Kebutuhan produk |
| Initial loading, empty, error | Rekomendasi kelengkapan desain |
| Background refetch | Rekomendasi UX |
| Active filter indicator | Rekomendasi UX |
| Mobile filter sheet | Rekomendasi responsive design |
| Reset individual filter | Rekomendasi interaksi |

**Prinsip:** kebutuhan produk menjadi acuan untuk menentukan apa yang wajib tersedia. Rekomendasi UX digunakan untuk menentukan bagaimana pengguna berinteraksi dengan kebutuhan tersebut. Jangan menganggap seluruh rekomendasi sebagai requirement yang sudah disepakati.