# Shape and Elevation

**Parent:** [Design System](./README.md)  
**Status:** Working foundation / ready for page-level validation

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
