# Security Design

**Nama project:** Swith  
**Status:** Draft (Belum Disetujui Tim — masih dapat berubah)  
**Dokumen terkait:**
- [004-security-requirements.md](../02-requirements/004-security-requirements.md)
- [001-system-architecture.md](./001-system-architecture.md)
- [002-database-design.md](./002-database-design.md)
- [003-api-design.md](./003-api-design.md)
- [004-authentication-authorization.md](./004-authentication-authorization.md)
- [006-technical-decisions.md](./006-technical-decisions.md)

> **Pernyataan Kepatuhan:** Dokumen ini menerjemahkan persyaratan keamanan di [004-security-requirements.md](../02-requirements/004-security-requirements.md) menjadi desain kontrol teknis dengan merujuk pada **OWASP ASVS 5.0.0** dan **OWASP Top 10**. Dokumen ini **bukan klaim kepatuhan ASVS Level 1 penuh**, dan seluruh kontrol di bawah berstatus **Belum Diverifikasi (*Unverified*)** sampai diimplementasikan dan lulus pengujian verifikasi masing-masing.

---

## Daftar Isi

1. [Arsitektur Keamanan dan Trust Boundaries](#1-arsitektur-keamanan-dan-trust-boundaries)
2. [Permukaan Serangan (Attack Surface) dan Threat Modeling](#2-permukaan-serangan-attack-surface-dan-threat-modeling)
3. [Kontrol Keamanan Autentikasi dan Otorisasi](#3-kontrol-keamanan-autentikasi-dan-otorisasi)
4. [Validasi Input, Output Encoding, dan Pencegahan Injeksi](#4-validasi-input-output-encoding-dan-pencegahan-injeksi)
5. [Proteksi XSS, CSRF, Clickjacking, dan Cache Isolation](#5-proteksi-xss-csrf-clickjacking-dan-cache-isolation)
6. [Keamanan Unggahan Berkas](#6-keamanan-unggahan-berkas)
7. [Keamanan Transaksi Escrow, Webhook, dan Konkurensi](#7-keamanan-transaksi-escrow-webhook-dan-konkurensi)
8. [Rate Limiting dan Pembatas Penyalahgunaan](#8-rate-limiting-dan-pembatas-penyalahgunaan)
9. [Perlindungan Data, Enkripsi, dan Manajemen Rahasia](#9-perlindungan-data-enkripsi-dan-manajemen-rahasia)
10. [Logging, Audit Trail, dan Penanganan Error](#10-logging-audit-trail-dan-penanganan-error)
11. [Backup, Recovery, dan Rencana Pengujian Keamanan](#11-backup-recovery-dan-rencana-pengujian-keamanan)
12. [Deviasi Sadar dan Kontrol yang Belum Diverifikasi](#12-deviasi-sadar-dan-kontrol-yang-belum-diverifikasi)

---

## 1. Arsitektur Keamanan dan Trust Boundaries

Swith menerapkan *defense-in-depth* dengan batas kepercayaan (*trust boundaries*) yang eksplisit antara internet publik, reverse proxy TLS, aplikasi web/API, basis data, penyimpanan objek privat, dan penyedia pembayaran eksternal.

```mermaid
flowchart LR
    subgraph TB0["Untrusted Zone (Internet)"]
        Browser["Browser Pengguna<br/>(Pengunjung, Pemasok, Peminta, Admin)"]
        Attacker["Pihak Tidak Tepercaya / Situs Lain"]
    end

    subgraph TB1["Edge / TLS Boundary"]
        Proxy["HTTPS Reverse Proxy<br/>(TLS 1.2/1.3, HSTS, Trusted IP)"]
    end

    subgraph TB2["Application Trust Boundary"]
        MW["Security Middleware<br/>(Origin Check, Rate Limit, Headers)"]
        Auth["Better Auth + DB AuthZ Guard"]
        Domain["Domain Services<br/>(Whitelist Validation, State Machine, Atomic Tx)"]
    end

    subgraph TB3["Data & Storage Trust Boundary (Private Network)"]
        DB[("PostgreSQL<br/>(CHECK, Partial Unique, Row Lock)")]
        PrivBucket["Private Object Storage<br/>(Berkas Verifikasi)"]
        PubBucket["Public Media Bucket<br/>(Foto Barang)"]
    end

    subgraph TB4["External Trusted Partner Boundary"]
        PGW["Payment Provider Sandbox<br/>(Webhook Signature / HMAC)"]
    end

    Browser -- "HTTPS" --> Proxy
    Attacker -. "Blocked by Origin/Auth/RateLimit" .-> Proxy
    Proxy --> MW --> Auth --> Domain
    Domain -- "Parameterized SQL / TLS" --> DB
    Domain -- "Signed/IAM API" --> PrivBucket
    Domain -- "IAM API" --> PubBucket
    Domain -- "HTTPS + Idempotency Key" --> PGW
    PGW -- "HTTPS Webhook + HMAC" --> Proxy
```

---

## 2. Permukaan Serangan (Attack Surface) dan Threat Modeling

### 2.1 Permukaan Serangan Utama
1. **Endpoint Autentikasi & Sesi (`/api/auth/*`):** Brute-force login, enumerasi akun, session fixation, penyalahgunaan redirect (`open redirect`).
2. **Endpoint Unggahan Berkas (`/api/v1/files/*`):** Path traversal, *polyglot*/ekstensi palsu (`.exe` diubah ke `.jpg`), DoS ukuran berkas, akses tidak sah ke dokumen usaha Pemasok lain.
3. **Endpoint Bisnis & State Machine (`/api/v1/orders/*`, `/api/v1/free-requests/*`, `/api/v1/admin/*`):** IDOR (Broken Object Level Authorization), *mass assignment* (`role`, `status`, `verifiedAt`), manipulasi harga/total dari klien, *race condition* pada stok dan keputusan ganda.
4. **Webhook Pembayaran (`/api/v1/webhooks/payment`):** Pemalsuan callback status bayar, *replay attack* (callback ganda), *late payment* setelah pembatalan.
5. **Antarmuka Katalog & Profil Publik (`/listings/*`):** Stored XSS dari nama usaha/catatan/alasan penolakan, kebocoran data sensitif (WhatsApp, jumlah permintaan, data per pengguna di cache bersama).

### 2.2 Ringkasan Threat Model (STRIDE + Celah Khusus Swith)

| Ancaman | Skenario Risiko | Kontrol Mitigasi | Referensi SR / OWASP |
|---|---|---|---|
| **Spoofing** | Penyerang menebak kata sandi atau mendaftar sebagai `admin`. | Rate limit login (`SR-001`), respons gagal identik (`SR-005`), larangan `role=admin` di registrasi (`SR-015`), provisioning Admin terkontrol (`SR-014`). | OWASP A07 (Auth Failures), ASVS 6.3.1, 6.3.2 |
| **Tampering** | Manipulasi harga pesanan, manipulasi `status`/`role` (mass assignment), atau pemalsuan webhook pembayaran. | Total dihitung di server (`SR-401-02`), whitelist field eksplisit (`SR-038`, `SR-049`), verifikasi signature webhook *fail-closed* (`SR-402-03`, `SR-402-05`). | OWASP A04 (Insecure Design), ASVS 2.2.1, 16.5.3 |
| **Repudiation** | Admin atau pelaku membantah keputusan verifikasi, keputusan sengketa, atau perubahan status permintaan gratis. | Riwayat keputusan Admin immutable (`SR-036`), riwayat status permintaan gratis append-only (`SR-056`), structured JSON audit logging (`SR-008`, `SR-018`–`SR-023`). | OWASP A09 (Logging Failures), ASVS V16 |
| **Information Disclosure** | Kebocoran nomor WhatsApp sebelum `Dibayar`/`Disetujui`, kebocoran berkas verifikasi, atau bocornya status privat di cache publik. | Proyeksi field daftar putih (`SR-027`, `SR-052`, `SR-404-01`, `SR-404-02`), endpoint kontak terpisah (`SR-051`), proxy unduhan terotorisasi (`SR-026`), `Cache-Control: no-store, private` (`SR-054`). | OWASP A01 (Broken Access Control), ASVS 8.2.1–8.2.3 |
| **Denial of Service / Abuse** | Peminta menahan stok berbayar tanpa membayar, membanjiri permintaan barang gratis, atau membanjiri unggahan berkas. | Kuota pending `[3]` pesanan & expiry `[60]`m (`SR-043`), kuota gratis `[5]`/Peminta & `[20]`/barang + jeda `[10]`m (`SR-044`), rate limit unggahan & edit profil (`SR-031`, `SR-041`). | OWASP A04, ASVS 2.4.1 |
| **Elevation of Privilege** | Pemasok mengganti data profil agar lolos tanpa verifikasi ulang (*verification laundering*), atau pengguna biasa mengakses antrean Admin. | Revisi terpisah dari profil aktif hingga disetujui Admin (`SR-040`), cek peran Admin di server (`SR-032`, `SR-405-01`), sesi tanpa `cookieCache` (`SR-034`). | OWASP A01, ASVS 8.3.1, 8.3.2 |

> **Ancaman Terbuka dari `004-security-requirements.md` §7.6 (Perlu Analisis Lanjutan):**
> 1. *Kolusi Peminta–Pemasok* untuk mengeksploitasi sengketa/refund sandbox.
> 2. *Kegagalan berulang layanan payout* penyedia pembayaran melewati batas waktu tertentu (perlu SLA/eskalasi operasional).
> 3. *Pola pembatalan manual berulang* pada banyak barang oleh satu Peminta untuk mengganggu stok sementara (meski sudah dibatasi `[3]` pesanan pending per `SR-043`).

---

## 3. Kontrol Keamanan Autentikasi dan Otorisasi

Detail lengkap ada di [004-authentication-authorization.md](./004-authentication-authorization.md). Ringkasan kontrol implementasi:
- **Cookie & Sesi:** `HttpOnly`, `Secure`, `SameSite=Lax`, prefix `__Secure-`, idle timeout `[7]` hari, rotasi sesi saat login, invalidasi di DB saat logout, `cookieCache` **nonaktif** (`SR-002`–`SR-007`, `SR-034`).
- **Otorisasi Per Objek:** Semua query baca/ubah menyertakan predikat kepemilikan `WHERE id = $1 AND owner_id = $2` (atau verifikasi eksplisit sebelum aksi) dan mengembalikan `404` seragam untuk ID tidak ada maupun milik orang lain (`SR-026`, `SR-037`, `SR-048`, `SR-402-01`).
- **Re-autentikasi Aksi Sensitif:** Edit profil/revisi yang sudah ada mewajibkan verifikasi ulang kata sandi di server (`SR-042`).

---

## 4. Validasi Input, Output Encoding, dan Pencegahan Injeksi

- **Validasi Skema Ketat di Server (Whitelist):** Setiap endpoint memvalidasi body, query, dan path parameter menggunakan pustaka skema (seperti Zod) dengan mode `strict()`/whitelist field agar field terlarang (`role`, `status`, `userId`, `verifiedAt`, `totalAmount`) ditolak atau diabaikan dan tidak pernah diteruskan langsung ke ORM (`SR-028`, `SR-038`, `SR-049`).
- **Parsing Angka Ketat (`SR-049`, `SR-401-02`, `SR-407-01`):** Jumlah pesanan, jumlah permintaan gratis, dan parameter pagination diparsing ketat sebagai bilangan bulat positif (`Number.isSafeInteger`, menolak `0`, negatif, desimal, notasi ilmiah `1e3`, heksadesimal `0x10`, string berspasi, dan digit non-ASCII).
- **Pencegahan SQL Injection:** Seluruh interaksi basis data menggunakan *parameterized queries* / *prepared statements* melalui ORM/query builder (tidak ada konkatenasi string SQL, termasuk pada pencarian `q` di `US-304`).
- **Pencegahan URL/Protocol Injection (`SR-050`):** Tautan WhatsApp dibangun secara deterministik dengan host statis `https://wa.me/${normalizedDigits}?text=${encodeURIComponent(defaultText)}` dan dirender dengan `rel="noopener noreferrer"`.

---

## 5. Proteksi XSS, CSRF, Clickjacking, dan Cache Isolation

| Risiko | Kontrol Teknis | SR Terkait |
|---|---|---|
| **XSS (Stored / Reflected)** | Seluruh teks input pengguna (nama usaha, nama Peminta, deskripsi barang, catatan permintaan, alasan penolakan/sengketa, isi notifikasi) dirender sebagai teks murni dengan *auto-escaping* framework UI (dilarang menggunakan `dangerouslySetInnerHTML` / `v-html`). Catatan tidak pernah di-auto-link (`SR-029`). Terapkan header `Content-Security-Policy` (CSP) ketat tanpa `unsafe-inline` untuk skrip bila didukung framework. | `SR-029` |
| **CSRF** | Semua mutasi memakai metode non-GET (`POST`/`PUT`/`PATCH`/`DELETE`), cookie `SameSite=Lax`, dan middleware pengecekan header `Origin` terhadap `trustedOrigins` produksi pada **semua** rute kustom di luar handler Better Auth (`disableCSRFCheck` dan `disableOriginCheck` tidak boleh diaktifkan). | `SR-035` |
| **Clickjacking** | Header `X-Frame-Options: DENY` dan CSP `frame-ancestors 'none'` pada seluruh halaman aplikasi, termasuk halaman aksi setuju/tolak/batal. | `SR-055` |
| **MIME Sniffing** | Header `X-Content-Type-Options: nosniff` pada seluruh respons API dan berkas. | `SR-025` |
| **Cache Leakage** | Halaman katalog & detail barang publik tidak menyertakan data per pengguna (`SR-054`). Semua respons API/halaman terautentikasi wajib mengirim `Cache-Control: no-store, private`. | `SR-054` |

---

## 6. Keamanan Unggahan Berkas

Khusus untuk berkas pendukung identitas Pemasok (`US-103`, `US-105`, `SR-025`, `SR-026`, `SR-031`, `ADR-005`):
1. **Validasi Ukuran & Jumlah:** Maksimal **4 MB** per berkas (ditetapkan di `ADR-005` agar aman melewati batas 4,5 MB *request body* Vercel Route Handler) dan 1–3 berkas per profil/pengiriman.
2. **Validasi Magic Bytes (Isi File):** Server membaca header biner (*magic bytes*) berkas untuk memastikan konten benar-benar `image/jpeg`, `image/png`, atau `application/pdf`, bukan hanya mengandalkan ekstensi atau header `Content-Type` dari klien.
3. **Penamaan & Penyimpanan Aman:** Nama file asli dibuang; server menghasilkan key acak (`verification/<uuid>.<ext>`). Disimpan di **Supabase Storage (Private Bucket)** yang tidak dapat diakses publik dan tidak pernah dieksekusi oleh web server.
4. **Penyajian Aman:** Berkas hanya dapat diakses melalui Route Handler terotorisasi (`GET /api/v1/files/verification/{fileId}`) yang mengecek pemilik/Admin dan mengirim header `Content-Disposition: attachment` serta `X-Content-Type-Options: nosniff`.
5. **Foto Barang Publik (`US-201`, `ADR-006`):** Maksimal **5 foto** per postingan, format **JPG/PNG/WebP**, ukuran maksimal **4 MB** per foto, validasi *magic bytes* di server, penamaan UUID acak, dan disimpan ke Supabase Storage bucket publik.

---

## 7. Keamanan Transaksi Escrow, Webhook, dan Konkurensi

1. **Verifikasi Webhook Fail-Closed (`SR-402-03`, `SR-402-05`):**
   - Endpoint `POST /api/v1/webhooks/payment` memverifikasi tanda tangan kriptografis (HMAC-SHA256 / signature resmi penyedia menggunakan perbandingan *constant-time*) dan/atau melakukan verifikasi ulang status server-to-server ke API penyedia pembayaran.
   - Jika verifikasi gagal, timeout, atau terjadi error, sistem menolak permintaan dan **tidak pernah** mengubah status pesanan/payout/refund menjadi berhasil.
2. **Idempotensi Menyeluruh (`SR-402-04`):**
   - Setiap webhook dicatat `provider_event_id`-nya di `webhook_events` dalam transaksi yang sama dengan pembaruan status pesanan.
   - Setiap payout/refund memiliki `idempotency_key` tetap di `escrow_settlements` agar retry worker tidak memicu pencairan/pengembalian dana ganda.
3. **Transaksi Atomik & Anti-Race Condition (`SR-033`, `SR-039`, `SR-046`, `SR-047`, `SR-401-04`):**
   - Menggunakan `SELECT ... FOR UPDATE`, *conditional update* (`WHERE status = 'pending'`), *partial unique index*, `CHECK (stock_quantity >= 0)`, dan *optimistic locking* (`listings.version`).

---

## 8. Rate Limiting dan Pembatas Penyalahgunaan

Konfigurasi batas usulan (masih **Draft / Proposed** di `ADR-006`, dengan usulan penyimpanan di tabel `rate_limit_buckets` PostgreSQL per `ADR-008` — masih dapat berubah sebelum persetujuan tim):

| Operasi | Kunci Pembatas | Batas Usulan | SR Terkait |
|---|---|---|---|
| Login gagal (`POST /api/auth/sign-in/email`) | IP klien (dari Vercel edge proxy) | `> 5` gagal / `15` menit | `SR-001` |
| Registrasi (`POST /api/auth/sign-up/email`) | IP klien | `> 5` pendaftaran / `15` menit | `SR-016` |
| Unggah berkas verifikasi | Akun & IP klien | `> 10` unggahan / `10` menit | `SR-031` |
| Edit profil / kirim revisi | Akun (`userId`) | `> 3` perubahan / `24` jam | `SR-041` |
| Ajukan permintaan barang gratis | Akun (`userId`) | `> 10` pengajuan / `10` menit + jeda `10` menit pasca batal | `SR-044` |
| Kuota bisnis pesanan berbayar | Akun & Barang (di DB) | Maks `1` pending/barang, maks `3` pending/akun, expiry `60` menit | `SR-043` |
| Kuota bisnis permintaan gratis | Akun & Barang (di DB) | Maks `1` pending/Peminta/barang, maks `5` pending/Peminta, maks `20` pending/barang, expiry `14` hari | `SR-044`, `SR-053` |

---

## 9. Perlindungan Data, Enkripsi, dan Manajemen Rahasia

- **Data in Transit (`SR-010`):** Seluruh lalu lintas klien ke aplikasi wajib HTTPS (TLS 1.2/1.3) dengan header `Strict-Transport-Security` (HSTS) dan pengalihan otomatis HTTP → HTTPS. Koneksi aplikasi ke PostgreSQL, Object Storage, dan Payment Provider menggunakan TLS.
- **Data at Rest:** Kata sandi di-hash dengan `scrypt` (`SR-012`). Managed PostgreSQL dan Object Storage mengaktifkan enkripsi disk bawaan penyedia.
- **Secrets Management:** Seluruh rahasia (`BETTER_AUTH_SECRET`, `DATABASE_URL`, kredensial Object Storage, API key & webhook secret penyedia pembayaran) disimpan secara eksklusif pada *environment variables* / *secret manager* platform hosting—tidak pernah di-commit ke repositori GitHub maupun dicetak ke log.

---

## 10. Logging, Audit Trail, dan Penanganan Error

- **Format Log Terstruktur (`SR-018`, `SR-023`):** Menggunakan logger JSON (usulan: `pino`, lihat ADR-007) sehingga karakter kontrol / baris baru otomatis ter-encode dan aman dari *log injection*.
- **Field Wajib Log (`SR-018`):** `timestamp` (ISO-8601 UTC), `component`, `actorId` (atau IP klien terpercaya), `event`, `outcome` (`success` | `denied` | `error`), `requestId`.
- **Kejadian yang Wajib Dicatat:**
  - Semua operasi autentikasi berhasil & gagal (`SR-008`).
  - Semua kegagalan otorisasi (`SR-019`).
  - Semua percobaan melewati kontrol keamanan: rate limit, role/status terlarang, redirect eksternal, file upload ditolak, keputusan ganda, field terlarang, batas pesanan/permintaan terlampaui, transisi status ilegal, stok tidak cukup, Origin tidak tepercaya (`SR-020`).
  - Error tak terduga & kegagalan kontrol keamanan (`SR-021`).
  - *Usulan E4 (`004-security-requirements.md` §7.5):* Pembayaran masuk, kegagalan verifikasi webhook, pengajuan sengketa, keputusan Admin, serta inisiasi/hasil payout & refund.
- **Redaksi Data Sensitif (`SR-022`):** Kata sandi, cookie/token sesi utuh, dan rahasia API/webhook tidak pernah dicatat. Pada login gagal, email dicatat dalam bentuk *masked* atau hash (diputuskan di ADR-007) agar kata sandi yang salah ketik di kolom email tidak bocor ke log.
- **Penanganan Error ke Klien (`SR-024`):** Respons HTTP hanya memuat kode error dan pesan generik/aman; *stack trace*, detail SQL, dan konfigurasi internal hanya ditulis ke log server.

---

## 11. Backup, Recovery, dan Rencana Pengujian Keamanan

- **Backup & Recovery:** Mengaktifkan *automated daily backup* dan *Point-in-Time Recovery* (PITR) pada layanan Managed PostgreSQL yang dipilih, serta menguji prosedur *restore* sebelum demo/penilaian lomba. Untuk Object Storage privat, mengaktifkan *versioning* jika tersedia pada tier hosting.
- **Pengujian Keamanan Sebelum Rilis (Belum Diverifikasi):**
  1. **Automated Security Integration Tests:** Menguji seluruh skenario "Cara verifikasi" pada `SR-001`–`SR-057` dan `SR-401-01`–`SR-407-01` (termasuk uji konkurensi paralel untuk stok, keputusan ganda, dan webhook duplikat).
  2. **Header & Cookie Inspection:** Verifikasi `Set-Cookie` (`__Secure-`, `HttpOnly`, `Secure`, `SameSite=Lax`), `X-Frame-Options`/`frame-ancestors`, `Cache-Control: no-store, private`, dan `Content-Disposition: attachment`.
  3. **Dependency & Secret Scanning:** Menjalankan `npm audit` / pemindai dependensi serta memastikan tidak ada kredensial/akun Admin bawaan di repositori publik (`SR-014`).

---

## 12. Deviasi Sadar dan Kontrol yang Belum Diverifikasi

Sesuai `004-security-requirements.md` §4 & §7.4, kontrol berikut **sengaja tidak diterapkan di MVP** (risiko diterima dengan mitigasi parsial):
- Daftar kata sandi umum (`ASVS 6.2.4`), verifikasi kepemilikan email, MFA Admin & pengguna (`6.3.3`), batas absolut sesi (`7.3.2`), persetujuan dua Admin (`2.3.5`), pemindaian antivirus unggahan (`5.4.3`), pembersihan metadata EXIF foto (`14.2.8`), kebijakan retensi berkas/PII (`14.1.1`, `14.1.2`), serta perlindungan/pengiriman log ke sistem terpisah (`16.4.2`, `16.4.3`).

**Butir yang Memerlukan Verifikasi Tambahan Sebelum Implementasi:**
- Verifikasi rujukan ASVS 5.0.0 yang belum dicek ke berkas resmi (`15.3.3`, `7.5.1`, `1.2.2`, `3.4.6`, `14.3.x`).
- Verifikasi perilaku aktual versi Better Auth yang dikunci (`scrypt`, `input: false`, hook registrasi, rate limit `/sign-up`).
- Penambahan spesifikasi keamanan eksplisit untuk Epic E2 (unggah foto barang, otorisasi edit/tutup postingan) dan Epic E3 (validasi query pencarian).
