# Typography

**Parent:** [Design System](./README.md)  
**Status:** Working foundation / ready for page-level validation

## 4. Typography

### 4.1 Typeface

**Primary typeface: Geist Sans**  
**Technical/monospace typeface: Geist Mono**

Pertahankan font yang sudah diimpor melalui `next/font/google` di `src/app/layout.tsx`. Geist dipilih karena sudah menjadi bagian repository dan memiliki karakter yang sesuai dengan interface modern, presisi, dan mudah dibaca.

Gunakan Geist Sans untuk hampir seluruh UI, termasuk heading, body, form, harga, dan navigasi. Geist Mono hanya untuk data yang memang mendapat manfaat dari karakter monospace, misalnya ID transaksi, kode referensi, atau identifier teknis.

### 4.2 Typography scale

Skala berikut adalah rekomendasi Swith untuk mobile-first marketplace. Ukuran ditulis sebagai `font-size / line-height`.

| Style | Size / line-height | Weight | Usage |
|---|---:|---:|---|
| Display | 32 / 40 px | 600 | Hero headline (gunakan seperlunya) |
| Page title | 24 / 32 px | 600 | Judul halaman |
| Section title | 20 / 28 px | 600 | Judul section |
| Card/product title | 16 / 24 px | 600 | Nama material/produk |
| Body large | 16 / 24 px | 400 | Deskripsi yang perlu dibaca lebih lama |
| Body | 14 / 20 px | 400 | Default UI copy |
| Body emphasis | 14 / 20 px | 500 | Informasi penting dalam body |
| Supporting | 13 / 18 px | 400 | Informasi sekunder |
| Caption/metadata | 12 / 16 px | 500 | Timestamp, label singkat, helper text ringkas |
| Control label | 14 / 20 px | 500 | Button, input label, tab, navigation |

**Rules:**

- Default UI body menggunakan 14px/20px; gunakan 16px/24px untuk deskripsi panjang atau teks yang memerlukan kenyamanan baca lebih tinggi.
- Jangan menggunakan 12px untuk informasi penting, harga, instruksi utama, atau error message.
- Gunakan 600 untuk heading dan penekanan utama; jangan membuat semua teks bold.
- Gunakan sentence case untuk judul dan label.
- Hindari all caps kecuali singkatan yang memang lazim.
- Hindari negative letter-spacing berlebihan. Untuk display headline, tracking sedikit rapat boleh diuji; body text dan label tetap normal.

### 4.3 Numbers and pricing

Informasi harga dan kuantitas adalah data penting pada marketplace.

- Aktifkan tabular numerals untuk harga, jumlah stok, total pembayaran, dan angka yang dibandingkan secara vertikal.
- Gunakan satuan yang eksplisit: `Rp15.000 / meter`, `250 kg`, `12 lembar`.
- Pastikan pemisah ribuan dan format Rupiah konsisten.
- Jangan menggunakan Geist Mono untuk harga kecuali ada alasan visual/teknis yang jelas.

Contoh CSS jika diperlukan:

```css
.numeric {
  font-variant-numeric: tabular-nums;
}
```

### 4.4 Repository implementation note

Audit menemukan:

- `src/app/layout.tsx` mengimpor `Geist` dan `Geist_Mono` dengan variable `--font-geist-sans` dan `--font-geist-mono`.
- `src/app/globals.css` saat ini memetakan `--font-sans: var(--font-sans)`, yang tampak self-referential.

Rekomendasi mapping yang perlu diverifikasi saat implementasi:

```css
@theme inline {
  --font-sans: var(--font-geist-sans);
  --font-mono: var(--font-geist-mono);
}
```

Setelah itu periksa computed style pada `html`/`body` dan pastikan utility `font-sans` benar-benar menggunakan Geist Sans. Jangan menganggap font berfungsi hanya karena font telah di-import.

---
