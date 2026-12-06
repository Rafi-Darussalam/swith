# Container Architecture (C4 Level 2)

**Nama project:** Swith  
**Status:** Draft (Belum Disetujui Tim — keputusan pasti baru Next.js App Router & Prisma 7 ORM)  
**Dokumen terkait:** [001-system-context.md](./001-system-context.md), [003-component-architecture.md](./003-component-architecture.md), [ADR-001](../08-adr/ADR-001-architecture-style.md), [ADR-002](../08-adr/ADR-002-web-framework-and-hosting.md)

---

## 1. Gaya Arsitektur (Usulan: ADR-001)

Swith diusulkan menggunakan **Modular Monolith** dalam satu repositori **Next.js (App Router)**. Justifikasi:
- **Transaksi ACID lintas domain:** Pembuatan pesanan (`US-401`), persetujuan permintaan gratis (`US-502`), dan penutupan postingan (`US-204`) membutuhkan transaksi atomik antara `listings`, `orders`/`free_requests`, dan `notifications` (`SR-046`, `SR-047`, `SR-061`, `SR-401-04`).
- **Batas waktu MVP 14 hari:** Menghindari overhead *distributed transaction*, orkestrasi microservices, dan deployment terpisah.
- **Batas modul tegas:** Memudahkan kerja paralel dan ekstraksi layanan di masa depan jika skala nasional terwujud.

## 2. Diagram Container

```mermaid
flowchart TB
    users["Pengunjung, Pemasok, Peminta, Admin<br/>(Browser Desktop / Mobile)"]

    subgraph SwithBoundary["Swith Platform (Next.js App Router — Modular Monolith)"]
        web_app["Web Frontend & SSR/RSC Shell<br/>Next.js App Router (Accepted: ADR-002)<br/>Halaman publik bebas data per pengguna (SR-054)"]
        api_server["Route Handlers & Domain Services<br/>Node.js / TypeScript + Prisma 7 (Accepted: ADR-003)<br/>+ Better Auth (Proposed: ADR-007)"]
        scheduler["Scheduled Cron Trigger<br/>(Proposed: pg_cron / cron-job.org tiap 5m — ADR-009)<br/>Expiry 60m, Auto-confirm 7d, Retry, Cleanup 14d"]
        db[("Relational Database<br/>(Proposed: Supabase PostgreSQL / alt. Neon — ADR-003)")]
        obj_storage[("Object Storage<br/>(Proposed: Supabase Storage Private & Public — ADR-005)")]
    end

    payment_gw["Payment Provider Sandbox<br/>(Proposed: iPaymu — ADR-004)"]

    users -- "HTTPS" --> web_app
    web_app -- "HTTPS JSON & Session Cookie (Same-Origin)" --> api_server
    api_server -- "TLS / Parameterized SQL (Prisma 7)" --> db
    api_server -- "HTTPS: Upload & Authorized Stream" --> obj_storage
    api_server -- "HTTPS API: Checkout, Payout, Refund" --> payment_gw
    payment_gw -- "HTTPS Webhook + Signature" --> api_server
    scheduler -- "HTTPS Internal Endpoint + Secret" --> api_server
```

## 3. Tanggung Jawab Tiap Container

| Container | Teknologi | Status | Peran Utama |
|---|---|---|---|
| **Web Frontend & SSR/RSC** | Next.js (App Router) | `Accepted` | UI responsif publik & terautentikasi; halaman publik tidak memuat data per pengguna (`SR-054`, `SR-062`). |
| **Route Handlers & Domain Services** | Next.js Route Handlers + Prisma 7 + Better Auth | Next.js & Prisma 7 `Accepted`; Better Auth `Proposed` | Validasi input, autentikasi/otorisasi, state machine, transaksi stok atomik, webhook handler, proxy file privat. |
| **Relational Database** | PostgreSQL (usulan Supabase / alt. Neon) | `Proposed` | Persistensi transaksional ACID, *partial unique index*, *row locking*, dan `rate_limit_buckets`. |
| **Object Storage** | Usulan Supabase Storage | `Proposed` | Bucket privat berkas verifikasi Pemasok & bucket publik foto barang. |
| **Scheduled Cron Trigger** | Usulan `pg_cron` / `cron-job.org` | `Proposed` | Memicu endpoint internal idempoten tiap 5 menit (melengkapi evaluasi *lazy* runtime per `SR-053`). |
