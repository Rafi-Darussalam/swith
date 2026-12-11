# swith

Aplikasi web berbasis Next.js untuk proyek **swith**.

## Tech Stack

- **Framework:** Next.js 16 (`next@16.5.0`)
- **UI Library:** React 19 (`react@19.3.1`, `react-dom@19.3.1`)
- **Bahasa:** TypeScript 5
- **Styling:** Tailwind CSS v4 (`@tailwindcss/turbopack`, `tailwindcss@4.3.3`)
- **Package Manager:** `pnpm` (`pnpm@11.22.0`)

## Memulai

1. Instal dependensi:

```bash
pnpm install
```

2. Jalankan server pengembangan:

```bash
pnpm dev
```

3. Buka [http://localhost:3000](http://localhost:3000) di browser.

## Skrip yang Tersedia

| Perintah     | Deskripsi                                            |
| ------------ | ---------------------------------------------------- |
| `pnpm dev`   | Menjalankan server pengembangan Next.js (`next dev`) |
| `pnpm build` | Membangun aplikasi untuk produksi (`next build`)     |
| `pnpm start` | Menjalankan server produksi (`next start`)           |

## Struktur Proyek

```text
├── docs/                  # Dokumentasi sistem & Architecture Decision Records (ADR)
├── public/                # Aset statis
├── src/
│   └── app/               # App Router, halaman, layout, dan styling global
├── next.config.ts         # Konfigurasi Next.js
├── package.json           # Dependensi dan skrip proyek
└── tsconfig.json          # Konfigurasi TypeScript
```

## Dokumentasi Arsitektur

Keputusan arsitektur proyek didokumentasikan pada direktori [docs/03-system-design/08-adr/](docs/03-system-design/08-adr/).
