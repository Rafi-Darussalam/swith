# Performa dan Manajemen Dependensi

## 13. Performa

### 13.1 Frontend

- Gunakan komponen `<Image>` dari Next.js untuk optimasi gambar.
- Minimalkan ukuran *Client Bundle* dengan mempertahankan *Server Components* sebagai default.

### 13.2 Database

- Gunakan `select` untuk mengambil kolom yang benar-benar dibutuhkan.
- Pastikan kolom yang sering difilter atau di-join memiliki indeks pada `prisma/schema.prisma`.

### 13.3 Operasi Asinkron

- Jalankan operasi independen secara paralel dengan `Promise.all` agar latensi tidak menumpuk.

### 13.4 Manajemen Sumber Daya

- Gunakan *singleton* `prisma` dari `src/lib/prisma.ts` agar koneksi database tidak bocor saat *hot reload* pengembangan.

## 14. Manajemen Dependensi

- Gunakan `pnpm` sebagai satu-satunya *package manager* (`pnpm-lock.yaml`).
- Hindari menambah dependensi baru jika kebutuhan dapat diselesaikan secara ringkas dengan API standar atau pustaka yang sudah ada.
- Periksa lisensi, ukuran bundle, dan pemeliharaan aktif sebelum menambahkan paket baru.
