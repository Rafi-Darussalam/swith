# Rencana Implementasi Frontend: US-103 (Profil Usaha)

**Story:** `US-103: Profil usaha` (Epic E1: Akun & Verifikasi)  
**Cakupan:** Frontend dan endpoint pendukung US-103 (`src/app/(main)/profile`, `src/features/profile`, `src/components/shared`, `src/app/api/v1/regions`, `src/app/api/v1/files/verification`, `prisma/seed-regions.ts`)  
**Referensi:**
- `docs/02-requirements/002-user-story.md`
- `docs/02-requirements/003-acceptance-criteria.md`
- `docs/03-system-design/06-business-workflows/001-account-and-verification.md`
- `docs/03-system-design/09-frontend/001-ui-component-architecture.md`
- `docs/03-system-design/03-api/002-api-endpoints.md`

---

## 1. Ringkasan Kebutuhan US-103

Fitur pengisian profil untuk pengguna yang sudah login (**Pemasok** dan **Peminta**). **Admin tidak memiliki profil.**

### Berlaku untuk Keduanya
- **Nama:** Teks 2–100 karakter (nama usaha untuk Pemasok; nama usaha/pengrajin untuk Peminta).
- **Wilayah:** Kota/kabupaten dan kecamatan dipilih dari daftar wilayah cakupan (Bandung dan sekitarnya). Pilihan kecamatan bergantung pada kota/kabupaten yang dipilih.
- **Kontak (WhatsApp):** Nomor Indonesia diawali `08`, `+62`, atau `62`. Spasi dan tanda hubung diabaikan; panjang 10–14 digit.
- **Keamanan Rendering (`SR-029`):** Semua teks pengguna dirender sebagai JSX text biasa (tanpa `dangerouslySetInnerHTML`).

### Jalur Pemasok (Butuh Verifikasi Admin)
- **Field wajib:** Nama usaha, jenis usaha (`Pabrik`, `Toko`, `Bengkel`, `Lainnya`), kota/kabupaten, kecamatan, WhatsApp, dan berkas pendukung.
- **Berkas pendukung:** 1–3 berkas (foto tempat usaha atau dokumen usaha seperti NIB). Format **JPG, PNG, atau PDF**, ukuran maksimal **4 MB** per berkas (`ADR-005`). Form wajib menjelaskan jenis berkas yang diterima dan bahwa **KTP pribadi tidak diminta** (`SR-025`).
- **State / Status Verifikasi:**
  - Belum kirim profil → tampilkan form & ajakan **"Lengkapi profil"**.
  - `pending` (menunggu verifikasi) → profil **tidak dapat diubah** (read-only) sambil menunggu keputusan Admin.
  - `rejected` (ditolak) → alasan penolakan dari Admin tampil sebagai teks biasa, dan Pemasok dapat memperbaiki lalu mengirim ulang.
  - `verified` (disetujui) → profil aktif; perubahan selanjutnya masuk jalur revisi (`US-105`).

### Jalur Peminta (Langsung Tersimpan, Tanpa Verifikasi)
- **Field wajib:** Nama, jenis (`UMKM`, `Pengrajin`, `Pengepul`, `Lainnya`), kota/kabupaten, kecamatan, dan WhatsApp.
- **Tanpa berkas & tanpa review Admin:** Profil langsung tersimpan dan dianggap lengkap jika semua field valid.

---

## 2. Keterkaitan dengan Halaman Lain
- **Halaman Publik / Daftar & Detail Barang (`US-301`, `US-302`, `US-303`):**
  - Pemasok terverifikasi: hanya **nama usaha, jenis usaha, kota/kecamatan, dan lencana terverifikasi** yang tampil di publik (`SR-027`). WhatsApp dan berkas tidak pernah tampil di publik.
  - Peminta: profil tidak tampil di publik. Namun jika profil belum lengkap, aksi **memesan (`US-401`)** atau **meminta barang gratis (`US-501`)** akan mengarahkan Peminta ke `/profile`.
- **Pembatasan Akses Pemasok (`US-102`):** Pemasok berstatus `pending` atau `rejected` hanya boleh mengakses halaman status verifikasi dan `/profile`.
- **Antrean Verifikasi Admin (`US-104`):** Pengiriman profil Pemasok masuk ke `/admin/verifications`.

---

## 3. Implementasi dan Status Integrasi

1. **Skema Validasi Bersama (`src/shared/schemas/profile.ts`)**
   - Definisikan skema Zod `strict()` untuk form Pemasok dan Peminta (validasi panjang nama 2–100 char, enum jenis usaha/peminta, format nomor WhatsApp Indonesia, dan daftar ID berkas untuk Pemasok).

2. **Komponen Shared UI (`src/components/shared/`)**
   - `StatusBadge`: Menampilkan status verifikasi Pemasok (`Belum Lengkap`, `Menunggu Verifikasi`, `Terverifikasi`, `Ditolak`).
   - `FileUploadField`: Komponen unggah 1–3 berkas (JPG/PNG/PDF) dengan preview daftar berkas, validasi ukuran/ekstensi di klien, dan keterangan bahwa KTP tidak diminta.

3. **Komponen Fitur Profil (`src/features/profile/components/`)**
   - `RegionSelectFields`: dropdown bertingkat mengambil Region Master melalui `GET /api/v1/regions`; data mock tidak lagi dipakai oleh komponen ini.
   - `SupplierProfileForm`: Form khusus Pemasok (termasuk `FileUploadField`), mendukung mode *editable* (belum kirim / ditolak) dan *read-only* (saat `pending`), plus banner alasan penolakan jika `rejected`.
   - `RequesterProfileForm`: Form khusus Peminta (tanpa upload berkas).
   - `ProfilePageClient`: Wrapper merender form berdasarkan role dari Server Component. Form Peminta menggunakan `updateRequesterProfileAction`; form Pemasok menggunakan `submitSupplierProfileAction`.

4. **Halaman App Router (`src/app/(main)/profile/page.tsx`)**
   - Halaman `/profile` yang menampilkan `ProfilePageClient` sesuai desain mobile-first dan token Tailwind CSS v4 + `shadcn/ui`.
   - Route group `(main)` membungkus halaman aplikasi yang sudah login dan menyediakan _shell_ bersama (`SiteHeader` _fixed_ dengan logo + tautan di desktop dan logo saja di mobile, serta `MobileDock` di `src/components/motion/dock.tsx` sebagai navigasi bawah mobile); kontainer kontennya memakai `border` bertoken `--border` dengan radius atas, tanpa padding kiri/kanan/bawah. Route group tidak menambah segmen URL sehingga rute akhirnya tetap `/profile`.

5. **Verifikasi Kualitas**
   - Jalankan `pnpm typecheck`, `pnpm exec ultracite check`, unit/integration tests, dan `pnpm build`.\n   - Verifikasi upload membutuhkan Supabase Storage dan database uji yang terkonfigurasi; belum dianggap lulus hanya dari review source.
