# Struktur Proyek, Penamaan, dan Modul

## 3. Struktur Proyek

- `src/app/`: Halaman, layout, dan Route Handlers Next.js App Router. Route group `(main)` membungkus halaman aplikasi ber-_shell_ (mis. `profile`) tanpa menambah segmen URL; halaman autentikasi (`login`, `register`) berdiri sendiri.
- `src/components/ui/`: Primitif UI `shadcn/ui` (bebas logika bisnis).
- `src/components/shared/`: Komponen UI bersama lintas fitur.
- `src/components/motion/`: Primitif animasi/interaksi reusable (mis. `Dock`), tanpa logika bisnis.
- `src/features/<domain>/`: Komponen, hook, dan logika spesifik domain fitur.
- `src/shared/schemas/`: Skema validasi Zod lintas fitur (klien & Server Actions).
- `src/shared/data/`: Data referensi domain-netral yang dipakai lintas fitur (mis. Region Master).
- `src/lib/`: Utilitas inti dan inisialisasi klien (mis. `prisma.ts`, `utils.ts`).
- `src/types/`: Deklarasi tipe TypeScript global.
- `e2e/`: Pengujian End-to-End menggunakan Playwright.
- `prisma/`: Skema, migrasi, dan seed database.

## 4. Konvensi Penamaan

### 4.1 Aturan Penamaan

- **File & Direktori:** Gunakan `kebab-case` (mis. `order-service.ts`, `create-listing-form.tsx`).
- **Komponen React:** Gunakan `PascalCase` untuk nama komponen (mis. `ListingCard`).
- **Variabel & Fungsi:** Gunakan `camelCase` untuk variabel dan fungsi biasa; gunakan `UPPER_SNAKE_CASE` untuk konstanta tingkat modul.
- **Tipe & Interface:** Gunakan `PascalCase` tanpa awalan `I` (mis. `OrderSummary`, bukan `IOrderSummary`).

### 4.2 Pengecualian Penamaan

- File konvensi Next.js App Router (`page.tsx`, `layout.tsx`, `loading.tsx`, `error.tsx`, `route.ts`).
- File konfigurasi root (`next.config.ts`, `playwright.config.ts`, `vitest.config.ts`, dll.).

## 5. Ekspor dan Modul

- Utamakan *named exports* untuk fungsi, utilitas, dan komponen fitur agar konsisten dan mudah di-refactor.
- Gunakan *default export* hanya jika diwajibkan oleh framework (mis. halaman/layout Next.js dan file konfigurasi).
- Hindari *barrel files* (`index.ts` yang hanya melakukan re-export) di dalam `src/` untuk mencegah *circular dependency* dan menjaga performa bundler.
