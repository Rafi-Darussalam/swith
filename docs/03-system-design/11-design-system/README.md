# Swith Design System

**Version:** 0.1  
**Status:** Working foundation / ready for page-level validation  
**Product:** Swith — marketplace material surplus dan barang layak pakai untuk UMKM  
**Platform:** Mobile-first web

Dokumentasi ini memecah fondasi desain menjadi topik yang berdiri sendiri agar mudah dipelihara, dibaca manusia, dan dimuat secara selektif oleh AI. Gunakan halaman ini sebagai peta navigasi; buka hanya dokumen yang relevan dengan tugas yang sedang dikerjakan.

## Reading guide

| Dokumen | Isi | Baca ketika |
|---|---|---|
| [001 — Color system](./001-color-system.md) | Brand primary, neutral palette, semantic status colors, dark mode | Membuat atau mereview warna, status, dan theme tokens |
| [002 — Typography](./002-typography.md) | Font, type scale, hierarchy, pricing/numeric styles | Mengatur teks, heading, harga, dan metadata |
| [003 — Spacing and layout](./003-spacing-and-layout.md) | Spacing scale, responsive gutters, breakpoints, content width | Menyusun layout, grid, spacing, dan responsive behavior |
| [004 — Shape and elevation](./004-shape-and-elevation.md) | Radius, borders, shadows, elevation levels | Membuat card, surface, control, dan overlay |
| [005 — Product imagery](./005-product-imagery.md) | Image direction, crop, aspect ratios | Menangani foto produk dan media katalog |
| [006 — Interaction and accessibility](./006-interaction-and-accessibility.md) | UI states, WCAG target, forms, transaction clarity | Membuat kontrol, form, feedback, dan accessibility review |
| [007 — Product UI guidance](./007-product-ui-guidance.md) | Information hierarchy and UI language | Mendesain listing, detail produk, transaksi, dan copy |
| [008 — Implementation and validation](./008-implementation-and-validation.md) | Repository alignment, implementation checklist, validation plan, references | Mengimplementasikan atau mengevaluasi fondasi |

## How to use these documents

1. Mulai dari dokumen topik yang relevan; tidak perlu membaca seluruh folder untuk setiap perubahan UI.
2. Gunakan token dan semantic roles yang dijelaskan di sini, bukan nilai visual ad hoc.
3. Bedakan keputusan **Established**, **Recommended**, dan **To validate**. Rekomendasi belum otomatis menjadi keputusan final.
4. Jika implementasi repository berbeda dari dokumen, periksa apakah kode atau dokumentasi yang perlu diperbarui sebelum mengubah keduanya.
5. Perubahan lintas topik harus memperbarui dokumen terkait dan tautan pada index ini.

## Scope boundary

Dokumen ini menetapkan fondasi visual dan aturan penggunaan UI. Ini bukan component library, spesifikasi per halaman, atau pengganti dokumentasi teknis shadcn/ui. Detail komponen dan pola halaman ditetapkan pada desain/implementasi masing-masing.

---

## 0. Tujuan dokumen

Dokumen ini menetapkan fondasi visual dan aturan penggunaan UI Swith agar desain dan development memiliki acuan yang sama. Dokumen ini **bukan component library**, bukan spesifikasi setiap halaman, dan bukan pengganti dokumentasi teknis shadcn/ui.

Prinsip implementasinya:

- Gunakan fondasi yang sudah tersedia di repository: shadcn/ui, Base UI, Tailwind CSS v4, dan Lucide.
- Dokumentasikan keputusan desain yang perlu konsisten lintas halaman.
- Biarkan bentuk komponen konkret berkembang saat page design dan development.
- Validasi token melalui halaman nyata sebelum menyebutnya final.

### Status keputusan

| Status | Arti |
|---|---|
| **Established** | Sudah disepakati dalam product/design discovery. |
| **Recommended** | Rekomendasi awal berdasarkan audit repository dan riset. |
| **To validate** | Perlu diuji pada desain halaman dan implementasi nyata. |

---

## 1. Product & experience context

### 1.1 Product positioning

Swith adalah marketplace circular economy B2B yang membantu peminta—terutama UMKM dan pengrajin—menemukan material surplus atau barang layak pakai dari pemasok.

Swith harus terasa seperti **marketplace yang praktis dan terpercaya**, dengan kualitas visual produk SaaS modern. Circular economy menjadi konteks dan nilai pembeda, bukan dekorasi visual yang mengganggu tugas utama pengguna.

### 1.2 Prioritas pengguna

1. **Primary:** Peminta barang (UMKM/pengrajin/pengguna yang mencari material).
2. **Secondary:** Pemasok barang.
3. **Supporting:** Admin/verifikator.

Pengalaman peminta menjadi acuan pertama dalam menyusun hierarki informasi, navigasi, katalog, detail produk, dan transaksi. Pengalaman pemasok dan admin tetap perlu konsisten, tetapi bukan fokus optimasi MVP pada tahap awal.

### 1.3 MVP experience priority

Alur utama yang menjadi dasar validasi visual:

1. Membuka homepage/katalog.
2. Mencari material dan menggunakan filter.
3. Membuka detail material.
4. Melanjutkan pembelian barang berbayar.
5. Memahami status transaksi dan riwayat pesanan.

Barang gratis tetap didukung sebagai alur sekunder. Supplier dashboard dan admin flow termasuk supporting scope dengan prioritas lebih rendah.

### 1.4 Design personality

- Trustworthy
- Clean
- Premium
- Modern
- Approachable untuk pengguna UMKM

**Reference principles:**

- Stripe: penggunaan warna dan penyajian informasi yang terstruktur.
- Linear: hierarki informasi dan ketenangan visual.
- Vercel: presisi tipografi dan konsistensi sistem.
- Notion: whitespace dan ritme konten.

Referensi digunakan untuk mempelajari prinsip, bukan menyalin tampilan atau identitas visual produk lain.

### 1.5 Core design principle

> **Content leads. Design supports.**

Barang, harga, ketersediaan, kondisi, dan informasi transaksi harus lebih mudah dipahami daripada dekorasi interface. Kualitas visual datang dari konsistensi, kejelasan, dan ketelitian.

---

## 2. Design principles

### 2.1 Product-first

- Foto dan informasi material menjadi pusat katalog.
- Nama produk, harga, satuan, stok, dan lokasi mudah dipindai.
- Jangan menyembunyikan informasi penting di balik dekorasi atau interaksi yang tidak perlu.

### 2.2 Trust through clarity

- Tampilkan harga beserta satuannya (contoh: Rp15.000/meter), bukan angka tanpa konteks.
- Tampilkan kondisi, kuantitas, ketersediaan, dan lokasi dengan label yang jelas.
- Status verifikasi pemasok dan status transaksi harus eksplisit.
- Jangan menggunakan warna saja untuk mengkomunikasikan status.

### 2.3 Familiar marketplace patterns

- Gunakan pola pencarian, filter, katalog, detail produk, cart/checkout, dan riwayat transaksi yang familier.
- Hindari kompleksitas dashboard enterprise jika tidak membantu tugas pengguna.
- Gunakan Bahasa Indonesia yang lugas; istilah teknis boleh tetap dalam Bahasa Inggris jika lazim di tim development.

### 2.4 Calm and focused visual language

- Neutral surfaces menjadi dasar.
- Satu warna primary menjadi aksen identitas dan interaksi utama.
- Whitespace membentuk kelompok informasi.
- Border diprioritaskan sebelum shadow.
- Hindari gradient, ornamen, dan rounded surfaces yang tidak punya fungsi.

### 2.5 Mobile-first, not mobile-only

- Mulai dari layout layar kecil, lalu perluas pada breakpoint yang lebih besar.
- Pertahankan keterbacaan dan kemudahan tap.
- Jangan hanya mengecilkan layout desktop untuk membuat versi mobile.

---
