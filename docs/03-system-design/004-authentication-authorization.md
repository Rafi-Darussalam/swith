# Authentication and Authorization Design

**Nama project:** Swith  
**Status:** Draft (Belum Disetujui Tim — masih dapat berubah)  
**Dokumen terkait:**
- [001-system-architecture.md](./001-system-architecture.md)
- [002-database-design.md](./002-database-design.md)
- [003-api-design.md](./003-api-design.md)
- [005-security-design.md](./005-security-design.md)
- [006-technical-decisions.md](./006-technical-decisions.md)
- [003-acceptance-criteria.md](../02-requirements/003-acceptance-criteria.md)
- [004-security-requirements.md](../02-requirements/004-security-requirements.md)

---

## Daftar Isi

1. [Ringkasan Identitas dan Akses](#1-ringkasan-identitas-dan-akses)
2. [Alur Autentikasi (Authentication Flow)](#2-alur-autentikasi-authentication-flow)
3. [Manajemen Sesi dan Cookie](#3-manajemen-sesi-dan-cookie)
4. [Manajemen Kata Sandi](#4-manajemen-kata-sandi)
5. [Siklus Hidup Akun](#5-siklus-hidup-akun)
6. [Strategi Otorisasi (RBAC + Attribute/Ownership Policy)](#6-strategi-otorisasi-rbac--attributeownership-policy)
7. [Matriks Kontrol Akses (Access Control Matrix)](#7-matriks-kontrol-akses-access-control-matrix)
8. [Kebijakan Resource Terproteksi](#8-kebijakan-resource-terproteksi)
9. [Sequence Diagram Autentikasi dan Otorisasi](#9-sequence-diagram-autentikasi-dan-otorisasi)

---

## 1. Ringkasan Identitas dan Akses

Desain autentikasi dan otorisasi Swith menggunakan **Better Auth** sebagai fondasi autentikasi berbasis sesi server-side (`004-security-requirements.md`), dipadukan dengan lapisan otorisasi berlapis di backend:
1. **Role-Based Access Control (RBAC):** Membedakan `pengunjung` (unauthenticated), `pemasok`, `peminta`, dan `admin`.
2. **State/Attribute-Based Gates (dibaca langsung dari DB, `SR-034`):**
   - Pemasok wajib berstatus `verified` untuk memposting/mengelola barang (`US-201`–`US-204`).
   - Peminta wajib memiliki profil lengkap (dihitung di server) untuk membuat pesanan (`US-401`) dan mengajukan permintaan barang gratis (`US-501`).
3. **Object-Level Authorization (Ownership & Status):** Setiap akses/mutasi ke profil, berkas verifikasi, postingan, pesanan, permintaan gratis, dan notifikasi memverifikasi kepemilikan dari `session.userId` di server, bukan dari payload klien (`SR-026`, `SR-037`, `SR-048`, `SR-402-01`).

---

## 2. Alur Autentikasi (Authentication Flow)

### 2.1 Registrasi (`US-101`)
1. Pengguna mengirim `email`, `password`, dan `role` (`pemasok` atau `peminta`).
2. Server menerapkan *rate limit* per klien (`SR-016`), menormalisasi email (`trim` + `lowercase`), dan memvalidasi format serta keunikan email (`SR-017`).
3. Server menolak `role` selain `pemasok`/`peminta` (misalnya `admin`) dan mengabaikan/menolak field status apa pun dari klien (`SR-015`).
4. Server memvalidasi panjang kata sandi `8..128` karakter tanpa aturan komposisi, tanpa pemotongan, dan tanpa normalisasi huruf (`SR-011`).
5. Kata sandi di-hash oleh Better Auth (`SR-012`), baris `users` dibuat, dan untuk `pemasok` otomatis dibuat baris `supplier_profiles` dengan `verification_status = 'unsubmitted'`.

### 2.2 Login dan Redirect Aman (`US-102`)
1. Server mengecek *rate limit* login gagal: lebih dari `[5]` kegagalan dalam `[15]` menit dari klien yang sama ditolak sementara (`429 Too Many Requests`), tanpa mengunci akun secara permanen (`SR-001`).
2. Jika email tidak ditemukan atau kata sandi salah, respons HTTP (`401`) dan isi pesan **identik** (`SR-005`).
3. Jika valid, Better Auth membuat **sesi baru** dan mengakhiri sesi sebelumnya (`SR-003`).
4. **Redirect pasca login (`SR-009`):**
   - Server memvalidasi parameter `next` hanya boleh berupa *relative internal path* yang diawali `/` tunggal (menolak `https://...`, `//evil.com`, atau path aksi mutasi).
   - Server mengecek apakah peran (dan status verifikasi Pemasok) diizinkan mengakses path tersebut.
   - Jika tidak valid atau tidak diizinkan, arahkan ke halaman default peran:
     - `pemasok` terverifikasi → `/supplier/listings` (Daftar postingan saya)
     - `pemasok` belum terverifikasi (`unsubmitted`/`pending`/`rejected`) → `/supplier/verification-status`
     - `peminta` → `/listings` (Daftar barang publik)
     - `admin` → `/admin/verifications` (Antrean verifikasi)
   - Kembali ke halaman detail barang setelah login **tidak pernah** memicu aksi "Pesan" atau "Minta barang" secara otomatis (`SR-009`).

### 2.3 Logout (`US-102`)
1. Permintaan `POST /api/auth/sign-out` (terproteksi Origin check, `SR-035`) menghapus baris sesi di basis data dan menghapus cookie sesi (`SR-002`).
2. Seluruh respons halaman terautentikasi menyertakan `Cache-Control: no-store, private` sehingga menekan tombol *Back* di browser tidak menampilkan data sesi lama maupun memungkinkan aksi terautentikasi (`US-102`, `SR-054`).

---

## 3. Manajemen Sesi dan Cookie

| Properti | Konfigurasi | Rujukan |
|---|---|---|
| **Penyimpanan Sesi** | Server-side di tabel `sessions` (PostgreSQL). `session.cookieCache` **dinonaktifkan** agar perubahan status verifikasi Pemasok dan kelengkapan profil Peminta langsung berlaku pada request berikutnya tanpa login ulang. | `SR-002`, `SR-034` |
| **Masa Berlaku (Idle Timeout)** | `[7]` hari tanpa aktivitas (*sliding window* dengan `updateAge: 1 hari` default Better Auth). Batas absolut sesi tidak diterapkan di MVP (deviasi sadar). | `SR-006`, `US-102` |
| **Cookie Attributes** | `HttpOnly`, `Secure`, `SameSite=Lax`, prefix nama cookie `__Secure-` (otomatis aktif saat `baseURL` HTTPS / `useSecureCookies: true`). | `SR-004`, `SR-007`, `SR-010` |
| **Rotasi Sesi** | Login selalu menghasilkan token sesi baru dan membatalkan sesi lama. | `SR-003` |
| **Perlindungan Log** | Token sesi tidak pernah dicatat utuh di log; hanya hash/masking jika diperlukan. | `SR-022` |

---

## 4. Manajemen Kata Sandi

- **Panjang & Karakter (`US-101`, `SR-011`):** Minimal 8 karakter, maksimal 128 karakter. Semua karakter termasuk spasi dan Unicode diterima apa adanya tanpa *trim*, pemotongan, atau perubahan huruf besar/kecil. Tidak ada kewajiban komposisi karakter.
- **UX Input (`SR-013`):** Input bertipe `password`, mengizinkan *paste*, dan memakai atribut `autocomplete` standar (`new-password` / `current-password`) agar kompatibel dengan *password manager*.
- **Hashing (`SR-012`):** Hanya disimpan sebagai hash berbiaya komputasi tinggi (default Better Auth `scrypt` — perlu verifikasi di versi npm yang dikunci).
- **Verifikasi Ulang Kata Sandi (`SR-042`):** Diwajibkan di server sebelum menyimpan perubahan profil yang sudah ada (revisi Pemasok maupun edit profil Peminta di `US-105`), tetapi **tidak** diminta saat pengisian profil pertama (`US-103`). Verifikasi dilakukan tanpa membuat sesi baru dan tanpa mencatat kata sandi ke log (`SR-022`).
- **Deviasi Sadar (`004-security-requirements.md` §4):** Pengecekan daftar kata sandi umum (*breached/common password list*, ASVS 6.2.4) dan MFA (ASVS 6.3.3) tidak diterapkan pada MVP 14 hari.

---

## 5. Siklus Hidup Akun

```mermaid
stateDiagram-v2
    state "Akun Pemasok" as Supplier {
        [*] --> unsubmitted: Registrasi (role=pemasok)
        unsubmitted --> pending: Kirim profil pertama (US-103)
        pending --> verified: Admin Approve (US-104)
        pending --> rejected: Admin Reject + alasan
        rejected --> pending: Perbaiki & kirim ulang (US-103)
        verified --> verified: Kirim revisi -> active profile tetap berlaku (US-105, SR-040)
    }

    state "Akun Peminta" as Requester {
        [*] --> incomplete: Registrasi (role=peminta)
        incomplete --> complete: Simpan profil valid (US-103)
        complete --> complete: Edit profil + re-auth password (US-105)
    }

    state "Akun Admin" as Admin {
        [*] --> active_admin: Provisioning CLI terkontrol (SR-014)\nTidak lewat registrasi publik
    }
```

- **Provisioning Admin (`SR-014`):** Tidak ada akun Admin dengan kredensial bawaan di seed publik atau kode sumber. Akun Admin pertama dibuat melalui skrip CLI terkontrol pada lingkungan deployment dengan kata sandi acak kuat yang segera diganti atau dikelola lewat *secret* deployment.

---

## 6. Strategi Otorisasi (RBAC + Attribute/Ownership Policy)

Setiap endpoint terproteksi melewati *guard pipeline* terpusat di backend:
1. **Authentication Guard:** Memvalidasi cookie sesi terhadap tabel `sessions` di DB (tanpa `cookieCache`). Jika gagal → `401 Unauthorized`.
2. **Role Guard:** Memeriksa `user.role` terhadap peran yang diizinkan pada endpoint. Jika gagal → `403 Forbidden` + catat log otorisasi gagal (`SR-019`).
3. **Account State Gate (dari DB, `SR-034`):**
   - `requireVerifiedSupplier`: Memastikan `supplier_profiles.verification_status === 'verified'`. Pemasok `unsubmitted`/`pending`/`rejected` hanya boleh mengakses rute status verifikasi, profil, dan unggah berkas (`US-102`).
   - `requireCompleteRequesterProfile`: Memastikan baris `requester_profiles` ada dan seluruh field wajib terisi valid. Jika belum lengkap → `403 PROFILE_INCOMPLETE` (frontend mengarahkan ke halaman lengkapi profil).
4. **Object & Status Ownership Guard:** Memeriksa bahwa resource yang diminta dimiliki oleh `session.userId` dan berada pada status yang sah. Untuk resource privat milik pengguna lain, kembalikan `404 Not Found` yang identik dengan resource tidak ada (`SR-048`, `SR-026`) serta catat log otorisasi gagal (`SR-019`).

---

## 7. Matriks Kontrol Akses (Access Control Matrix)

| Resource / Aksi | Pengunjung | Pemasok (Belum Terverifikasi) | Pemasok (Terverifikasi) | Peminta (Profil Belum Lengkap) | Peminta (Profil Lengkap) | Admin |
|---|:---:|:---:|:---:|:---:|:---:|:---:|
| Lihat & cari katalog barang publik (`US-301`–`304`) | Ya | Dialihkan ke status | Ya | Ya | Ya | Ya |
| Lihat status verifikasi & isi profil pertama (`US-103`) | Tidak | Ya (milik sendiri) | Ya (lihat profil) | Ya (lengkapi profil) | Ya (lihat profil) | Tidak (`SR-030`) |
| Edit profil / kirim revisi + re-auth (`US-105`, `SR-042`) | Tidak | Tidak (hanya kirim ulang jika ditolak) | Ya (revisi menunggu Admin) | Tidak | Ya (langsung tersimpan) | Tidak |
| Unggah berkas verifikasi (`SR-025`) | Tidak | Ya (saat belum/ditolak) | Ya (untuk revisi) | Tidak | Tidak | Tidak |
| Unduh berkas verifikasi (`SR-026`) | Tidak | Ya (milik sendiri) | Ya (milik sendiri) | Tidak | Tidak | Ya (semua Pemasok) |
| Antrean verifikasi & keputusan Pemasok (`US-104`) | Tidak | Tidak | Tidak | Tidak | Tidak | Ya (`SR-032`) |
| Posting, edit, tutup barang (`US-201`–`204`) | Tidak | Tidak | Ya (milik sendiri) | Tidak | Tidak | Tidak |
| Buat pesanan berbayar (`US-401`) | Tidak | Tidak | Tidak | Tidak (diarahkan lengkapi profil) | Ya | Tidak |
| Bayar, batal, konfirmasi terima, lapor masalah (`US-402`, `403`, `405`) | Tidak | Tidak | Tidak | Tidak | Ya (pesanan sendiri) | Tidak |
| Lihat pesanan masuk (`US-404`) | Tidak | Tidak | Ya (barang sendiri) | Tidak | Tidak | Tidak |
| Lihat riwayat pesanan (`US-407`) | Tidak | Tidak | Tidak | Ya (milik sendiri) | Ya (milik sendiri) | Tidak |
| Lihat daftar & putus sengketa E4 (`US-405`) | Tidak | Tidak | Tidak | Tidak | Tidak | Ya (`SR-405-01`) |
| Ajukan permintaan barang gratis (`US-501`) | Tidak | Tidak | Tidak | Tidak (diarahkan lengkapi profil) | Ya | Tidak |
| Lihat & batalkan permintaan gratis saya (`US-505`) | Tidak | Tidak | Tidak | Ya (milik sendiri) | Ya (milik sendiri) | Tidak |
| Lihat & putus permintaan gratis masuk (`US-502`) | Tidak | Tidak | Ya (barang sendiri) | Tidak | Tidak | **Tidak (`SR-048`)** |
| Buka kontak WhatsApp lawan transaksi (`US-404`, `US-503`) | Tidak | Tidak | Ya (jika `paid`..final / `approved`) | Tidak | Ya (jika `paid`..final / `approved`) | Tidak |
| Baca & tandai notifikasi (`US-408`, `US-504`) | Tidak | Ya (milik sendiri) | Ya (milik sendiri) | Ya (milik sendiri) | Ya (milik sendiri) | Ya (milik sendiri) |

---

## 8. Kebijakan Resource Terproteksi

1. **Berkas Verifikasi & Rekening Pencairan (`SR-025`, `SR-026`, `SR-027`, `ADR-004`):** Berkas verifikasi tidak pernah memiliki URL publik permanen. Setiap unduhan melalui `GET /api/v1/files/verification/{fileId}` memverifikasi `file.owner_user_id === session.userId || session.role === 'admin'`, lalu melakukan *stream* file dari Supabase Storage bucket privat dengan `Content-Disposition: attachment; filename="<uuid>.<ext>"`. Data tujuan pencairan dana Pemasok (`payout_channel`, `payout_account_number`, `payout_account_holder`) hanya dapat dilihat oleh pemilik profil dan Admin, tidak pernah tampil di halaman publik maupun kepada Peminta.
2. **Kontak WhatsApp (`SR-027`, `SR-051`, `SR-404-02`):**
   - Tidak pernah tampil di katalog/detail barang publik maupun payload notifikasi.
   - Pada Epic E4: hanya diproyeksikan ke respons `GET /api/v1/orders/{id}` jika `status IN ('paid', 'disputed', 'completed', 'refunded')`.
   - Pada Epic E5: tidak pernah ikut dalam daftar permintaan; hanya diambil melalui `GET /api/v1/free-requests/{id}/contact` ketika `status === 'approved'`.
3. **Isolasi Total Admin dari Epic E5 (`SR-048`):** Sesuai `003-acceptance-criteria.md` (`US-502`), Admin tidak memiliki akses baca maupun tulis terhadap permintaan barang gratis.

---

## 9. Sequence Diagram Autentikasi dan Otorisasi

```mermaid
sequenceDiagram
    actor User
    participant FE as Web Frontend
    participant Guard as Auth & AuthZ Middleware
    participant DB as PostgreSQL
    participant Service as Domain Service

    User->>FE: Akses aksi terproteksi (misal POST /api/v1/orders)
    FE->>Guard: POST /api/v1/orders (Cookie: __Secure-better-auth.session_token, Origin: https://swith.app)
    Guard->>Guard: 1. Cek Origin terhadap trustedOrigins (SR-035)
    alt Origin tidak valid
        Guard-->>FE: 403 Forbidden (+ Log SR-020)
    end
    Guard->>DB: 2. Validasi sesi di tabel sessions (tanpa cookieCache, SR-034)
    alt Sesi tidak valid / kedaluwarsa
        Guard-->>FE: 401 Unauthorized
    end
    Guard->>DB: 3. Baca role & state terbaru (profil Peminta lengkap / Pemasok verified)
    alt Role salah atau profil belum lengkap
        Guard-->>FE: 403 Forbidden (+ Log SR-019)
    end
    Guard->>Service: Teruskan request dengan ctx.user (terpercaya dari DB)
    Service->>DB: 4. Cek kepemilikan objek & jalankan transaksi atomik
    Service-->>FE: 201 Created (Cache-Control: no-store, private)
```
