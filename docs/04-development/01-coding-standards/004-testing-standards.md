# Standar Pengujian (*Testing Standards*)

## 12. Standar Pengujian

### 12.1 Kategori Pengujian

- **Unit Test (Vitest):** Menguji fungsi murni, skema validasi Zod, dan utilitas bisnis secara terisolasi.
- **Integration Test (Vitest):** Menguji interaksi antar modul, misalnya logika layanan dengan database uji atau mock adapter.
- **End-to-End Test (Playwright):** Menguji alur pengguna nyata pada aplikasi Next.js (`e2e/`).

### 12.2 Unit Test

- Penamaan file mengikuti pola `<subjek>.test.ts` atau `<subjek>.test.tsx`.
- Setiap tes **HARUS** deterministik dan tidak bergantung pada jaringan eksternal.

### 12.3 Integration Test

- Gunakan data uji yang terisolasi dan bersihkan state setelah pengujian selesai.

### 12.4 End-to-End Test

- Fokus pada alur kritis (autentikasi, pembuatan listing, transaksi escrow, permintaan barang gratis).
- Gunakan *role-based locator* (`getByRole`, `getByLabel`) alih-alih selector CSS yang rapuh.

### 12.5 Struktur & Desain Test

- Gunakan pola **Arrange – Act – Assert** agar skenario mudah dibaca.
- Hindari `.only` atau `.skip` pada kode yang di-commit.

### 12.6 Mocking & Isolasi

- Mock hanya batas eksternal (mis. payment gateway, layanan email/storage), bukan logika internal yang sedang diuji.
- Setiap test case **HARUS** dapat dijalankan secara independen tanpa bergantung pada urutan eksekusi test lain.

### 12.7 Coverage

- Prioritaskan cakupan pengujian pada logika bisnis inti, validasi keamanan, dan alur transaksi kritis daripada mengejar angka persentase semata.
