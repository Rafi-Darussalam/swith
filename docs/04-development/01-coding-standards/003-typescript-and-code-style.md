# TypeScript, UI, Akses Data, API, dan Error Handling

## 6. Bahasa dan Keamanan Tipe (*Type Safety*)

- Gunakan TypeScript dalam mode `strict`.
- **TIDAK BOLEH** menggunakan `any`; gunakan `unknown` lalu lakukan *type narrowing* secara eksplisit.
- Hindari *non-null assertion* (`!`) dan *type assertion* (`as`) tanpa alasan yang jelas; utamakan validasi atau *type guard*.
- Gunakan `const` secara default, `let` hanya jika nilai berubah, dan **TIDAK PERNAH** `var`.

## 7. Komponen dan Kode UI

- Gunakan *function components* (arrow function yang di-assign ke `const` sesuai aturan linter proyek).
- Pisahkan *Server Components* (pengambilan data awal) dari *Client Components* (`"use client"` hanya jika butuh interaktivitas/state browser).
- Gunakan elemen HTML semantik (`<button>`, `<nav>`, `<main>`) dan pastikan aksesibilitas (label input, `alt` gambar, navigasi keyboard).

## 8. Akses Data dan Persistensi

- Seluruh akses database **HARUS** melalui `prisma` dari `src/lib/prisma.ts`.
- Hindari query di dalam loop (masalah N+1); gunakan `include`, `select`, atau batch query.
- Gunakan transaksi Prisma (`prisma.$transaction`) untuk operasi mutasi yang harus atomik (mis. pembuatan pesanan dan pengurangan stok).

## 9. API dan Validasi Input

- Seluruh input dari klien (Server Actions, Route Handlers, query params) **HARUS** divalidasi di server menggunakan skema **Zod** (`strict()`).
- Jangan pernah mempercayai ID pengguna atau peran dari payload klien; ambil dari sesi terautentikasi di server.

## 10. Operasi Asinkron

- Selalu gunakan `async/await` dan pastikan setiap Promise di-`await` dengan benar.
- Hindari menjalankan operasi independen secara berurutan jika dapat dijalankan paralel dengan `Promise.all`.

## 11. Penanganan Error (*Error Handling*)

- Tangani error secara eksplisit pada batas IO, database, dan API eksternal.
- Lempar objek `Error` dengan pesan yang deskriptif; jangan pernah menelan error secara diam-diam (*silent catch*).
- Jangan membocorkan stack trace atau detail internal database ke respons klien.
