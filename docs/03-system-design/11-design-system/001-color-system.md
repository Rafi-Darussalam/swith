# Color System

**Parent:** [Design System](./README.md)  
**Status:** Working foundation / ready for page-level validation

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
