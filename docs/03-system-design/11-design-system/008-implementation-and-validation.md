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

## 16. E1 / E3 UI audit implementation record

**Working branch:** `feat/e1-e3-ui-redesign`  
**Audit basis:** current `master`, E1 merged implementation, open E3 pull requests, and the supplied Klarna interface screenshots.

### Existing implementation found

- E1 login and registration forms already used React Hook Form, Zod, server-backed authentication, and password visibility controls.
- E1 requester and supplier profile forms already submitted to server actions and used the region master-data endpoint.
- E1 verification domain service and decision server action already existed.
- Admin home still rendered a generic analytics template with unrelated navigation and placeholder identity.
- Main marketplace home was a placeholder. E3 public listing and detail APIs were present in open PR branches, but their UI was not present on master.

### Changes on the working branch

- Replaced the home placeholder with a responsive public catalog and added a dedicated catalog route.
- Added search, category, listing-type, regency, district, pagination, loading, empty, and error states.
- Added product detail with image selection, stock, price/unit, location, supplier identity, and verification label.
- Integrated the more complete E3 API implementation from the US-301 and US-302 branches into this branch. The implementation retains bounded pagination, deterministic ordering, region validation, safe integer price conversion, and null image fallback when public storage configuration is absent.
- Replaced the generic admin analytics home with the actual supplier verification queue and added a detail/decision flow using the existing verification service and server action.
- Simplified account pages and navigation surfaces. Removed decorative blur/gradient navigation in favor of solid surfaces and borders.
- Added marketplace-specific anti-pattern and page acceptance guidance in this design system.

### Deferred / not yet verified

- US-105 supplier profile revision is not implemented end-to-end in the existing profile service/UI; verified suppliers remain read-only in the current form.
- E3 PR #51 overlaps the listing/detail API files and carries an older service implementation than the fixes in the US-301 branch. It was not copied over the newer implementation.
- The open E3 PRs report merge conflicts against master. Their original PRs have not been merged into master by this branch operation.
- GitHub did not report a workflow run or commit status for the working branch at audit time. Typecheck, Ultracite, unit/integration tests, Playwright, and responsive browser QA remain required before merge.
- Search currently uses case-insensitive substring matching. For large catalog volumes, evaluate PostgreSQL trigram/full-text indexing with measured query plans before adding infrastructure.

