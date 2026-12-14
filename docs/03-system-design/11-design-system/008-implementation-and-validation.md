# Implementation and Validation

**Parent:** [Design System](./README.md)  
**Status:** Working foundation / ready for page-level validation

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
