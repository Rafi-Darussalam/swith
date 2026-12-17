# Spesifikasi Frontend — `/listings/[id]`

**Project:** Swith  
**Route:** `/listings/[id]`  
**Scope:** Detail barang publik, transaksi berbayar, dan permintaan barang gratis  
**Requirement utama:** US-302, US-303, US-401, US-501  
**Dokumen acuan:** Frontend Implementation Plan dan dokumen requirements/system design yang dirujuk di bawah.

---

## 1. Tujuan dan batas halaman

`/listings/[id]` adalah halaman detail barang yang dapat dibuka oleh pengunjung tanpa login maupun pengguna yang sudah login. Halaman menampilkan informasi barang dan Pemasok yang memang boleh dilihat publik.

Halaman menyediakan dua jalur aksi berdasarkan `listingType`:

- `paid`: Peminta dengan profil lengkap dapat membuat pesanan berbayar.
- `free`: Peminta dengan profil lengkap dapat mengajukan permintaan barang gratis.

Pengunjung yang belum login diarahkan ke `/login` ketika menekan CTA transaksi. Pemasok dan Admin tidak berhak membuat pesanan atau mengajukan permintaan barang gratis.

**Batas produk dan keamanan:**

- Halaman publik tidak membaca sesi pengguna ketika SSR.
- Response publik hanya berisi field barang dan Pemasok yang diizinkan.
- Nomor WhatsApp, berkas verifikasi, informasi rekening, profil Peminta, dan jumlah permintaan tidak boleh dikirim dalam response publik.
- Hanya listing berstatus `active` yang tampil. Listing `closed` atau `out_of_stock` tidak boleh tampil sebagai detail publik yang valid.
- Informasi Pemasok dan badge verifikasi harus berdasarkan profil aktif yang telah disetujui Admin. Revisi yang masih menunggu persetujuan tidak mengubah informasi publik.
- Pengiriman/pengambilan barang dikoordinasikan oleh kedua pihak di luar platform. Tidak ada chat internal atau fitur logistik.

**Sumber:** US-302, US-303, US-401, US-501; AC US-302; SR-027, SR-040, SR-054, SR-062; authorization matrix.

## 2. Struktur halaman

Urutan informasi yang disarankan:

1. `ListingGallery` — foto barang.
2. `ListingSummary` — nama barang, kategori, jenis transaksi, harga atau label gratis.
3. `ListingMetadata` — deskripsi, stok, satuan, dan lokasi.
4. `SupplierSummary` — informasi publik Pemasok dan badge verifikasi.
5. `PaidOrderPanel` atau `FreeRequestPanel` — ditampilkan sesuai `listingType`.

Detail barang harus tetap menjadi fokus utama. Informasi Pemasok berfungsi sebagai informasi pendukung dan penanda kepercayaan, bukan menggeser detail barang.

---

## 3. Komponen detail barang

### 3.1 `ListingGallery`

**Prioritas:** Core  
**Fungsi:** Menampilkan seluruh foto barang, satu foto utama, serta thumbnail untuk memilih foto utama.

**Ketentuan:**
- Foto listing berjumlah 1–5 gambar sesuai ketentuan postingan.
- Foto harus berasal dari URL gambar publik yang diberikan data listing.
- Default `object-fit: contain` untuk material yang bentuknya tidak beraturan atau ketika seluruh objek perlu terlihat.
- `cover` dapat digunakan jika pemotongan gambar tidak menghilangkan detail material.
- Jangan memakai filter atau manipulasi yang membuat kondisi material tampak berbeda dari aslinya.

**State komponen:**

| State | Perilaku |
|---|---|
| Initial | Foto pertama menjadi foto utama. |
| Selected | Thumbnail yang dipilih menjadi foto utama. |
| Image loading | Tampilkan placeholder/skeleton pada area gambar. |
| Image error | Tampilkan fallback ketika gambar gagal dimuat. |
| Empty | Tidak diharapkan untuk listing valid karena minimal satu foto diwajibkan. |

**Local UI state:**
- `activePhotoIndex`
- Status loading/error gambar dapat dikelola per gambar.

Tidak membutuhkan fetch data tersendiri hanya untuk mengganti foto.

**Sumber:** AC US-201 dan US-302; Design System 005 Product Imagery.

### 3.2 `ListingSummary`

**Prioritas:** Core  
**Fungsi:** Menampilkan identitas dan informasi utama barang.

**Data yang ditampilkan:**
- Nama barang.
- Kategori barang.
- Jenis transaksi: dijual atau gratis.
- Harga per satuan jika listing berbayar.

**State komponen:**

| State | Perilaku |
|---|---|
| Paid | Menampilkan harga per satuan dengan unit yang eksplisit. |
| Free | Menampilkan label Gratis tanpa harga. |
| Data unavailable | Ditangani oleh page-level state, bukan fetch sendiri. |

Komponen ini bersifat presentational dan tidak memerlukan local state.

**Sumber:** AC US-302; database schema `listings`.

### 3.3 `ListingMetadata`

**Prioritas:** Core  
**Fungsi:** Menampilkan informasi pendukung barang.

**Data yang ditampilkan:**
- Deskripsi barang.
- Jumlah stok.
- Satuan.
- Kota/kabupaten.
- Kecamatan.
- Kategori apabila tidak ditempatkan pada `ListingSummary`.

**State komponen:**

| State | Perilaku |
|---|---|
| Paid | Tetap menampilkan stok dan satuan. |
| Free | Tetap menampilkan stok dan satuan. |
| Data unavailable | Ditangani oleh page-level state. |

Komponen ini tidak memerlukan local state.

Catatan: halaman publik hanya menampilkan listing `active`. Tidak perlu menambahkan badge Habis atau Ditutup untuk detail publik valid. Bila data berubah menjadi tidak aktif ketika pengguna sedang membuka halaman, penanganannya dilakukan melalui respons server saat aksi transaksi atau pemuatan ulang data.

**Sumber:** AC US-302; SR-061, SR-062.

### 3.4 `SupplierSummary`

**Prioritas:** Core  
**Fungsi:** Menampilkan identitas publik Pemasok yang menawarkan barang.

**Data yang ditampilkan:**
- Nama usaha.
- Jenis usaha.
- Kota/kabupaten.
- Kecamatan.
- Status verifikasi melalui `VerifiedBadge`.

**State komponen:**

| State | Perilaku |
|---|---|
| Loaded | Menampilkan data profil aktif Pemasok. |
| Verified | Menampilkan `VerifiedBadge` ketika nilai verifikasi dari server menyatakan terverifikasi. |
| Data unavailable | Ditangani oleh page-level state. |

**Batasan keamanan:**
- Jangan menampilkan nomor WhatsApp.
- Jangan menampilkan berkas verifikasi.
- Jangan menampilkan informasi rekening.
- Jangan menampilkan data privat profil lainnya.
- Gunakan profil aktif yang telah disetujui Admin. Revisi yang masih menunggu persetujuan tidak mengubah data yang terlihat publik.

Komponen ini tidak perlu mengambil data privat atau kontak.

**Sumber:** SR-027, SR-040, SR-062.

### 3.5 `VerifiedBadge`

**Prioritas:** Core  
**Fungsi:** Memberi tanda bahwa Pemasok telah diverifikasi Admin.

**State komponen:**

| State | Perilaku |
|---|---|
| `isVerified === true` | Badge Terverifikasi ditampilkan. |
| `isVerified === false` | Badge tidak ditampilkan. |
| Loading/error | Mengikuti status data induk; badge tidak melakukan fetching sendiri. |

Jangan menentukan status verifikasi dari state frontend atau asumsi. Gunakan nilai dari server yang bersumber dari profil aktif.

**Sumber:** US-303; SR-027, SR-030, SR-040.

---

## 4. Jalur transaksi berbayar

Komponen jalur ini ditampilkan ketika:

```ts
listingType === "paid"
```

### 4.1 `PaidOrderPanel`

**Prioritas:** Core — US-401  
**Fungsi:** Menangani alur awal pemesanan barang berbayar.

**Isi komponen:**
- `QuantitySelector`
- `PriceSummary`
- Tombol Pesan
- `ErrorAlert` untuk error bisnis/teknis yang relevan

**State komponen:**

| State | Perilaku |
|---|---|
| Default | Form pemesanan siap digunakan. |
| Unauthenticated | Ketika pengunjung menekan Pesan, arahkan ke `/login` dengan callback internal yang aman. |
| Profile incomplete | Arahkan Peminta ke `/profile`. Jangan otomatis mengirim ulang aksi setelah profil dilengkapi. |
| Eligible | Peminta dengan profil lengkap dapat membuat pesanan. |
| Submitting | Tombol aksi disabled selama mutasi berjalan. |
| Success | Pesanan berhasil dibuat; arahkan pengguna ke detail pesanan. |
| Price changed | Tampilkan harga terbaru dan minta pengguna memeriksa serta mengonfirmasi ulang. |
| Stock insufficient | Tampilkan stok terbaru dan minta pengguna menyesuaikan jumlah. |
| Quota exceeded | Tampilkan informasi batas pesanan dari pesan backend. |
| Forbidden | Aksi ditolak untuk role yang tidak berhak. |
| Network/5xx | Tampilkan error aman dan aksi Coba Lagi bila sesuai. |

**Akses:**
- Hanya Peminta dengan profil lengkap yang boleh membuat pesanan.
- Pengunjung, Pemasok, dan Admin tidak berhak membuat pesanan.
- Status profil dan role diperiksa di server; UI hanya membantu menyampaikan kondisi akses.

Catatan: dokumen authorization menentukan hak akses role, tetapi belum menetapkan desain visual khusus untuk CTA ketika Pemasok atau Admin membuka detail listing. Jangan menganggap perilaku UI spesifik untuk dua role tersebut sebagai requirement yang sudah diputuskan.

**Sumber:** AC US-401; SR-034, SR-043, SR-401-01 sampai SR-401-04; access control matrix.

### 4.2 `QuantitySelector`

**Prioritas:** Core  
**Fungsi:** Mengatur jumlah barang yang ingin dipesan.

**Aturan input:**
- Bilangan bulat.
- Minimal 1.
- Tidak boleh melebihi stok yang tersedia.
- Satuan barang harus terlihat di dekat input.

**State komponen:**

| State | Perilaku |
|---|---|
| Default | Nilai awal 1. |
| Valid | Jumlah berada pada rentang yang diperbolehkan. |
| Invalid | Jumlah kurang dari 1, desimal, bukan angka valid, atau melebihi stok. Tampilkan pesan yang jelas. |
| Disabled | Input tidak dapat diubah ketika proses pemesanan berjalan. |
| Stock conflict | Setelah server menolak karena stok berubah/tidak cukup, tampilkan stok terbaru dan minta penyesuaian. |

**Local UI state:**
- `quantity`
- `validationError`

Validasi frontend hanya untuk UX. Server tetap memeriksa jumlah dan stok saat membuat pesanan.

**Sumber:** AC US-401; SR-401-02, SR-401-04.

### 4.3 `PriceSummary`

**Prioritas:** Core  
**Fungsi:** Menampilkan ringkasan estimasi harga berdasarkan kuantitas.

**Informasi:**
- Harga per satuan.
- Jumlah yang dipesan.
- Estimasi total.

Rumus estimasi tampilan:

```text
Estimasi Total = Harga per Satuan × Jumlah
```

**State komponen:**

| State | Perilaku |
|---|---|
| Default | Menampilkan harga per satuan. |
| Quantity changed | Menghitung ulang estimasi total di UI. |
| Price changed | Menampilkan harga terbaru dari respons server dan meminta konfirmasi ulang. |
| No price | Tidak digunakan pada barang gratis. |

Harga final selalu dihitung oleh server. Nilai total dari frontend bukan sumber kebenaran transaksi. Saat membuat pesanan, UI mengirim `expectedUnitPrice` sebagai nilai pembanding, bukan sebagai sumber harga final.

**Sumber:** AC US-401; kontrak `createOrderAction` pada `003-request-response-contracts.md`.

---

## 5. Jalur permintaan barang gratis

Komponen jalur ini ditampilkan ketika:

```ts
listingType === "free"
```

### 5.1 `FreeRequestPanel`

**Prioritas:** Core — US-501  
**Fungsi:** Menangani pengajuan permintaan barang gratis.

**Isi komponen:**
- `FreeRequestForm`
- `QuantitySelector`
- `RequestNoteField`
- `ExistingRequestStatus`
- Feedback/error yang relevan

Form harus menyampaikan bahwa Pemasok berhak menyetujui atau menolak permintaan. Pengajuan berstatus Menunggu dan belum mengurangi stok.

**State komponen:**

| State | Perilaku |
|---|---|
| Default | Menampilkan form permintaan. |
| Unauthenticated | Arahkan ke login ketika pengunjung menekan CTA. |
| Profile incomplete | Arahkan Peminta ke `/profile`. |
| Eligible | Peminta dengan profil lengkap dapat mengajukan permintaan. |
| Existing request | Tampilkan status permintaan aktif apabila ada. |
| Submitting | Tombol aksi disabled selama mutasi berjalan. |
| Success | Tampilkan feedback bahwa permintaan berhasil dikirim dan berstatus Menunggu. |
| Validation error | Tampilkan error pada field terkait. |
| Quota/cooldown | Tampilkan informasi pembatasan atau waktu coba lagi dari backend. |
| Stock conflict | Muat ulang data dan tampilkan kondisi stok terbaru. |
| Network/5xx | Tampilkan error aman dan opsi retry bila sesuai. |

**Akses:** Hanya Peminta dengan profil lengkap. Pemasok, Admin, dan pengunjung tidak boleh mengajukan permintaan.

**Sumber:** US-501; AC US-501; SR-044, SR-049.

### 5.2 `FreeRequestForm`

**Prioritas:** Core  
**Fungsi:** Menggabungkan input jumlah, catatan, dan aksi pengajuan.

Input bisnis yang dikirim ke action hanya mencakup barang/listing, jumlah, dan catatan opsional. Identitas Peminta, status, snapshot, dan data kendali lainnya harus ditentukan oleh server.

Contoh bentuk input konseptual:

```ts
type CreateFreeRequestInput = {
  listingId: string;
  quantity: number;
  note?: string;
};
```

**State komponen:**

| State | Perilaku |
|---|---|
| Idle | Form siap digunakan. |
| Invalid | Jumlah atau catatan tidak memenuhi aturan. |
| Submitting | Tombol disabled untuk mencegah double submit. |
| Success | Menampilkan feedback permintaan terkirim. |
| Field error | Error dari server dipetakan ke field terkait. |
| Business error | Menampilkan alasan aman dari server, misalnya kuota atau cooldown. |

Setelah berhasil, status permintaan adalah Menunggu, bukan Disetujui. Stok baru berkurang ketika Pemasok menyetujui permintaan.

**Sumber:** AC US-501; SR-046, SR-049.

### 5.3 `QuantitySelector` pada permintaan gratis

Komponen dapat menggunakan fondasi UI yang sama dengan `QuantitySelector` pada alur berbayar, tetapi validasi dan pesan konteks tetap mengikuti aturan permintaan gratis.

**Aturan input:**
- Bilangan bulat positif.
- Tidak boleh melebihi stok tersisa saat pengajuan.
- Nilai seperti `0`, `-1`, `1.5`, `1e3`, dan format angka lain yang tidak diizinkan harus ditolak.
- Satuan barang ditampilkan di samping input.

**State komponen:**

| State | Perilaku |
|---|---|
| Default | Nilai awal 1. |
| Valid | Jumlah bilangan bulat positif dan tidak melebihi stok yang diketahui UI. |
| Invalid | Jumlah tidak memenuhi aturan; tampilkan pesan validasi. |
| Disabled | Input tidak dapat diubah selama pengajuan berjalan. |
| Stock conflict | Server menolak karena stok terbaru tidak mencukupi; refresh data dan minta pengguna menyesuaikan jumlah. |

Server tetap melakukan validasi ketat dan pemeriksaan ulang stok.

**Sumber:** AC US-501; SR-047, SR-049.

### 5.4 `RequestNoteField`

**Prioritas:** Core  
**Fungsi:** Input catatan opsional yang dapat dibaca Pemasok ketika meninjau permintaan.

**Aturan input:**
- Boleh kosong.
- Jika diisi, panjang minimal 2 karakter.
- Maksimal 300 karakter.
- Ditampilkan sebagai teks biasa, bukan HTML/script.
- Alamat web di dalam catatan tidak boleh otomatis menjadi tautan aktif.

**State komponen:**

| State | Perilaku |
|---|---|
| Empty | Valid karena catatan opsional. |
| Valid | Catatan berisi 2–300 karakter. |
| Invalid | Catatan satu karakter atau lebih dari 300 karakter; tampilkan pesan. |
| Disabled | Field tidak dapat diubah selama pengajuan berjalan. |

Tidak perlu membuat rich text editor.

**Sumber:** AC US-501; SR-029, SR-049.

### 5.5 `ExistingRequestStatus`

**Prioritas:** Core untuk konteks Peminta yang login  
**Data source:** `GET /api/v1/listings/{id}/my-request-status`  
**Fungsi:** Menampilkan status permintaan gratis milik Peminta pada listing yang sedang dibuka.

Status pribadi ini tidak boleh dimasukkan ke response RSC publik. Fetch dilakukan di browser setelah sesi terdeteksi.

Contoh bentuk response:

```ts
type MyRequestStatus = {
  hasActiveRequest: boolean;
  requestId: string | null;
  status: string | null;
  requestedQuantity: number | null;
  cooldownEndsAt: string | null;
};
```

**State komponen:**

| State | Perilaku |
|---|---|
| Query disabled | Pengunjung dan role selain Peminta tidak menjalankan query privat. |
| Loading | Tampilkan skeleton status. |
| No active request | Tidak ada permintaan aktif; pengguna dapat melihat form sesuai kelayakan akunnya. |
| Pending | Tampilkan bahwa permintaan sedang menunggu keputusan Pemasok. |
| Other status | Tampilkan status yang dikembalikan server sesuai kontrak. |
| Cooldown | Tampilkan informasi pengajuan ulang bila `cooldownEndsAt` tersedia. |
| Unauthorized | Tangani sesi tidak valid sesuai mekanisme autentikasi. |
| Error | Tampilkan pesan aman; retry untuk gangguan jaringan/5xx bila sesuai. |

**Batas data:** Query menggunakan `Cache-Control: no-store, private`. Jangan melakukan prefetch status ini dari SSR halaman publik atau memasukkannya ke shared cache.

**Sumber:** SR-054; ADR-012; kontrak my-request-status pada `003-request-response-contracts.md`.

### 5.6 `RequestContactAction`

**Prioritas:** Conditional — kewajiban kontak berasal dari US-503  
**Fungsi:** Mengambil tautan WhatsApp lawan transaksi hanya ketika permintaan telah Disetujui.

Endpoint:

```text
GET /api/v1/free-requests/{id}/contact
```

**State komponen:**

| State | Perilaku |
|---|---|
| Not approved | Kontak tidak ditampilkan dan tidak diambil. |
| Loading | Tampilkan indikator saat mengambil kontak. |
| Available | Tampilkan tautan WhatsApp dari respons server. |
| Error | Tampilkan pesan aman. |
| Approval revoked | Kontak tidak lagi tersedia setelah persetujuan dibatalkan. |

**Ketentuan keamanan:**
- Endpoint mengecek kepemilikan dan status Disetujui di server.
- Kontak tidak boleh dikirim bersama daftar permintaan atau data publik.
- Query kontak menggunakan `staleTime: 0` dan `gcTime: 0`.
- Tautan harus menggunakan host tetap `https://wa.me/` dan teks bawaan di-encode.
- Tautan eksternal menggunakan `rel="noopener noreferrer"`.

Penempatan visual kontak pada detail barang atau halaman Permintaan Saya belum ditentukan secara eksplisit oleh frontend plan. Namun, kewajiban membuka kontak setelah persetujuan sudah ditentukan US-503. Jangan menjadikan penempatan khusus pada halaman detail sebagai requirement tanpa keputusan tambahan.

**Sumber:** US-503; SR-050, SR-051; API endpoints dan ADR-012.

---

## 6. Shared components yang digunakan

Komponen berikut dapat digunakan dari shared UI patterns. Tidak perlu dibuat ulang khusus untuk `/listings/[id]` jika sudah tersedia di repository.

### 6.1 `ErrorAlert`

**Fungsi:** Menampilkan error bisnis atau teknis dalam konteks yang relevan.

**State:**
- Hidden ketika tidak ada error.
- Visible ketika menerima error yang perlu ditampilkan.
- Retry tersedia untuk kondisi yang memang dapat dicoba ulang, seperti gangguan jaringan/5xx.

### 6.2 `StatusBadge`

**Fungsi:** Menampilkan status permintaan dengan label eksplisit.

**Status yang mungkin relevan:** Menunggu, Disetujui, Ditolak, Dibatalkan, Kedaluwarsa, dan Dibatalkan Pemasok.

**State:** Varian visual mengikuti status dari server. Jangan menyimpulkan status dari warna saja.

### 6.3 `Skeleton`

**Fungsi:** Placeholder yang menyerupai bentuk konten ketika data sedang dimuat.

**State:** Ditampilkan pada initial loading; background refetch sebaiknya memakai indikator ringan dan tidak mengosongkan konten yang sudah ada.

### 6.4 `Toast`

**Fungsi:** Feedback ringkas setelah mutasi penting, seperti pesanan dibuat atau permintaan berhasil dikirim.

**State:** Success atau error sesuai hasil action. Jangan menggunakannya sebagai satu-satunya tempat untuk error penting yang harus tetap terlihat dekat dengan form.

### 6.5 `Button`

**Fungsi:** Kontrol untuk CTA Pesan dan Minta barang.

**Interactive state:** Default, hover, focus-visible, pressed, disabled, loading, dan error/success bila relevan.

**Sumber:** ADR-013; `09-frontend/001-ui-component-architecture.md`; Design System 006 Interaction and Accessibility.

---

## 7. Data fetching dan backend contract

| Kebutuhan | Mekanisme | Sumber |
|---|---|---|
| Detail barang | RSC | Domain Service langsung, tanpa endpoint GET detail terpisah. |
| Foto barang | Public URL | Public Bucket. |
| Informasi Pemasok | RSC | Profil aktif dengan field whitelist. |
| Status permintaan saya | TanStack Query | `GET /api/v1/listings/{id}/my-request-status`. |
| Identitas/role pengguna untuk widget klien | TanStack Query/client session | `GET /api/v1/me`, bila diperlukan oleh pola session summary frontend. |
| Membuat pesanan | Server Action | `createOrderAction`. |
| Mengajukan barang gratis | Server Action | `createFreeRequestAction`. |
| Mengambil kontak | TanStack Query | `GET /api/v1/free-requests/{id}/contact`, on-demand setelah Disetujui. |

### 7.1 Detail barang publik

- Initial data detail barang dimuat oleh Server Component melalui Domain Service.
- Jangan membuat endpoint REST baru hanya untuk membaca detail barang.
- Jangan membaca cookie/sesi pada SSR halaman publik.
- Response harus mengikuti whitelist field US-302 dan SR-062.

### 7.2 Mutasi

- Pembuatan pesanan menggunakan `createOrderAction`.
- Pengajuan permintaan gratis menggunakan `createFreeRequestAction`.
- Server Action mengembalikan `ActionResult<T>`.
- `fieldErrors` dipetakan ke field form.
- Business error ditampilkan sebagai `ErrorAlert` atau `Toast` yang aman.
- Setelah mutasi berhasil, server melakukan `revalidatePath`/`revalidateTag` yang relevan dan client menginvalidasi query terkait.

### 7.3 Invalidasi dan optimistic update

- Setelah order berhasil dibuat, refresh/invalidate data listing yang relevan karena stok dapat berubah.
- Setelah free request berhasil, invalidate `['listings', listingId, 'my-request-status']`.
- Setelah approval/cancel approval yang dilakukan Pemasok, listing dan data kontak terkait perlu diperbarui melalui mekanisme invalidasi yang ditetapkan action.
- Jangan menggunakan optimistic update untuk stok, order, atau permintaan gratis.
- Optimistic update hanya diizinkan untuk mark-read notifikasi, bukan untuk transaksi pada halaman ini.

**Sumber:** ADR-011, ADR-012; `03-api/002-api-endpoints.md`; `09-frontend/002-data-fetching-and-state-management.md`.

---

## 8. Error dan kondisi bisnis yang harus ditangani

Komponen yang menjalankan aksi harus menampilkan error di konteks komponennya. Jangan hanya menaruh satu daftar error generik di bagian bawah halaman.

| Error/kondisi | Komponen terkait | Perilaku UI |
|---|---|---|
| `VALIDATION_ERROR` | `QuantitySelector`, `RequestNoteField`, form | Tampilkan error pada field terkait. Pertahankan input aman. |
| `UNAUTHENTICATED` | `PaidOrderPanel`, `FreeRequestPanel`, `ExistingRequestStatus` | Arahkan ke login atau tangani sesi tidak valid. |
| `PROFILE_INCOMPLETE` | `PaidOrderPanel`, `FreeRequestPanel` | Arahkan ke `/profile`; jangan auto-submit aksi setelah profil selesai. |
| `FORBIDDEN` | Panel transaksi/status privat | Tampilkan akses tidak tersedia tanpa membocorkan kepemilikan objek. |
| `NOT_FOUND` | Page-level state | Tampilkan halaman not found atau barang tidak tersedia. |
| `PRICE_CHANGED` | `PaidOrderPanel`, `PriceSummary` | Tampilkan harga terbaru dan minta konfirmasi ulang. |
| `STOCK_INSUFFICIENT` | `QuantitySelector`, panel transaksi | Tampilkan stok terbaru dan minta jumlah disesuaikan. |
| `QUOTA_EXCEEDED` | `PaidOrderPanel`, `FreeRequestPanel` | Tampilkan pesan batas yang aman dari server. |
| `COOLDOWN_ACTIVE` | `FreeRequestPanel`, `ExistingRequestStatus` | Tampilkan waktu coba lagi sesuai data server. |
| `RATE_LIMITED` | Panel transaksi/form | Tampilkan informasi coba lagi berdasarkan `retryAfterSeconds` atau `Retry-After`. |
| `INVALID_STATE_TRANSITION` | Panel transaksi/status | Refresh state dan jelaskan bahwa aksi sudah tidak tersedia. |
| Network/5xx | Query atau panel yang melakukan aksi | Error generik dan retry bila sesuai. |

Jangan tampilkan stack trace, query SQL, nama tabel, atau detail internal server kepada pengguna.

**Sumber:** `03-api/004-error-handling.md`; `09-frontend/002-data-fetching-and-state-management.md`.

---

## 9. Hal yang tidak perlu ditambahkan tanpa requirement baru

| Fitur | Keputusan |
|---|---|
| Rating dan review Pemasok | Tidak ditemukan requirement. |
| Chat internal | Out of scope. |
| Pengiriman/logistik | Out of scope. Pengambilan/pengiriman dikoordinasikan di luar platform. |
| Peta lokasi interaktif | Tidak ditentukan. Cukup kota/kecamatan. |
| Minimum purchase | Belum ada field/aturan pada database schema yang ditinjau. |
| Kondisi barang sebagai field tersendiri | Belum ada field pada database schema yang ditinjau. |
| Suggested usage sebagai field tersendiri | Belum ada field pada database schema yang ditinjau. |
| Foto profil Pemasok | Tidak ditentukan. |
| Jumlah orang yang meminta barang | Tidak boleh ditampilkan di halaman publik (SR-052). |

Catatan: Product UI Guidance menyebut kondisi material dan minimum pembelian jika berlaku sebagai pertimbangan hierarki informasi. Namun, database schema yang ditinjau belum mendefinisikan field khusus untuk keduanya. Jangan menambahkan field atau UI seolah-olah sudah menjadi requirement produk.

ADR-010 menetapkan dataset demo Kota Bandung dengan 30 kecamatan. Jangan mengasumsikan seluruh Bandung Raya tersedia pada master data saat ini.

---

## 10. Rekapitulasi komponen

| Komponen | Fungsi | Prioritas |
|---|---|---|
| `ListingGallery` | Foto utama dan pemilihan foto | Core |
| `ListingSummary` | Nama, kategori, jenis transaksi, harga/label gratis | Core |
| `ListingMetadata` | Deskripsi, stok, satuan, lokasi | Core |
| `SupplierSummary` | Informasi publik Pemasok | Core |
| `VerifiedBadge` | Status verifikasi Pemasok | Core |
| `PaidOrderPanel` | Alur barang berbayar | Core — US-401 |
| `QuantitySelector` | Input jumlah | Core |
| `PriceSummary` | Estimasi harga | Core untuk paid |
| `FreeRequestPanel` | Alur barang gratis | Core — US-501 |
| `FreeRequestForm` | Form pengajuan barang gratis | Core |
| `RequestNoteField` | Catatan opsional | Core |
| `ExistingRequestStatus` | Status permintaan privat milik Peminta | Core untuk konteks Peminta login |
| `RequestContactAction` | Membuka kontak setelah Disetujui | Conditional — US-503 |
| `ErrorAlert` | Error feedback | Shared |
| `StatusBadge` | Label status | Shared |
| `Skeleton` | Loading placeholder | Shared |
| `Toast` | Feedback mutasi | Shared |
| `Button` | Kontrol aksi | Shared |

---

## 11. Urutan implementasi yang disarankan

1. Implementasi RSC untuk data publik detail barang dan page-level not-found/error handling.
2. Implementasi `ListingGallery`, `ListingSummary`, dan `ListingMetadata`.
3. Implementasi `SupplierSummary` dan `VerifiedBadge` dengan whitelist data profil aktif.
4. Implementasi `PaidOrderPanel`, `QuantitySelector`, dan `PriceSummary`.
5. Implementasi `FreeRequestPanel`, `FreeRequestForm`, dan `RequestNoteField`.
6. Implementasi `ExistingRequestStatus` dengan query privat di sisi klien setelah sesi terdeteksi.
7. Implementasi `RequestContactAction` pada konteks UI yang sudah ditentukan oleh alur US-503; jangan mengambil kontak sebelum status Disetujui.
8. Audit seluruh state error, loading, disabled, success, dan conflict per komponen.
9. Validasi responsive mobile/tablet/desktop dan accessibility.
10. Uji alur end-to-end Pengunjung, Peminta profil belum lengkap, dan Peminta profil lengkap.

---

## 12. Acceptance checklist frontend

- [ ] Pengunjung dapat membuka detail listing tanpa login.
- [ ] Detail menampilkan foto, nama, jenis, kategori, tipe jual/gratis, deskripsi, stok+satuan, harga bila berbayar, dan lokasi.
- [ ] Supplier summary hanya menampilkan nama usaha, jenis usaha, kota/kecamatan, dan badge verifikasi.
- [ ] Tidak ada WhatsApp, berkas verifikasi, rekening, profil Peminta, atau jumlah permintaan pada HTML/response publik.
- [ ] Badge verifikasi mengikuti profil aktif yang disetujui Admin.
- [ ] CTA berubah sesuai jenis listing: Pesan untuk paid dan Minta barang untuk free.
- [ ] Pengunjung diarahkan ke login ketika mencoba melakukan aksi.
- [ ] Peminta dengan profil belum lengkap diarahkan ke `/profile`.
- [ ] Role selain Peminta tidak dapat membuat order atau free request.
- [ ] Paid order membatasi jumlah sebagai bilangan bulat minimal 1 dan tidak melebihi stok yang diketahui UI.
- [ ] Estimasi harga diperbarui ketika jumlah berubah.
- [ ] `PRICE_CHANGED` menampilkan harga terbaru dan meminta konfirmasi ulang.
- [ ] `STOCK_INSUFFICIENT` menampilkan stok terbaru.
- [ ] Free request menjelaskan bahwa pengajuan menunggu persetujuan dan tidak langsung mengurangi stok.
- [ ] Free request memvalidasi jumlah dan catatan sesuai AC.
- [ ] Status permintaan pribadi diambil melalui endpoint terautentikasi terpisah, tidak melalui SSR publik.
- [ ] Kontak WhatsApp hanya diambil on-demand saat status Disetujui.
- [ ] Tidak ada optimistic update untuk stok, order, dan free request.
- [ ] Setiap komponen interaktif memiliki state default, hover (bila relevan), focus-visible, pressed, disabled, loading, dan error sesuai kebutuhan.
- [ ] Layout diuji pada mobile 390px, tablet, dan desktop.

---

## 13. Dokumen sumber

### Requirements
- [001-product-backlog.md](https://github.com/Rafi-Darussalam/swith/blob/docs/plan-frontend-all-user-stories/docs/02-requirements/001-product-backlog.md)
- [002-user-story.md](https://github.com/Rafi-Darussalam/swith/blob/docs/plan-frontend-all-user-stories/docs/02-requirements/002-user-story.md)
- [003-acceptance-criteria.md](https://github.com/Rafi-Darussalam/swith/blob/docs/plan-frontend-all-user-stories/docs/02-requirements/003-acceptance-criteria.md)
- [004-security-requirements.md](https://github.com/Rafi-Darussalam/swith/blob/docs/plan-frontend-all-user-stories/docs/02-requirements/004-security-requirements.md)

### System design
- [003-component-architecture.md](https://github.com/Rafi-Darussalam/swith/blob/docs/plan-frontend-all-user-stories/docs/03-system-design/01-architecture/003-component-architecture.md)
- [004-data-flow.md](https://github.com/Rafi-Darussalam/swith/blob/docs/plan-frontend-all-user-stories/docs/03-system-design/01-architecture/004-data-flow.md)
- [002-database-schema.md](https://github.com/Rafi-Darussalam/swith/blob/docs/plan-frontend-all-user-stories/docs/03-system-design/02-database/002-database-schema.md)
- [003-data-integrity-and-constraints.md](https://github.com/Rafi-Darussalam/swith/blob/docs/plan-frontend-all-user-stories/docs/03-system-design/02-database/003-data-integrity-and-constraints.md)
- [002-api-endpoints.md](https://github.com/Rafi-Darussalam/swith/blob/docs/plan-frontend-all-user-stories/docs/03-system-design/03-api/002-api-endpoints.md)
- [003-request-response-contracts.md](https://github.com/Rafi-Darussalam/swith/blob/docs/plan-frontend-all-user-stories/docs/03-system-design/03-api/003-request-response-contracts.md)
- [004-error-handling.md](https://github.com/Rafi-Darussalam/swith/blob/docs/plan-frontend-all-user-stories/docs/03-system-design/03-api/004-error-handling.md)
- [002-authorization-and-rbac.md](https://github.com/Rafi-Darussalam/swith/blob/docs/plan-frontend-all-user-stories/docs/03-system-design/04-authentication-authorization/002-authorization-and-rbac.md)
- [004-access-control-matrix.md](https://github.com/Rafi-Darussalam/swith/blob/docs/plan-frontend-all-user-stories/docs/03-system-design/04-authentication-authorization/004-access-control-matrix.md)
- [002-listing-management.md](https://github.com/Rafi-Darussalam/swith/blob/docs/plan-frontend-all-user-stories/docs/03-system-design/06-business-workflows/002-listing-management.md)
- [003-paid-order-and-escrow.md](https://github.com/Rafi-Darussalam/swith/blob/docs/plan-frontend-all-user-stories/docs/03-system-design/06-business-workflows/003-paid-order-and-escrow.md)
- [004-free-item-request.md](https://github.com/Rafi-Darussalam/swith/blob/docs/plan-frontend-all-user-stories/docs/03-system-design/06-business-workflows/004-free-item-request.md)

### ADR dan frontend architecture
- [ADR-005 File Storage and Upload Limits](https://github.com/Rafi-Darussalam/swith/blob/docs/plan-frontend-all-user-stories/docs/03-system-design/08-adr/ADR-005-file-storage-and-upload-limits.md)
- [ADR-006 Business Limits and Listing Locks](https://github.com/Rafi-Darussalam/swith/blob/docs/plan-frontend-all-user-stories/docs/03-system-design/08-adr/ADR-006-business-limits-and-listing-locks.md)
- [ADR-010 Region Master Data](https://github.com/Rafi-Darussalam/swith/blob/docs/plan-frontend-all-user-stories/docs/03-system-design/08-adr/ADR-010-region-master-data.md)
- [ADR-011 Backend Server Actions and API Boundaries](https://github.com/Rafi-Darussalam/swith/blob/docs/plan-frontend-all-user-stories/docs/03-system-design/08-adr/ADR-011-backend-server-actions-and-api-boundaries.md)
- [ADR-012 Data Fetching and TanStack Query](https://github.com/Rafi-Darussalam/swith/blob/docs/plan-frontend-all-user-stories/docs/03-system-design/08-adr/ADR-012-data-fetching-tanstack-query.md)
- [ADR-013 UI Components and shadcn/ui](https://github.com/Rafi-Darussalam/swith/blob/docs/plan-frontend-all-user-stories/docs/03-system-design/08-adr/ADR-013-ui-components-shadcn-ui.md)
- [ADR-017 Schema Validation with Zod](https://github.com/Rafi-Darussalam/swith/blob/docs/plan-frontend-all-user-stories/docs/03-system-design/08-adr/ADR-017-schema-validation-zod.md)
- [001-ui-component-architecture.md](https://github.com/Rafi-Darussalam/swith/blob/docs/plan-frontend-all-user-stories/docs/03-system-design/09-frontend/001-ui-component-architecture.md)
- [002-data-fetching-and-state-management.md](https://github.com/Rafi-Darussalam/swith/blob/docs/plan-frontend-all-user-stories/docs/03-system-design/09-frontend/002-data-fetching-and-state-management.md)

### Design system
- [005-product-imagery.md](https://github.com/Rafi-Darussalam/swith/blob/docs/plan-frontend-all-user-stories/docs/03-system-design/11-design-system/005-product-imagery.md)
- [006-interaction-and-accessibility.md](https://github.com/Rafi-Darussalam/swith/blob/docs/plan-frontend-all-user-stories/docs/03-system-design/11-design-system/006-interaction-and-accessibility.md)
- [007-product-ui-guidance.md](https://github.com/Rafi-Darussalam/swith/blob/docs/plan-frontend-all-user-stories/docs/03-system-design/11-design-system/007-product-ui-guidance.md)

### Frontend plan
- [plan-frontend-all-user-stories.md](https://github.com/Rafi-Darussalam/swith/blob/docs/plan-frontend-all-user-stories/docs/04-development/plan-frontend-all-user-stories.md)
