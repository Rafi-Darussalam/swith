# Spacing and Layout

**Parent:** [Design System](./README.md)  
**Status:** Working foundation / ready for page-level validation

## 5. Spacing system

### 5.1 Base unit

Gunakan **4px base unit** dengan **8px sebagai ritme utama**. Tailwind CSS v4 menggunakan spacing theme variable yang secara default berbasis `0.25rem` (umumnya 4px pada root 16px). Swith memakai skala Tailwind yang ada; dokumen ini menetapkan nilai yang disarankan, bukan membuat spacing engine baru.

### 5.2 Approved spacing values

| Token/reference | Value | Usage guidance |
|---|---:|---|
| `1` | 4px | Jarak sangat dekat, icon ke label |
| `2` | 8px | Gap elemen yang sangat terkait |
| `3` | 12px | Gap item dalam kelompok kecil |
| `4` | 16px | Default component padding dan page gutter mobile |
| `5` | 20px | Padding surface yang lebih lega |
| `6` | 24px | Antar-kelompok informasi |
| `8` | 32px | Antar-section dalam halaman |
| `10` | 40px | Section spacing besar |
| `12` | 48px | Section spacing desktop |
| `16` | 64px | Separation besar / landing page |

Nilai selain daftar ini boleh digunakan ketika diperlukan, tetapi hindari arbitrary spacing yang tidak memiliki pola.

### 5.3 Responsive layout guidance

| Property | Mobile | Tablet | Desktop |
|---|---:|---:|---:|
| Horizontal page gutter | 16px | 24px | 32px |
| Card internal padding | 16px | 16–20px | 20px |
| Product grid gap | 12px | 16px | 20px |
| Section gap | 32px | 40px | 48px |
| Form field vertical gap | 16px | 16px | 16–20px |

Ini adalah starting point. Uji pada viewport sempit, perangkat mobile umum, tablet, dan desktop. Jangan memaksa dua kolom katalog jika lebar konten membuat foto atau informasi produk terlalu sempit.

### 5.4 Grouping rule

Gunakan jarak untuk menunjukkan relasi:

- Elemen yang saling terkait memiliki jarak lebih dekat.
- Kelompok informasi yang berbeda memiliki jarak lebih besar.
- Section utama dipisahkan dengan whitespace, bukan harus selalu dengan card.
- Gunakan separator/border hanya ketika membantu membedakan area atau data.

Whitespace harus memperjelas hierarki, bukan membuat halaman terasa kosong.

---

## 8. Layout & responsive foundations

### 8.1 Mobile-first layout

- Mulai dari satu kolom untuk alur yang memerlukan fokus, seperti checkout dan detail order.
- Katalog dapat menggunakan dua kolom pada lebar mobile yang memadai, tetapi prioritaskan keterbacaan nama, harga, dan gambar.
- Detail produk: informasi utama dan CTA harus mudah ditemukan tanpa scrolling berlebihan.
- Desktop boleh memanfaatkan grid lebih lebar dan layout dua kolom, tetapi jangan mengubah urutan prioritas informasi.

### 8.2 Breakpoints

Gunakan breakpoint default Tailwind sebagai starting point, kecuali pengujian layout menunjukkan kebutuhan berbeda:

| Breakpoint | Default width | Intent |
|---|---:|---|
| `sm` | 640px | Layout mobile lebar / small tablet |
| `md` | 768px | Tablet |
| `lg` | 1024px | Small desktop / layout dua kolom |
| `xl` | 1280px | Desktop lebar |
| `2xl` | 1536px | Extra-wide |

Breakpoint adalah alat responsif, bukan target device yang kaku. Uji pada konten riil dan ukuran viewport di antaranya.

### 8.3 Content width

- Gunakan container yang terbaca dan tidak melebar tanpa batas.
- Untuk halaman katalog desktop, pertimbangkan maximum content width sekitar 1200px sebagai starting point.
- Untuk form, checkout, dan teks panjang, gunakan lebar yang lebih terbatas daripada katalog.
- Tentukan grid dan container berdasarkan kebutuhan halaman saat page design dibuat.

---
