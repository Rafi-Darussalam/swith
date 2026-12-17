# Backend Communication, Server Actions, & API Boundaries

**Nama project:** Swith  
**Status:** Confirmed (`ADR-011` & `ADR-012` berstatus `Accepted`)  
**Dokumen terkait:** [002-api-endpoints.md](./002-api-endpoints.md), [003-request-response-contracts.md](./003-request-response-contracts.md), [004-error-handling.md](./004-error-handling.md), [09-frontend/002-data-fetching-and-state-management.md](../09-frontend/002-data-fetching-and-state-management.md), [08-adr/ADR-011-backend-server-actions-and-api-boundaries.md](../08-adr/ADR-011-backend-server-actions-and-api-boundaries.md), [08-adr/ADR-019-cursor-pagination-for-public-listings.md](../08-adr/ADR-019-cursor-pagination-for-public-listings.md)

---

## 1. Filosofi Arsitektur Backend (_Server Actions First, Selective Route Handlers_)

Swith **tidak** membangun full REST API untuk seluruh fitur internal (`ADR-011`). Sebagai Modular Monolith Next.js App Router, tanggung jawab tiap lapisan komunikasi ditetapkan secara tegas:

| Lapisan | Mekanisme | Tanggung Jawab Utama |
| --- | --- | --- |
| **Initial Reads** | **React Server Components (RSC)** | Membaca data awal halaman (katalog publik, detail barang, dashboard Pemasok/Peminta/Admin, riwayat pesanan/permintaan) langsung melalui **Domain Services** tanpa overhead HTTP internal. |
| **Mutasi Internal** | **Next.js Server Actions** | Seluruh operasi tulis/mutasi dari UI internal (pengajuan profil, verifikasi Admin, CRUD & penutupan postingan, pembuatan/pembatalan/konfirmasi/sengketa pesanan, pengajuan/persetujuan/penolakan permintaan gratis, tandai notifikasi dibaca). |
| **Client-Side Dynamic Reads** | **TanStack Query + Selective `GET` Route Handlers** | Pembacaan dinamis di sisi klien yang butuh polling, filter interaktif, atau isolasi sesi dari halaman publik (`SR-054`): katalog publik menggunakan `useInfiniteQuery` dan cursor (`ADR-019`), sedangkan notifikasi, `my-request-status`, status pesanan pasca-pembayaran, kontak WhatsApp _on-demand_, ringkasan sesi (`me`), dan master wilayah menggunakan query sesuai kebutuhan resource. |
| **Integrasi Eksternal, Auth, Cron, & Berkas** | **Route Handlers** | Endpoint HTTP eksplisit yang secara teknis wajib berupa HTTP Route Handler: Better Auth (`/api/auth/[...all]`), Payment Webhook (`POST /api/v1/webhooks/payment`), Internal Cron (`POST /api/internal/cron/tick`), unggah berkas multipart (`POST /api/v1/files/*`), dan streaming unduhan privat (`GET /api/v1/files/verification/{fileId}`). |
| **Logika Bisnis** | **Domain Services (`src/modules/*`)** | Satu-satunya tempat aturan bisnis, state machine, kalkulasi snapshot, kuota, dan orkestrasi transaksi. **Terpisah dari UI, Server Actions, dan Route Handlers** sehingga mudah diuji dengan Vitest (`ADR-014`). |
| **Akses Basis Data** | **Prisma 7 ORM (`src/lib/prisma.ts`)** | Query terparameterisasi, `prisma.$transaction`, `SELECT ... FOR UPDATE`, dan _optimistic locking_ (`ADR-003`). Tidak pernah diimpor di komponen klien. |
| **Integrasi API Eksternal** | **Server-Side Adapters (`src/lib/adapters/*`)** | `PaymentGatewayAdapter` (`ADR-004`) dan `StorageAdapter` (`ADR-005`) hanya dipanggil dari server (Domain Services / Route Handlers); kredensial tidak pernah diekspos ke klien. |

## 2. Aturan Keamanan Wajib untuk Server Actions & Route Handlers

1. **Server Actions Tidak Otomatis Aman:** Setiap Server Action di Next.js adalah endpoint `POST` yang dapat dipanggil langsung oleh klien. Seluruh Server Actions wajib memakai **wrapper guard terpusat (`createSafeAction`)** yang mengeksekusi secara berurutan:
   - Validasi Origin / CSRF (`SR-035`: `allowedOrigins` Next.js + pengecekan eksplisit header `Origin`).
   - Resolusi sesi server-side dari database tanpa `cookieCache` (`SR-034`) + pemeriksaan peran (`pemasok`, `peminta`, `admin`) & status akun (`verified` / `isProfileComplete`).
   - Pemeriksaan rate limit persisten di tabel `rate_limit_buckets` (`SR-041`, `SR-044`).
   - Validasi input memakai skema **Zod `strict()`** (`SR-028`, `SR-038`, `SR-049`, `SR-058`).
   - Pemanggilan **Domain Service** (tanpa query Prisma atau logika bisnis kompleks di dalam Server Action).
2. **Transaksi Database:** Seluruh transaksi atomik (`prisma.$transaction` + `SELECT ... FOR UPDATE`) dikelola di dalam **Domain Services**, bukan di dalam Server Actions atau Route Handlers.
3. **Autentikasi & Isolasi Cache (`SR-004`, `SR-054`):**
   - Sesi menggunakan cookie `HttpOnly`, `Secure`, `SameSite=Lax`, prefix `__Secure-` (tanpa token di `localStorage`).
   - Route Handler publik (`/api/v1/listings`, `/api/v1/regions`) tidak membaca sesi pengguna dan hanya mengembalikan proyeksi daftar putih (`SR-027`, `SR-062`).
   - Route Handler terautentikasi wajib mengirim `Cache-Control: no-store, private` (`SR-054`).
4. **Invalidasi Cache Pasca-Mutasi:**
   - Server Action menjalankan `revalidatePath(...)` / `revalidateTag(...)` setelah transaksi DB commit untuk memperbarui RSC.
   - Klien (via `useMutation.onSuccess`) menjalankan `queryClient.invalidateQueries(...)` untuk memperbarui cache TanStack Query terkait ([09-frontend/002-data-fetching-and-state-management.md](../09-frontend/002-data-fetching-and-state-management.md)).
5. **Idempotency & Batasan Cakupan:**
   - Webhook memakai `provider_event_id` di `webhook_events`; payout/refund memakai `idempotency_key` deterministik di `escrow_settlements` (`SR-402-04`).
   - Tidak ada operasi untuk chat, logistik/pengiriman, tawar-menawar, atau registrasi Admin (`003-project-scope.md`).
