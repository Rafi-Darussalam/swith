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

## 13. Marketplace discovery patterns

The supplied Klarna screenshots are interaction references, not a visual template. Apply only patterns that support Swith's material marketplace:

- Search is a primary entry point and remains easy to find on mobile.
- Product collections use horizontally scrollable rows only when the row represents a meaningful collection; the main catalog remains a scannable grid.
- Category, listing type, and supported region filters stay visible as compact controls. Mobile filters may move into a sheet when the number of controls makes the page crowded.
- Product detail prioritizes the item, price per unit, stock, location, description, and verified supplier information.
- Supplier trust is expressed with a clear text label and a restrained icon, not a collection of decorative badges.
- Do not introduce store cashback, installments, promoted placements, ratings, or seller comparison unless the product requirements and data model support them.

## 14. Anti-pattern review

Avoid the following patterns unless a concrete interaction or information need justifies them:

| Pattern | Review rule |
|---|---|
| Glassmorphism / translucent navigation | Prefer a solid surface and border. Blur is not a substitute for hierarchy. |
| Gradient backgrounds and text | Do not use as decoration. Brand primary is sufficient for emphasis. |
| Excessive rounded cards | Use radius consistently; do not wrap every section in a card. |
| Nested card-in-card layouts | Group with spacing and dividers first. |
| Generic dashboard composition | Swith is a marketplace; prioritize discovery and product information. |
| Decorative icon grids | Icons must clarify a category or action; avoid icon-only decoration. |
| Fake metrics, ratings, promos, or stock urgency | Never invent trust or scarcity signals. Render only data supported by the API. |
| Repeated pill badges | Reserve labels for meaningful states such as free/paid and supplier verification. |
| Unnecessary carousels | Use horizontal scrolling only for distinct curated collections; provide clear overflow affordance. |
| Motion for its own sake | Prefer short state transitions; respect reduced-motion preferences. |
| Hover-only affordances | Every action must remain discoverable and operable on touch and keyboard. |
| Placeholder imagery presented as real product photos | Show an explicit empty-media state instead. |

## 15. Page-level design acceptance

### Catalog (US-301 / US-304)
- Search, category, listing type, and supported region filters are understandable without onboarding.
- Product cards show only available API data; price always includes its unit.
- Empty, loading, error, and populated states are designed.
- Pagination preserves the active filters.
- Product cards have a consistent image ratio and useful text truncation.
- Mobile layout remains readable without forcing desktop density.

### Product detail (US-302 / US-303)
- Gallery does not distort source imagery.
- Item details remain visually primary over supplier metadata.
- Verification is labelled in text.
- Unavailable or invalid IDs have a useful not-found state.
- Transaction actions do not imply an implemented checkout flow where one does not exist.

### Account and verification (E1)
- Login and registration keep forms focused and readable.
- Password visibility controls have accessible names and are keyboard operable.
- Profile forms group identity, location/contact, and supporting documents by task.
- Pending, rejected, and verified states are visually distinct and include explanatory text.
- Read-only states are explicit; disabled controls must not look editable.
- Server validation errors and submission progress remain visible.

