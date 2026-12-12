# Panduan Code Review

## 1. Tujuan

Dokumen ini menjadi acuan peninjauan (*code review*) pada repositori **Swith** untuk menjaga kualitas kode, konsistensi arsitektur, keamanan, dan keandalan aplikasi.

## 2. Fokus Utama Reviewer

1. **Kebenaran Logika & Ruang Lingkup**
   - Apakah perubahan menyelesaikan masalah sesuai deskripsi PR?
   - Apakah ada efek samping pada alur bisnis lain (mis. stok, status pesanan, escrow)?
2. **Keselarasan Arsitektur**
   - Apakah batas antara Server Components, Client Components, Server Actions, dan Route Handlers sesuai `docs/03-system-design/`?
   - Apakah komponen di `src/components/ui/` bebas dari logika bisnis?
3. **Keamanan & Validasi**
   - Apakah input divalidasi dengan skema Zod (`strict()`) di batas server?
   - Apakah pengecekan autentikasi & otorisasi (RBAC Pemasok/Peminta/Admin) diterapkan dengan benar?
   - Tidak ada kredensial, secret, atau data sensitif yang terekspos ke klien/log.
4. **Kualitas Kode & Standar**
   - Selaras dengan `01-coding-standards/` (type safety, error handling eksplisit, tidak ada duplikasi logika).
   - Perubahan skema Prisma disertai migrasi dan tidak memicu query N+1.
5. **Pengujian**
   - Perubahan logika bisnis memiliki unit/integration test (Vitest) atau E2E test (Playwright) yang memadai.

## 3. Etika & Cara Memberikan Masukan

- Berikan komentar yang **spesifik, konstruktif, dan berfokus pada kode**, bukan pada individu.
- Bedakan antara **blocking** (wajib diperbaiki sebelum merge, mis. bug, celah keamanan, pelanggaran kontrak) dan **non-blocking / nit** (saran gaya atau peningkatan minor).
- Jelaskan *mengapa* suatu perubahan disarankan, bukan hanya *apa* yang harus diubah.
