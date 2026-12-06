# API Overview and Conventions

**Nama project:** Swith  
**Status:** Draft (Belum Disetujui Tim — masih dapat berubah)  
**Dokumen terkait:** [002-api-endpoints.md](./002-api-endpoints.md), [003-request-response-contracts.md](./003-request-response-contracts.md), [004-error-handling.md](./004-error-handling.md)

---

## 1. Gaya Komunikasi & Keamanan Dasar

- **Protokol:** RESTful HTTP/JSON di atas **HTTPS** (`SR-010`), *same-origin* melalui Next.js Route Handlers.
- **Autentikasi:** Cookie sesi server-side (`HttpOnly`, `Secure`, `SameSite=Lax`, prefix `__Secure-`, `SR-004`, `SR-007`) — tanpa token di `localStorage`.
- **Proteksi CSRF / Origin (`SR-035`):** Seluruh aksi yang mengubah data wajib non-GET (`POST`, `PUT`, `PATCH`, `DELETE`) dan memvalidasi header `Origin` terhadap daftar `trustedOrigins` produksi.
- **Isolasi Publik vs Privat (`SR-027`, `SR-052`, `SR-054`, `SR-062`):**
  - Endpoint publik (`/api/v1/listings`, `/api/v1/listings/{id}`, `/api/v1/regions`) tidak membaca sesi pengguna dan hanya mengembalikan field daftar putih.
  - Endpoint terautentikasi wajib mengirim `Cache-Control: no-store, private`.

## 2. Konvensi Penamaan, Versioning, & Idempotency

- **Versioning:** Prefix `/api/v1/...` untuk endpoint aplikasi; `/api/auth/...` untuk handler autentikasi; `/api/internal/...` untuk pemicu cron internal.
- **Resource & ID:** Plural *kebab-case* (`/free-requests`, `/order-disputes`) dengan UUID non-sequential (`SR-048`, `SR-060`).
- **Transisi State Machine:** Sub-resource kata kerja eksplisit berbasis `POST` (misal `POST /api/v1/orders/{id}/confirm-receipt`, `POST /api/v1/free-requests/{id}/approve`) agar klien tidak pernah mengirim field `status` mentah (`SR-038`, `SR-049`, `SR-058`).
- **Idempotency (`SR-402-04`):** Webhook memakai `provider_event_id` di `webhook_events`; payout/refund memakai `idempotency_key` deterministik di `escrow_settlements`.
- **Batasan Cakupan:** Tidak ada endpoint untuk chat, logistik/pengiriman, tawar-menawar, atau registrasi Admin (`003-project-scope.md`).
