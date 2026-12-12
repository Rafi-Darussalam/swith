# SWITH — Design System Foundations

**Version:** 0.1  
**Status:** Working foundation / ready for page-level validation  
**Product:** Swith — marketplace material surplus dan barang layak pakai untuk UMKM  
**Primary platform:** Mobile-first web  
**Audience:** Product designer, UI designer, frontend developer, dan tim produk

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

## 3. Color system

### 3.1 Strategy

**Established direction:** gunakan neutral foundation dari shadcn/ui, ditambah **satu brand primary color**. Jangan membangun palet brand berlapis yang tidak diperlukan.

Repository saat ini sudah menggunakan:

- `baseColor: "neutral"`
- `cssVariables: true`
- Tailwind CSS v4
- Semantic CSS variables dari shadcn

Pertahankan pendekatan tersebut. Komponen harus menggunakan semantic tokens seperti `bg-background`, `text-foreground`, `bg-primary`, `text-primary-foreground`, `border-border`, dan `ring-ring`, bukan mengunci warna hex langsung pada setiap komponen.

### 3.2 Brand primary — recommended

| Token | Value | Role |
|---|---|---|
| Brand primary | `#0F6B5F` | Primary CTA, selected navigation, active controls, key links, dan brand emphasis |
| OKLCH equivalent (approx.) | `oklch(0.475 0.082 181)` | CSS theme value |
| Primary foreground | `#FFFFFF` | Teks/icon di atas primary |

**Rationale:** Deep Petrol Teal dipilih sebagai satu aksen yang berada di antara karakter biru yang profesional dan hijau yang relevan dengan circular economy. Ini bukan klaim bahwa teal otomatis membangun trust; pemilihannya merupakan keputusan visual-kontekstual untuk menghubungkan marketplace B2B dan pemanfaatan ulang material.

Perhitungan kontras awal untuk `#FFFFFF` di atas `#0F6B5F` adalah sekitar **6.39:1**, sehingga melewati ambang WCAG AA 4.5:1 untuk teks normal. Kontras tetap harus dicek ulang setelah warna dipasang sebagai CSS token dan diuji pada seluruh state.

### 3.3 Neutral foundation

Gunakan neutral theme shadcn sebagai sumber warna utama untuk:

| Semantic token | Penggunaan |
|---|---|
| `background` / `foreground` | Latar halaman dan teks utama |
| `card` / `card-foreground` | Surface konten dan teks di atasnya |
| `popover` / `popover-foreground` | Dropdown, menu, popover |
| `secondary` / `secondary-foreground` | Surface sekunder dan kontrol sekunder |
| `muted` / `muted-foreground` | Informasi pendukung dan surface low-emphasis |
| `accent` / `accent-foreground` | Hover/selected surface sesuai konteks |
| `border` | Garis pemisah dan batas komponen |
| `input` | Border input |
| `ring` | Focus ring |
| `destructive` | Error dan tindakan destruktif |

Jangan menetapkan hex baru untuk setiap surface tanpa kebutuhan. Biarkan neutral tokens menjadi fondasi konsisten.

### 3.4 Semantic status colors

shadcn menyediakan token dasar, termasuk `destructive`. Tambahkan token status seperlunya agar status bisnis tidak dipaksa memakai brand primary.

| Status | Background | Foreground | Contoh penggunaan |
|---|---|---|---|
| Success | `#DCFCE7` | `#166534` | Pembayaran berhasil, pesanan selesai, verifikasi disetujui |
| Warning | `#FEF3C7` | `#854D0E` | Menunggu pembayaran, membutuhkan tindakan, stok terbatas |
| Destructive | `#FEE2E2` | `#B91C1C` | Transaksi gagal, dibatalkan, tindakan destruktif |
| Information | `#DBEAFE` | `#1D4ED8` | Informasi, petunjuk, update non-kritis |

Pasangan warna di atas memiliki rasio kontras teks/background lebih dari 4.5:1 pada pengukuran awal. Tetap lakukan pemeriksaan akhir setelah implementasi.

**Aturan status:**

- Selalu sertakan label teks; icon boleh menjadi pendukung.
- Jangan menyatakan status hanya dengan warna.
- Status transaksi harus konsisten di detail pesanan, riwayat, notifikasi, dan dashboard.
- Jangan menggunakan success green untuk CTA hanya karena tampak positif; primary CTA tetap menggunakan brand primary.

### 3.5 Recommended token mapping

Contoh arah konfigurasi, bukan instruksi untuk menimpa seluruh file CSS saat ini:

```css
:root {
  /* Existing shadcn neutral tokens remain the base. */
  --primary: oklch(0.475 0.082 181);
  --primary-foreground: oklch(0.985 0 0);

  --success: #DCFCE7;
  --success-foreground: #166534;
  --warning: #FEF3C7;
  --warning-foreground: #854D0E;
  --info: #DBEAFE;
  --info-foreground: #1D4ED8;
}

@theme inline {
  --color-success: var(--success);
  --color-success-foreground: var(--success-foreground);
  --color-warning: var(--warning);
  --color-warning-foreground: var(--warning-foreground);
  --color-info: var(--info);
  --color-info-foreground: var(--info-foreground);
}
```

`destructive` tetap menggunakan semantic token shadcn yang sudah ada, kecuali audit visual menunjukkan kebutuhan perubahan. Sebelum menambahkan token ke `globals.css`, cek nama token yang sudah tersedia agar tidak menduplikasi deklarasi.

### 3.6 Dark mode

Light mode menjadi prioritas MVP. Struktur semantic tokens harus tetap memungkinkan dark mode di masa depan dengan mendefinisikan pasangan nilai di `.dark`. Jangan menyatakan dark mode selesai atau otomatis tersedia hanya karena shadcn digunakan; dibutuhkan token dark theme, theme provider/toggle, dan visual QA.

---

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

## 6. Shape, radius & borders

### 6.1 Radius strategy

Gunakan pendekatan **soft geometric**: sudut cukup lembut untuk UI modern, tetapi tidak terlalu rounded sehingga semua elemen terasa seperti pill atau bubble.

Repository saat ini menetapkan:

```css
--radius: 0.625rem; /* 10px */
```

Pertahankan root radius ini sebagai baseline. shadcn menurunkan radius tokens lain dari satu nilai root.

### 6.2 Radius scale

Dengan formula radius scale shadcn yang sudah ada di `globals.css`:

| Token | Formula | Effective value (approx.) | Usage |
|---|---|---:|---|
| `radius-sm` | `--radius * 0.6` | 6px | Compact badge / small surface |
| `radius-md` | `--radius * 0.8` | 8px | Inputs, buttons, compact controls |
| `radius-lg` | `--radius` | 10px | Product cards, standard surfaces |
| `radius-xl` | `--radius * 1.4` | 14px | Dialog/panel besar |
| `radius-2xl` | `--radius * 1.8` | 18px | Exceptional large container |
| `radius-3xl` | `--radius * 2.2` | 22px | Use sparingly |
| `radius-4xl` | `--radius * 2.6` | 26px | Use sparingly |
| `rounded-full` | Full | 9999px | Avatar, circular indicators, pill when justified |

Jangan menggunakan radius terbesar pada semua card. Pilih token berdasarkan fungsi dan ukuran surface.

### 6.3 Border rules

- Default border: 1px menggunakan semantic `border`.
- Input: gunakan border yang terlihat jelas pada background.
- Card: gunakan border halus bila perlu membedakan card dari canvas.
- Divider: gunakan untuk memisahkan kelompok data, bukan sebagai dekorasi.
- Jangan menggabungkan border tegas, shadow besar, dan radius besar pada satu surface kecuali ada alasan interaksi yang kuat.

---

## 7. Elevation & shadow

### 7.1 Strategy

**Border-first, shadow-second.** Elevation menunjukkan lapisan dan prioritas interaksi, bukan hiasan.

### 7.2 Elevation levels

| Level | Treatment | Typical usage |
|---|---|---|
| E0 — Canvas | Background tanpa shadow | Page background, section normal |
| E1 — Default surface | Surface + optional 1px border, no shadow | Product card, content panel, information group |
| E2 — Raised | Subtle shadow (`shadow-sm` atau setara) | Sticky action surface, floating utility, hover emphasis jika perlu |
| E3 — Overlay | Shadow lebih kuat (`shadow-md`/`shadow-lg`) | Dropdown, popover, dialog, modal, menu |

### 7.3 Usage rules

- Product card normal tidak membutuhkan shadow permanen.
- Hover state boleh menggunakan perubahan border/surface; shadow hanya jika memberi feedback yang jelas.
- Button dan input umumnya flat.
- Overlay harus terlihat terpisah dari konten di belakangnya.
- Hindari shadow blur besar pada semua komponen.
- Dalam dark mode, jangan mengandalkan shadow saja untuk separation; gunakan perbedaan surface/border.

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

## 9. Product imagery direction

### 9.1 Direction

Foto produk harus **tertata, jelas, dan memiliki background bersih**. Visual produk adalah konten utama, jadi foto perlu konsisten dan tidak bersaing dengan aksen interface.

### 9.2 Image rules

- Pilih background netral dan pencahayaan yang cukup.
- Tampilkan material secara utuh dan mudah dikenali.
- Pertahankan tekstur, warna, kondisi, dan skala material secara jujur.
- Gunakan rasio gambar yang konsisten dalam satu konteks listing.
- Default `object-fit: contain` untuk material dengan bentuk tidak beraturan atau ketika seluruh objek perlu terlihat.
- Gunakan `cover` jika crop tidak menghilangkan detail penting.
- Jangan memakai filter, manipulasi, atau dekorasi yang membuat kondisi produk tampak berbeda dari aslinya.
- Foto ilustratif tidak boleh disalahartikan sebagai foto barang aktual.

### 9.3 Suggested aspect ratios

| Context | Ratio starting point |
|---|---|
| Product card | 4:3 atau 1:1 |
| Product detail main image | 4:3 |
| Category tile | 1:1 |
| Supplier profile image | 1:1 |

Validasi rasio menggunakan variasi material: kain, kayu, plastik, logam, dan kemasan.

---

## 10. Interaction & accessibility foundations

### 10.1 Interactive states

Setiap kontrol interaktif harus memiliki state yang dirancang dan konsisten:

- Default
- Hover (untuk pointer-capable devices)
- Focus-visible
- Pressed/active
- Disabled
- Loading
- Error
- Success (jika relevan)

Jangan menghilangkan focus indicator. Focus-visible harus mudah ditemukan dan tidak hanya berupa perubahan warna yang sangat halus.

### 10.2 Accessibility target

Target kualitas: **WCAG 2.2 Level AA** untuk alur utama MVP.

- Teks normal: contrast ratio minimal 4.5:1.
- Teks besar: minimal 3:1.
- Informasi/status tidak boleh disampaikan dengan warna saja.
- Pastikan navigasi keyboard dan focus order masuk akal.
- Berikan label yang jelas untuk form controls.
- Error message harus menjelaskan apa yang salah dan bagaimana pengguna memperbaikinya.
- Untuk touch UI mobile, targetkan area interaksi sekitar 44×44px atau lebih bila ruang memungkinkan; WCAG 2.2 AA menetapkan kriteria minimum target size 24×24 CSS px dengan pengecualian tertentu.

### 10.3 Forms & transaction clarity

- Label tidak boleh hanya mengandalkan placeholder.
- Tandai field wajib dan opsional dengan jelas.
- Tampilkan format harga dan satuan sebelum konfirmasi.
- Ringkas biaya dan total sebelum pengguna menyelesaikan transaksi.
- Bedakan status menunggu, diproses, berhasil, gagal, dan dibatalkan dengan label eksplisit.

---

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

## 13. Repository alignment & implementation notes

Audit dilakukan pada branch `master` untuk file berikut:

| File | Existing state | Recommendation |
|---|---|---|
| `components.json` | `baseColor: neutral`, `cssVariables: true`, `style: base-nova`, Lucide | Pertahankan fondasi |
| `src/app/globals.css` | Tailwind v4, shadcn theme tokens, root `--radius: 0.625rem` | Pertahankan token structure; atur primary dan semantic status tokens |
| `src/app/layout.tsx` | Geist Sans dan Geist Mono diimpor | Pertahankan font; perbaiki mapping variable jika terkonfirmasi |
| `package.json` | Next.js, React, Tailwind v4, shadcn, Base UI | Selaraskan implementasi dengan dependency yang benar-benar terpasang |

### Implementation checklist

- [ ] Perbaiki/verifikasi `--font-sans` agar mengarah ke `--font-geist-sans`.
- [ ] Pastikan `--font-mono` mengarah ke `--font-geist-mono`.
- [ ] Tetapkan `--primary` dan `--primary-foreground` pada neutral theme.
- [ ] Tambahkan semantic status tokens yang diperlukan (`success`, `warning`, `info`) beserta foreground.
- [ ] Pertahankan `--destructive` dari shadcn kecuali ada alasan untuk menyesuaikan.
- [ ] Pastikan semua UI memakai semantic tokens, bukan nilai warna hard-coded tanpa kebutuhan.
- [ ] Verifikasi kontras warna di browser.
- [ ] Validasi radius dan shadow pada katalog, detail, checkout, dan overlay.
- [ ] Uji responsive layout pada viewport mobile, tablet, dan desktop.
- [ ] Siapkan `.dark` token mapping jika dark mode mulai dikerjakan; dark mode tidak termasuk acceptance criteria MVP saat ini.

**Scope boundary:** dokumen ini tidak mengubah file repository dan tidak membuat komponen. Implementasi dilakukan terpisah setelah fondasi diterapkan dan divalidasi.

---

## 14. Validation plan

Token dan aturan dalam v0.1 belum dianggap final sebelum diuji pada empat konteks berikut:

| Page/context | What to validate |
|---|---|
| Homepage + catalog | Primary color, neutral surfaces, product imagery, card density, search/filter hierarchy |
| Product detail | Typography hierarchy, product image ratio, product data density, supplier trust information, CTA |
| Checkout/payment | Pricing clarity, form labels, error states, summary hierarchy, status colors |
| Order status/history | Semantic status colors, scanability, timeline/data grouping, responsive layout |

### Acceptance criteria for v0.1

- Sistem warna hanya menggunakan neutral foundation, satu brand primary, dan semantic status colors.
- Typography hierarchy dapat diterapkan konsisten di halaman utama dan transaksi.
- Spacing tidak menggunakan arbitrary values tanpa alasan.
- Radius konsisten dengan root token shadcn.
- Shadow hanya digunakan untuk layer yang membutuhkan elevation.
- Informasi produk dan transaksi tetap menjadi prioritas.
- Kontras dan interaction states memenuhi target aksesibilitas yang ditetapkan.
- Designer dan developer dapat menjelaskan token mana yang harus dipakai untuk kebutuhan UI umum.

---

## 15. Source references

### Repository audit

- [Swith — `components.json`](https://github.com/Rafi-Darussalam/swith/blob/master/components.json)
- [Swith — `src/app/globals.css`](https://github.com/Rafi-Darussalam/swith/blob/master/src/app/globals.css)
- [Swith — `src/app/layout.tsx`](https://github.com/Rafi-Darussalam/swith/blob/master/src/app/layout.tsx)
- [Swith — `package.json`](https://github.com/Rafi-Darussalam/swith/blob/master/package.json)

### Official design and implementation references

- [shadcn/ui — Theming](https://ui.shadcn.com/docs/theming)
- [shadcn/ui — Tailwind CSS v4](https://ui.shadcn.com/docs/tailwind-v4)
- [shadcn/ui — components.json](https://ui.shadcn.com/docs/components-json)
- [Vercel — Geist Font](https://vercel.com/font)
- [Vercel — Geist Typography](https://vercel.com/geist/typography)
- [Tailwind CSS — Spacing / Margin](https://tailwindcss.com/docs/margin)
- [Tailwind CSS v4 — spacing theme overview](https://tailwindcss.com/blog/tailwindcss-v4)
- [Atlassian Design System — Foundations](https://atlassian.design/foundations/)
- [Atlassian Design System — Design Tokens](https://atlassian.design/foundations/tokens/design-tokens)
- [W3C — Web Content Accessibility Guidelines (WCAG) 2.2](https://www.w3.org/TR/WCAG22/)

---

## Change log

| Version | Change |
|---|---|
| 0.1 | Initial foundation: product principles, neutral + one primary color strategy, typography, spacing, shape, elevation, responsive guidance, imagery, accessibility, and repository implementation notes. |

