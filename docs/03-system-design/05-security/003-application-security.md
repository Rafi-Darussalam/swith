# Application Security Controls

**Nama project:** Swith  
**Status:** Accepted (Desain disetujui — seluruh kontrol berstatus _Unverified_ hingga diuji)  
**Dokumen terkait:** [002-security-architecture.md](./002-security-architecture.md), [004-data-protection.md](./004-data-protection.md)

---

## 1. Validasi Input & Pencegahan Injeksi

- **Whitelist Schema Validation (Zod `strict()`):** Menolak/mengabaikan field kendali (`role`, `status`, `userId`, `ownerId`, `verifiedAt`, `totalAmount`) pada profil, postingan, pesanan, dan permintaan gratis (`SR-028`, `SR-038`, `SR-049`, `SR-058`).
- **Parsing Angka Ketat (`SR-049`, `SR-401-02`, `SR-407-01`):** Jumlah pesanan, permintaan gratis, dan parameter pagination diparsing sebagai bilangan bulat positif (`Number.isSafeInteger`, menolak `0`, negatif, desimal, `1e3`, `0x10`, spasi, non-ASCII).
- **SQL Injection Prevention (`SR-063`):** Seluruh query memakai Prisma 7 terparameterisasi / `$queryRaw` _tagged template_; pencarian `q` dan filter katalog tidak pernah membentuk konkatenasi SQL.
- **URL/Protocol Injection (`SR-050`):** Tautan WhatsApp dibangun dengan host statis `https://wa.me/${digits}?text=${encodeURIComponent(text)}` + `rel="noopener noreferrer"`.

## 2. XSS, CSRF, Clickjacking, & Cache Isolation

- **XSS (`SR-029`):** Seluruh teks input (nama usaha, nama Peminta, deskripsi, catatan, alasan penolakan/sengketa, notifikasi) dirender sebagai teks murni dengan _auto-escaping_ React/Next.js (tanpa `dangerouslySetInnerHTML`, tanpa auto-link pada catatan).
- **CSRF (`SR-035`):** Semua mutasi memakai Server Actions (`POST` dengan `allowedOrigins` Next.js + validasi eksplisit header `Origin` di wrapper guard `executeSafeAction` tanpa fallback ke `Host`/`X-Forwarded-Host`) atau Route Handler non-GET dengan validasi `Origin` terhadap `trustedOrigins` produksi (`disableCSRFCheck`/`disableOriginCheck` tidak boleh aktif), disertai cookie `SameSite=Lax`.
- **Keamanan Server Actions (`ADR-011`):** Server Actions tidak pernah dianggap aman secara otomatis. Setiap Server Action wajib memanggil wrapper guard terpusat (Origin/CSRF, DB-backed session & role/state check `SR-034`, rate limit `rate_limit_buckets`, validasi Zod `strict()`) sebelum meneruskan ke Domain Services; kredensial DB/adapter dan logika server-only ditandai dengan `import 'server-only'` agar tidak pernah terbawa ke _client bundle_.
- **Clickjacking & MIME Sniffing (`SR-055`, `SR-025`):** `X-Frame-Options: DENY`, CSP `frame-ancestors 'none'`, dan `X-Content-Type-Options: nosniff`.
- **Cache Isolation (`SR-054`):** Respons Route Handler terautentikasi wajib `Cache-Control: no-store, private`; SSR halaman publik tidak membaca sesi pengguna dan tidak melakukan `prefetchQuery` TanStack Query untuk data per pengguna; saat `sign-out`, klien wajib memanggil `queryClient.clear()`.

## 3. Keamanan Unggahan Berkas (`SR-025`, `SR-026`, `SR-059`)

| Jenis Unggahan | Format Diizinkan | Batas Ukuran | Penyimpanan & Penyajian |
| --- | --- | --- | --- |
| **Berkas Verifikasi Pemasok** (`US-103`, `US-105`, `SR-025`) | **JPG, PNG, PDF** (cek _magic bytes_ di server) | `[5 MB]` di AC (usulan **4 MB** bila Vercel, `ADR-005`), 1–3 berkas | **Private Bucket**, nama UUID acak, unduhan hanya via proxy terotorisasi + `Content-Disposition: attachment`. |
| **Foto Barang** (`US-201`, `US-203`, `SR-059`) | **JPG atau PNG saja** (cek _magic bytes_ di server; berlaku untuk foto awal & pengganti) | `[5 MB]` di AC (usulan **4 MB** bila Vercel, `ADR-005`), usulan 1–5 foto | **Public Bucket**, nama UUID acak, disajikan hanya sebagai gambar (bukan konten aktif). |

## 4. Rate Limiting & Pembatas Penyalahgunaan (`ADR-006`, `ADR-008`)

Disimpan di tabel `rate_limit_buckets` PostgreSQL (usulan `ADR-008`):

- Login gagal: `> 5` / `15` menit per IP (`SR-001`).
- Registrasi: `> 5` / `15` menit per IP (`SR-016`, usulan).
- Unggah berkas verifikasi: `> 10` / `10` menit (`SR-031`).
- Edit profil / revisi: `> 3` / `24` jam per akun (`SR-041`).
- Permintaan barang gratis: `> 10` / `10` menit per akun + jeda `10` menit pasca batal + kuota `1`/barang, `5`/Peminta, `20`/barang, expiry `14` hari (`SR-044`, `SR-053`).
- Pesanan berbayar: kuota `1` pending/barang, `3` pending/akun, expiry `60` menit (`SR-043`).
- Aksi mutasi Admin (`SR-020`): `decideSupplierVerificationAction` (`30` / `10` menit per Admin), `decideOrderDisputeAction` (`30` / `10` menit per Admin), dan `retryDisputeSettlementAction` (`20` / `10` menit per Admin); seluruhnya _fail-closed_ bila rate limiter tidak tersedia.
