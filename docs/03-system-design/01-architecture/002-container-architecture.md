# Container Architecture (C4 Level 2)

**Nama project:** Swith  
**Status:** Draft Terkonsolidasi (Next.js App Router, Prisma 7, Server Actions + Route Handlers Selektif, TanStack Query, dan shadcn/ui berstatus `Accepted`)  
**Dokumen terkait:** [001-system-context.md](./001-system-context.md), [003-component-architecture.md](./003-component-architecture.md), [09-frontend/001-ui-component-architecture.md](../09-frontend/001-ui-component-architecture.md), [09-frontend/002-data-fetching-and-state-management.md](../09-frontend/002-data-fetching-and-state-management.md), [ADR-001](../08-adr/ADR-001-architecture-style.md), [ADR-002](../08-adr/ADR-002-web-framework-and-hosting.md), [ADR-011](../08-adr/ADR-011-backend-server-actions-and-api-boundaries.md), [ADR-012](../08-adr/ADR-012-data-fetching-tanstack-query.md), [ADR-013](../08-adr/ADR-013-ui-components-shadcn-ui.md)

---

## 1. Gaya Arsitektur (Usulan: ADR-001)

Swith diusulkan menggunakan **Modular Monolith** dalam satu repositori **Next.js (App Router)**. Justifikasi:

- **Transaksi ACID lintas domain:** Pembuatan pesanan (`US-401`), persetujuan permintaan gratis (`US-502`), dan penutupan postingan (`US-204`) membutuhkan transaksi atomik antara `listings`, `orders`/`free_requests`, dan `notifications` (`SR-046`, `SR-047`, `SR-061`, `SR-401-04`).
- **Batas waktu MVP 14 hari:** Menghindari overhead _distributed transaction_, orkestrasi microservices, dan deployment terpisah.
- **Batas modul tegas:** Memisahkan lapisan transport (RSC, Server Actions, Route Handlers selektif) dari **Domain Services**, memudahkan pengujian dengan Vitest (`ADR-014`) dan ekstraksi layanan di masa depan jika skala nasional terwujud.

## 2. Diagram Container

```mermaid
flowchart TB
    users["Pengunjung, Pemasok, Peminta, Admin<br/>(Browser Desktop / Mobile)"]

    subgraph SwithBoundary["Swith Platform (Next.js App Router — Modular Monolith)"]
        web_app["Web Frontend (RSC + Client Components)<br/>Next.js App Router + shadcn/ui + Tailwind v4 + TanStack Query<br/>Halaman publik bebas data per pengguna (SR-054)"]
        backend_layer["Server Actions, Selective Route Handlers & Domain Services<br/>Node.js / TypeScript + Prisma 7 (Accepted)<br/>+ Better Auth (Proposed: ADR-007)"]
        scheduler["Scheduled Cron Trigger<br/>(Proposed: pg_cron / cron-job.org tiap 5m — ADR-009)<br/>Expiry 60m, Auto-confirm 7d, Retry, Cleanup 14d"]
        db[("Relational Database<br/>(Proposed: Supabase PostgreSQL / alt. Neon — ADR-003)")]
        obj_storage[("Object Storage<br/>(Proposed: Supabase Storage Private & Public — ADR-005)")]
    end

    payment_gw["Payment Provider Sandbox<br/>(Proposed: iPaymu — ADR-004)"]

    users -- "HTTPS" --> web_app
    web_app -- "RSC Direct Call / Server Actions (Mutasi) / Selective GET & File RH" --> backend_layer
    backend_layer -- "TLS / Parameterized SQL (Prisma 7)" --> db
    backend_layer -- "HTTPS: Upload & Authorized Stream" --> obj_storage
    backend_layer -- "HTTPS API: Checkout, Payout, Refund" --> payment_gw
    payment_gw -- "HTTPS Webhook + Signature" --> backend_layer
    scheduler -- "HTTPS Internal Endpoint + Secret" --> backend_layer
```

## 3. Tanggung Jawab Tiap Container

| Container | Teknologi | Status | Peran Utama |
| --- | --- | --- | --- |
| **Web Frontend (RSC + Client UI)** | Next.js App Router + `shadcn/ui` + Tailwind CSS v4 + TanStack Query + React Hook Form | `Accepted` (`ADR-002`, `ADR-012`, `ADR-013`) | Rendering RSC untuk _initial load_, UI responsif _copy-and-own_, _client-side server state_ dinamis via TanStack Query; halaman publik bebas data per pengguna (`SR-054`, `SR-062`). |
| **Server Actions, Selective Route Handlers & Domain Services** | Next.js Server Actions + Route Handlers selektif + Prisma 7 + Better Auth | Next.js, Server Actions & Prisma 7 `Accepted` (`ADR-002`, `ADR-003`, `ADR-011`); Better Auth `Proposed` | Guard keamanan terpusat (Origin/CSRF, sesi DB, rate limit, Zod `strict()`), logika domain & state machine terpisah, transaksi stok atomik, webhook, cron, upload/stream file, dan endpoint `GET` selektif. |
| **Relational Database** | PostgreSQL (usulan Supabase / alt. Neon) | `Proposed` | Persistensi transaksional ACID, _partial unique index_, _row locking_, dan `rate_limit_buckets`. |
| **Object Storage** | Usulan Supabase Storage | `Proposed` | Bucket privat berkas verifikasi Pemasok & bucket publik foto barang. |
| **Scheduled Cron Trigger** | Usulan `pg_cron` / `cron-job.org` | `Proposed` | Memicu endpoint internal idempoten tiap 5 menit (melengkapi evaluasi _lazy_ runtime per `SR-053`). |
