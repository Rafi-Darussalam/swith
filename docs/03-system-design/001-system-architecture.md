# System Architecture

**Nama project:** Swith  
**Status:** Draft (Belum Disetujui Tim — masih dapat berubah)  
**Dokumen terkait:**
- [001-project-vision.md](../01-initiation/001-project-vision.md)
- [002-problem-statement.md](../01-initiation/002-problem-statement.md)
- [003-project-scope.md](../01-initiation/003-project-scope.md)
- [001-product-backlog.md](../02-requirements/001-product-backlog.md)
- [002-user-story.md](../02-requirements/002-user-story.md)
- [003-acceptance-criteria.md](../02-requirements/003-acceptance-criteria.md)
- [004-security-requirements.md](../02-requirements/004-security-requirements.md)
- [002-database-design.md](./002-database-design.md)
- [003-api-design.md](./003-api-design.md)
- [004-authentication-authorization.md](./004-authentication-authorization.md)
- [005-security-design.md](./005-security-design.md)
- [006-technical-decisions.md](./006-technical-decisions.md)

---

## Daftar Isi

1. [Ringkasan Arsitektur](#1-ringkasan-arsitektur)
2. [Gaya Arsitektur dan Justifikasi](#2-gaya-arsitektur-dan-justifikasi)
3. [Konteks Sistem (C4 Level 1)](#3-konteks-sistem-c4-level-1)
4. [Arsitektur Container (C4 Level 2)](#4-arsitektur-container-c4-level-2)
5. [Komponen Utama dan Tanggung Jawab (C4 Level 3)](#5-komponen-utama-dan-tanggung-jawab-c4-level-3)
6. [Alur Interaksi dan Data Utama (Sequence Diagrams)](#6-alur-interaksi-dan-data-utama-sequence-diagrams)
7. [Integrasi Eksternal dan Ketergantungan](#7-integrasi-eksternal-dan-ketergantungan)
8. [Arsitektur Deployment](#8-arsitektur-deployment)
9. [Pertimbangan Skalabilitas, Reliabilitas, dan Maintainability](#9-pertimbangan-skalabilitas-reliabilitas-dan-maintainability)
10. [Status Keputusan dan Celah Teknis](#10-status-keputusan-dan-celah-teknis)

---

## 1. Ringkasan Arsitektur

Swith adalah aplikasi web marketplace B2B/UMKM yang mempertemukan **Pemasok** (pabrik, toko, bengkel/usaha pemilik bahan sisa produksi, overstock, dan barang bekas layak pakai) dengan **Peminta** (UMKM, pengrajin, pengepul) di wilayah **Bandung dan sekitarnya** (`003-project-scope.md`).

Arsitektur dirancang untuk menjawab tiga kebutuhan utama bisnis dan lomba (deadline 17 Desember 2026, 14 hari pengerjaan MVP):
1. **Kepercayaan dan Integritas Transaksi:** Verifikasi Pemasok oleh Admin (`US-104`, `US-105`), pembayaran *escrow* melalui penyedia pembayaran berlisensi dalam mode sandbox (`US-401`–`US-406`), serta pemisahan ketat antara data publik dan data privat (`SR-026`, `SR-027`, `SR-051`, `SR-054`).
2. **Konsistensi Stok dan State Machine:** Pengurangan/pengembalian stok dan transisi status pesanan/permintaan harus berjalan atomik tanpa *race condition* (`SR-033`, `SR-039`, `SR-046`, `SR-047`, `SR-401-04`).
3. **Kinerja dan Kecepatan Pengembangan:** Aplikasi web responsif, mudah di-deploy dalam satu monorepo, minim overhead operasional, dan cepat diakses saat penilaian juri (`K2: 30%`, `K3: 25%`).

> **Status Stack Teknologi:** Yang sudah pasti ditetapkan tim saat ini baru **Next.js (App Router)** dan **Prisma 7 ORM**. Komponen lain dalam dokumen ini—seperti hosting (**Vercel**), penyedia basis data (**Supabase PostgreSQL** / alternatif **Neon**), **Better Auth** (mengacu `004-security-requirements.md`), **Supabase Storage**, **iPaymu (sandbox)**, serta **Supabase `pg_cron` / `cron-job.org`**—masih berstatus **Draft / Usulan (`Proposed`)** dan dapat berubah sebelum persetujuan tim. Rincian status tiap keputusan tercatat di [006-technical-decisions.md](./006-technical-decisions.md).

---

## 2. Gaya Arsitektur dan Justifikasi

**Gaya arsitektur yang diusulkan (Proposed: ADR-001):** **Modular Monolith** dalam satu repositori Next.js (App Router).

| Aspek | Alasan Pemilihan Modular Monolith |
|---|---|
| **Transaksi ACID Lintas Domain** | Pembuatan pesanan (`US-401`), persetujuan permintaan gratis (`US-502`), dan penutupan postingan (`US-204`) membutuhkan transaksi basis data atomik antara modul `Listing`, `Order`/`FreeRequest`, dan `Notification` (`SR-046`, `SR-047`, `SR-401-04`). Di modular monolith, ini selesai dengan transaksi SQL tunggal tanpa *distributed transaction* atau *saga*. |
| **Skala dan Timeline MVP** | Target awal satu wilayah (Bandung dan sekitarnya) dengan waktu pengerjaan 14 hari. Microservices akan menambah kompleksitas jaringan, deployment, observabilitas, dan *eventual consistency* yang tidak dibenarkan oleh skala MVP. |
| **Kepatuhan Deliverable Lomba** | `001-project-vision.md` mensyaratkan monorepo bila frontend dan backend terpisah, serta satu tautan web yang stabil dan cepat saat dinilai juri. |
| **Maintainability** | Pemisahan batas modul yang tegas di dalam satu proses (per domain: `auth`, `profile`, `verification`, `listing`, `order`, `free-request`, `notification`, `storage`) memudahkan tim bekerja paralel dan membuka jalur ekstraksi layanan di masa depan jika skala nasional terwujud. |

---

## 3. Konteks Sistem (C4 Level 1)

Diagram berikut menggambarkan pengguna utama Swith dan sistem eksternal yang berinteraksi dengannya. Pengiriman barang dan koordinasi tatap muka berada di luar sistem (`003-project-scope.md`).

```mermaid
flowchart TB
    subgraph Actors["Pengguna (Actors)"]
        guest["Pengunjung<br/>Jelajah & cari katalog publik (US-301..304)"]
        supplier["Pemasok<br/>Pabrik/toko/bengkel pemilik surplus"]
        requester["Peminta<br/>UMKM/pengrajin/pengepul"]
        admin["Admin<br/>Verifikasi Pemasok & putus sengketa E4"]
    end

    swith["Swith Web Application<br/>(Marketplace B2B/UMKM Bandung & Sekitarnya)"]

    subgraph External["Sistem Eksternal"]
        payment_gw["iPaymu (Sandbox)<br/>Escrow, Webhook Notify, Payout/Refund Adapter"]
        storage["Supabase Storage<br/>Berkas verifikasi (privat) & foto barang (publik)"]
        whatsapp["WhatsApp (Luar Platform)<br/>Koordinasi pengambilan via tautan wa.me"]
    end

    guest -- "HTTPS: Cari & lihat barang" --> swith
    supplier -- "HTTPS: Profil, postingan, pesanan, permintaan gratis" --> swith
    requester -- "HTTPS: Pesanan berbayar & permintaan gratis" --> swith
    admin -- "HTTPS: Review verifikasi & sengketa E4" --> swith

    swith -- "HTTPS REST API: Checkout, Payout, Refund" --> payment_gw
    payment_gw -- "HTTPS Webhook + Signature" --> swith
    swith -- "HTTPS / S3 API" --> storage
    supplier -. "Tautan wa.me (setelah Dibayar / Disetujui)" .-> whatsapp
    requester -. "Tautan wa.me (setelah Dibayar / Disetujui)" .-> whatsapp
```

---

## 4. Arsitektur Container (C4 Level 2)

```mermaid
flowchart TB
    users["Pengunjung, Pemasok, Peminta, Admin<br/>(Browser Desktop / Mobile)"]

    subgraph SwithBoundary["Swith Platform (Next.js App Router Modular Monolith di Vercel)"]
        web_app["Web Frontend & SSR/RSC Shell<br/>Next.js App Router (ADR-002)<br/>Halaman publik bebas data per pengguna (SR-054)"]
        api_server["Route Handlers & Domain Services<br/>Node.js / TypeScript + Better Auth + Prisma 7<br/>Auth, AuthZ, State Machine, Stok Atomik, Webhook"]
        scheduler["Scheduled Cron Trigger<br/>Supabase pg_cron / cron-job.org tiap 5m (ADR-009)<br/>Expiry 60m, Auto-confirm 7d, Retry, Cleanup 14d"]
        db[("Relational Database<br/>Supabase PostgreSQL / alt. Neon (ADR-003)")]
        obj_storage[("Supabase Storage<br/>Private Verification & Public Listings Buckets<br/>(ADR-005)")]
    end

    payment_gw["iPaymu Sandbox<br/>Redirect/Direct Payment, Notify Webhook, Payout/Refund Adapter"]

    users -- "HTTPS" --> web_app
    web_app -- "HTTPS JSON & Session Cookie (Same-Origin)" --> api_server
    api_server -- "TLS / Parameterized SQL (ACID)" --> db
    api_server -- "HTTPS: Upload & Authorized Stream" --> obj_storage
    api_server -- "HTTPS API: Checkout, Payout, Refund" --> payment_gw
    payment_gw -- "HTTPS Webhook + HMAC Signature" --> api_server
    scheduler -- "TLS / SQL (Idempoten)" --> db
    scheduler -- "HTTPS: Retry Payout/Refund" --> payment_gw
```

---

## 5. Komponen Utama dan Tanggung Jawab (C4 Level 3)

Di dalam `Backend API & Domain Services`, kode dibagi menjadi modul domain yang terisolasi agar setiap komponen memiliki satu tanggung jawab jelas:

```mermaid
flowchart TB
    subgraph Edge["HTTP & Security Middleware Layer"]
        MW1["HTTPS & Security Headers<br/>(HSTS, X-Frame-Options/CSP, Cache-Control)"]
        MW2["Origin / CSRF Guard<br/>(SR-035)"]
        MW3["Rate Limiter<br/>(SR-001, SR-016, SR-031, SR-041, SR-044)"]
        MW4["Auth & Session Resolver<br/>(Better Auth, DB-backed, SR-034)"]
        MW5["Structured JSON Logger<br/>(SR-008, SR-018..024)"]
    end

    subgraph Modules["Domain Modules"]
        M_Auth["Auth Module<br/>(US-101, US-102)"]
        M_Profile["Profile & Verification Module<br/>(US-103, US-104, US-105)"]
        M_Listing["Listing & Catalog Module<br/>(US-201..204, US-301..304)"]
        M_Order["Order & Escrow Module<br/>(US-401..407)"]
        M_Free["Free Request Module<br/>(US-501..503, US-505)"]
        M_Notif["Notification Module<br/>(US-408, US-504)"]
        M_File["File & Media Module<br/>(SR-025, SR-026)"]
        M_Region["Region Master Module<br/>(Bandung & Sekitarnya)"]
    end

    subgraph Infra["Infrastructure Adapters"]
        DB[("PostgreSQL<br/>Repository & Tx Manager")]
        PGW["Payment Gateway Adapter<br/>(Sandbox + Webhook Verifier)"]
        OBJ["Object Storage Adapter<br/>(Private & Public Buckets)"]
    end

    Edge --> Modules
    M_Auth --> DB
    M_Profile --> DB
    M_Profile --> M_File
    M_Profile --> M_Region
    M_Listing --> DB
    M_Listing --> M_File
    M_Listing --> M_Region
    M_Order --> DB
    M_Order --> PGW
    M_Order --> M_Notif
    M_Free --> DB
    M_Free --> M_Notif
    M_Notif --> DB
    M_File --> OBJ
```

### Tabel Tanggung Jawab Modul

| Modul | Tanggung Jawab Utama | Story & SR Terkait |
|---|---|---|
| **Auth Module** | Registrasi (normalisasi email, paksa role `pemasok`/`peminta`), login/logout, manajemen sesi server-side via Better Auth, verifikasi ulang kata sandi (`SR-042`), seeding/provisioning Admin terkontrol (`SR-014`). | `US-101`, `US-102`, `SR-001`–`SR-017`, `SR-042` |
| **Profile & Verification Module** | Pengisian profil Pemasok & Peminta, kalkulasi kelengkapan profil Peminta di server, antrean verifikasi & revisi Pemasok, diff nilai lama vs baru untuk Admin, riwayat keputusan immutable. | `US-103`, `US-104`, `US-105`, `SR-026`–`SR-041` |
| **Listing & Catalog Module** | CRUD postingan oleh Pemasok terverifikasi, *optimistic locking* saat edit stok, penguncian `listing_type`/`unit` saat ada permintaan aktif, penutupan postingan + penolakan otomatis permintaan `Menunggu`, pencarian & filter katalog publik. | `US-201`–`US-204`, `US-301`–`US-304`, `SR-027`, `SR-046`, `SR-047`, `SR-054`, `SR-057` |
| **Order & Escrow Module** | Pembuatan pesanan + pengurangan stok atomik, penguncian harga & salinan profil Peminta, integrasi checkout & webhook penyedia pembayaran, state machine pesanan, pelacakan terpisah `payout`/`refund`, sengketa & keputusan final Admin, auto-confirm 7 hari, riwayat pesanan berpaginasi. | `US-401`–`US-407`, `SR-043`, `SR-045`, `SR-401-01`–`SR-407-01` |
| **Free Request Module** | Pengajuan permintaan barang gratis dengan pembatas perilaku & jeda pembatalan, evaluasi usia kedaluwarsa 14 hari pada runtime (`SR-053`), persetujuan/penolakan/pembatalan dengan stok atomik, riwayat status append-only (`SR-056`), endpoint pembukaan kontak WhatsApp (`SR-050`, `SR-051`). | `US-501`–`US-503`, `US-505`, `SR-044`–`SR-053`, `SR-056` |
| **Notification Module** | Pembuatan notifikasi in-app idempoten untuk perubahan status pesanan (`US-408`) dan penggabungan notifikasi permintaan barang gratis per barang (`US-504`), status baca/belum baca, bebas data sensitif & WhatsApp. | `US-408`, `US-504`, `SR-029`, `SR-051`, `SR-402-04`, `SR-404-01` |
| **File & Media Module** | Validasi magic bytes, ukuran, dan ekstensi berkas verifikasi (`SR-025`), penamaan file acak (UUID), penyimpanan ke bucket privat, streaming unduhan terotorisasi dengan `Content-Disposition: attachment`, serta unggahan foto barang publik (`US-201`). | `US-103`, `US-105`, `US-201`, `SR-025`, `SR-026`, `SR-031` |
| **Region Master Module** | Menyediakan daftar referensi terpusat Kota/Kabupaten dan Kecamatan wilayah Bandung dan sekitarnya untuk validasi daftar putih profil, postingan, dan filter katalog. | `US-103`, `US-201`, `US-304`, `SR-028` |

---

## 6. Alur Interaksi dan Data Utama (Sequence Diagrams)

### 6.1 Alur Verifikasi & Revisi Profil Pemasok (`US-103`, `US-104`, `US-105`)

```mermaid
sequenceDiagram
    actor Pemasok
    participant API as Backend API
    participant DB as PostgreSQL
    participant Storage as Private Object Storage
    actor Admin

    Pemasok->>API: POST /api/v1/files/verification (JPG/PNG/PDF <= 4MB)
    API->>API: Validasi magic bytes, ukuran, rate limit (SR-025, SR-031)
    API->>Storage: Simpan dengan key acak (UUID)
    API->>DB: Insert verification_files (owner = Pemasok)
    API-->>Pemasok: 201 Created (fileId)

    Pemasok->>API: POST /api/v1/profile/supplier/submissions (data + fileIds)
    API->>DB: BEGIN TX: Cek tidak ada pending submission (SR-039), cek kepemilikan file (SR-037)
    API->>DB: Insert supplier_profile_submissions (status='pending') + COMMIT
    API-->>Pemasok: 201 Created (status: pending)

    Admin->>API: GET /api/v1/admin/verifications (terlama dulu)
    API->>DB: Query pending submissions + diff vs active_submission
    API-->>Admin: 200 OK (daftar antrean)

    Admin->>API: POST /api/v1/admin/verifications/{submissionId}/decision (approve/reject)
    API->>DB: BEGIN TX: Lock submission WHERE status='pending' (SR-033, SR-039)
    alt Approve
        API->>DB: Update submission status='approved', update supplier_profiles.active_submission_id & verification_status='verified'
    else Reject (alasan 10-500 karakter)
        API->>DB: Update submission status='rejected', simpan rejection_reason
    end
    API->>DB: COMMIT
    API-->>Admin: 200 OK (berlaku langsung pada request berikutnya, SR-034)
```

### 6.2 Alur Transaksi Berbayar Escrow & Pelepasan Dana (`US-401`, `US-402`, `US-403`)

```mermaid
sequenceDiagram
    actor Peminta
    participant API as Backend API
    participant DB as PostgreSQL
    participant PGW as Payment Provider (Sandbox)

    Peminta->>API: POST /api/v1/orders (listingId, quantity, expectedUnitPrice)
    API->>DB: BEGIN TX: Cek profil lengkap (SR-401-01), batas pending <=3 & 1/barang (SR-043)
    API->>DB: SELECT listings FOR UPDATE: cek aktif, paid, harga cocok, stok >= qty
    API->>DB: Kurangi stok (jika 0 -> status='out_of_stock'), insert orders (snapshot harga & profil Peminta) + COMMIT
    API-->>Peminta: 201 Created (orderId, totalAmount, status='pending_payment')

    Peminta->>API: POST /api/v1/orders/{id}/pay
    API->>PGW: Create Payment Session (totalAmount terkunci, idempotencyKey)
    PGW-->>API: checkoutUrl, providerRefId
    API->>DB: Simpan payment_transactions
    API-->>Peminta: 200 OK (checkoutUrl)

    Note over Peminta,PGW: Peminta menyelesaikan pembayaran di halaman sandbox penyedia

    PGW->>API: POST /api/v1/webhooks/payment (payload + signature)
    API->>API: Verifikasi signature HMAC/API (fail-closed, SR-402-03, SR-402-05)
    API->>DB: BEGIN TX: Cek webhook_events idempotency (SR-402-04), lock order
    alt Order masih 'pending_payment'
        API->>DB: Update order status='paid', paid_at=NOW(), auto_confirm_at=NOW()+7d
        API->>DB: Insert notifications untuk Pemasok & Peminta (idempoten)
    else Order sudah 'cancelled' (Pembayaran Terlambat)
        API->>DB: Catat late_paid, buat escrow_settlements (type='refund', status='pending')
    end
    API->>DB: COMMIT
    API-->>PGW: 200 OK

    Note over Peminta,API: Setelah koordinasi WhatsApp & barang diterima

    Peminta->>API: POST /api/v1/orders/{id}/confirm-receipt
    API->>DB: BEGIN TX: Lock order WHERE status='paid', cek belum ada settlement/dispute (SR-401-04)
    API->>DB: Insert escrow_settlements (type='payout', status='pending', idempotencyKey) + COMMIT
    API->>PGW: Trigger Payout ke Pemasok (idempotencyKey)
    alt Payout terkonfirmasi berhasil
        API->>DB: Update settlement='succeeded', order status='completed', insert notifications
        API-->>Peminta: 200 OK (status='completed')
    else Payout tertunda/gagal
        API->>DB: Update settlement='processing'/'failed' (order tetap 'paid', SR-402-05)
        API-->>Peminta: 202 Accepted (payout sedang diproses / akan dicoba ulang)
    end
```

### 6.3 Alur Permintaan Barang Gratis & Pembukaan Kontak (`US-501`, `US-502`, `US-503`)

```mermaid
sequenceDiagram
    actor Peminta
    participant API as Backend API
    participant DB as PostgreSQL
    actor Pemasok

    Peminta->>API: POST /api/v1/free-requests (listingId, quantity, note)
    API->>DB: BEGIN TX: Cek profil lengkap, barang gratis & aktif, evaluasi expiry runtime (SR-053)
    API->>DB: Cek batas: 1/barang, <=5/Peminta, <=20/barang, jeda 10m pasca batal (SR-044)
    API->>DB: Insert free_requests (snapshot Peminta & barang) + insert free_request_status_history + upsert aggregated notification Pemasok + COMMIT
    API-->>Peminta: 201 Created (status='pending', stok tidak berkurang)

    Pemasok->>API: POST /api/v1/free-requests/{id}/approve
    API->>DB: BEGIN TX: Lock free_request & listing FOR UPDATE (SR-046, SR-047)
    API->>DB: Cek pemilik barang, status='pending', belum kedaluwarsa (NOW() < expires_at), stok >= qty
    API->>DB: Kurangi stok (jika 0 -> 'out_of_stock'), update status='approved', insert history + notification Peminta + COMMIT
    API-->>Pemasok: 200 OK (status='approved')

    Peminta->>API: GET /api/v1/free-requests/{id}/contact
    API->>DB: Cek pemilik permintaan & status='approved' (SR-051), baca WhatsApp dari profil aktif Pemasok (SR-040)
    API-->>Peminta: 200 OK (whatsappUrl: https://wa.me/62... dengan teks ter-encode, SR-050)
```

---

## 7. Integrasi Eksternal dan Ketergantungan

| Integrasi | Sifat | Tujuan | Kontrak & Pengamanan | Status |
|---|---|---|---|---|
| **iPaymu (Sandbox)** | Kritis (Epic E4) | Memproses pembayaran masuk escrow, menerima webhook notify terverifikasi, serta mengeksekusi pelepasan dana (*payout*) dan pengembalian dana (*refund*) via *PaymentGateway Adapter* (dengan fallback simulasi teraudit bila endpoint payout/refund sandbox iPaymu tidak tersedia). | Komunikasi HTTPS, verifikasi signature webhook (*fail-closed*), *idempotency key* untuk setiap payout/refund (`SR-402-03`, `SR-402-04`, `SR-402-05`). | **Usulan / Draft** (lihat ADR-004) |
| **Supabase Storage** | Kritis (E1 & E2) | Menyimpan berkas verifikasi Pemasok di bucket privat (`SR-025`, `SR-026`) dan foto barang di bucket publik (`US-201`). | Bucket privat tanpa akses publik; berkas (usulan maks 4 MB) diunggah & disajikan hanya melalui proxy Route Handler Next.js setelah cek otorisasi + `Content-Disposition: attachment`. | **Usulan / Draft** (lihat ADR-005) |
| **WhatsApp (`wa.me`)** | Tautan Eksternal (E4 & E5) | Membuka jendela koordinasi pengambilan barang di luar platform. | Bukan integrasi API. Tautan dibangun di server/klien dari nomor ternormalisasi dengan host tetap `https://wa.me/<digit>`, teks di-encode, `rel="noopener noreferrer"` (`SR-050`). | **Mengacu Requirements (`US-503`, `SR-050`)** |

---

## 8. Arsitektur Deployment

Untuk memenuhi kriteria lomba (akses publik lancar, HTTPS wajib per `SR-010`, monorepo, biaya rendah/gratis untuk MVP), topologi deployment yang diusulkan adalah single-region (Asia Tenggara / Singapura atau Jakarta) di balik reverse proxy TLS:

```mermaid
flowchart LR
    Client["Browser Pengguna<br/>(Desktop / Mobile)"]
    Proxy["Vercel Edge Network<br/>(TLS 1.2/1.3, HSTS, Trusted IP)"]
    App["Next.js App Router on Vercel<br/>(RSC + Route Handlers + Better Auth + Prisma 7)"]
    Cron["Supabase pg_cron / cron-job.org<br/>(Tiap 5 menit + Secret Header)"]
    DB[("Supabase PostgreSQL / alt. Neon<br/>(TLS + Automated Backup)")]
    Obj["Supabase Storage<br/>(Private Bucket + Public Bucket)"]
    PGW["iPaymu Sandbox"]

    Client -- "HTTPS" --> Proxy
    Proxy -- "Internal Serverless Invoke" --> App
    App -- "TLS SQL (Prisma 7)" --> DB
    App -- "HTTPS API" --> Obj
    App -- "HTTPS API" --> PGW
    PGW -- "HTTPS Webhook" --> Proxy
    Cron -- "HTTPS Internal Endpoint + Secret" --> Proxy
```

**Catatan Keamanan Deployment:**
- Aplikasi hanya dapat diakses melalui HTTPS; permintaan HTTP dialihkan ke HTTPS (`SR-010`).
- `trustedOrigins` di produksi hanya berisi domain produksi dan tidak boleh memuat `localhost` (`SR-035`).
- Penanganan header IP klien (`X-Forwarded-For` / `CF-Connecting-IP`) hanya mempercayai hop reverse proxy resmi agar *rate limiter* tidak dapat dipalsukan (`SR-001`, `SR-016`, ADR-008).

---

## 9. Pertimbangan Skalabilitas, Reliabilitas, dan Maintainability

1. **Skalabilitas (Jangka Pendek vs Panjang):**
   - **Stateless App Layer:** Karena sesi disimpan di basis data (bukan memori proses), instance aplikasi dapat diskalakan secara horizontal bila trafik meningkat.
   - **Pemisahan Cache Publik vs Privat (`SR-054`):** Halaman katalog dan detail barang publik bebas dari data per pengguna sehingga aman di-cache (CDN/browser), sementara seluruh endpoint terautentikasi mengirim `Cache-Control: no-store, private`.
   - **Query Terindeks:** Filter katalog publik (`status`, `category`, `listing_type`, `regency_id`, `district_id`) dan riwayat pesanan berpaginasi maksimal 30 baris (`SR-407-01`) didukung indeks komposit.
2. **Reliabilitas:**
   - **Runtime Expiry Fallback (`SR-053`):** Kedaluwarsa permintaan barang gratis (14 hari) dan pesanan menunggu pembayaran (60 menit) dievaluasi langsung di server berdasarkan timestamp UTC saat akses/mutasi, sehingga sistem tetap akurat meskipun *cron job* terlambat atau gagal sementara.
   - **Idempotency & Retry Aman (`SR-402-04`, `SR-402-05`):** Webhook pembayaran dan proses payout/refund bersifat idempoten; kegagalan sementara penyedia pembayaran tidak mengubah status pesanan menjadi berhasil secara keliru (*fail-closed*) dan dapat dicoba ulang oleh worker.
3. **Maintainability:**
   - Batas modul domain yang eksplisit di dalam monorepo.
   - Fungsi transisi state machine terpusat untuk `orders` (`SR-402-02`) dan `free_requests` (`SR-046`) sehingga aturan bisnis tidak tersebar di banyak controller.

---

## 10. Status Keputusan dan Celah Teknis

| Item | Status | Keterangan / Tindak Lanjut |
|---|---|---|
| **Next.js (App Router)** & **Prisma 7 ORM** | **Sudah Pasti (ADR-002, ADR-003)** | Satu-satunya keputusan teknologi yang sudah pasti disepakati saat ini. |
| Gaya Arsitektur Modular Monolith | **Draft / Usulan (ADR-001)** | Menunggu persetujuan tim. |
| Hosting (Vercel), DB Provider (Supabase PostgreSQL / alt. Neon), Storage (Supabase Storage), Payment (iPaymu Sandbox), Better Auth | **Draft / Usulan (ADR-002..ADR-005, ADR-007)** | Masih dapat berubah; menunggu diskusi dan persetujuan tim. |
| Rate Limit DB, Cron 5 menit (`pg_cron`/`cron-job.org`), & Angka Batas | **Draft / Usulan (ADR-006, ADR-008, ADR-009)** | Menunggu persetujuan tim dan sinkronisasi dengan pilihan hosting final. |
| Tujuan pencairan dana Pemasok (bank/e-wallet) & Cakupan wilayah demo (Kota Bandung) | **Draft / Usulan (ADR-004, ADR-010)** | Masih dapat berubah; jika disetujui tim, perlu disinkronkan ke `003-acceptance-criteria.md`. |
