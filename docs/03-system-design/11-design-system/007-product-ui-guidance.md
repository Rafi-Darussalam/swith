# Product UI Guidance

**Parent:** [Design System](./README.md)  
**Status:** Working foundation / ready for page-level validation

## 11. Swith-specific information hierarchy

Bagian ini bukan component specification. Ini aturan untuk membantu designer dan developer menjaga prioritas informasi lintas halaman.

### 11.1 Product listing

Urutan prioritas yang direkomendasikan:

1. Foto material.
2. Nama material.
3. Harga + satuan.
4. Ketersediaan/stok.
5. Lokasi.
6. Status pemasok/atribut kepercayaan jika relevan.

Jangan membuat semua metadata memiliki emphasis yang sama dengan nama dan harga.

### 11.2 Product detail

Fokus utama adalah material yang ditawarkan. Informasi pemasok mendukung keputusan dan kepercayaan, tetapi tidak boleh menggeser detail barang dari fokus utama.

Informasi yang perlu mudah ditemukan:

- Foto dan nama material.
- Harga per satuan atau label gratis.
- Kondisi material.
- Kuantitas/stok.
- Minimum pembelian jika berlaku.
- Lokasi pemasok.
- Deskripsi dan penggunaan yang disarankan.
- Status verifikasi pemasok.
- CTA sesuai jenis transaksi.

### 11.3 Paid transaction

Transaksi berbayar menjadi alur demo utama MVP. Desain harus memberi kejelasan pada:

- Ringkasan barang dan kuantitas.
- Harga per satuan.
- Biaya lain jika berlaku.
- Total pembayaran.
- Instruksi dan status pembayaran.
- Tahapan pemrosesan/pengiriman/pengambilan yang memang didukung produk.
- Riwayat serta detail transaksi.

### 11.4 Free-item request

Barang gratis merupakan alur sekunder dengan pola berbeda. Jangan menyalin checkout berbayar secara mentah jika proses bisnisnya berupa pengajuan, persetujuan, dan koordinasi pengambilan.

---

## 12. UI content & language

- Bahasa utama interface: Bahasa Indonesia.
- Istilah teknis yang umum di tim dapat menggunakan Bahasa Inggris dalam dokumentasi engineering.
- Gunakan label tindakan yang spesifik: `Ajukan permintaan`, `Lanjut ke pembayaran`, `Lihat pesanan`.
- Hindari CTA generik seperti `Submit` atau `Process` pada interface pengguna.
- Hindari bahasa marketing berlebihan pada informasi transaksi.
- Format mata uang menggunakan Rupiah (`Rp`) secara konsisten.
- Gunakan istilah yang sama untuk entitas dan status yang sama di seluruh halaman.

---
