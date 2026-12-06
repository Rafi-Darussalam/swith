# Technology Stack

**Nama project:** Swith  
**Status:** Draft (Belum Disetujui Tim — keputusan yang sudah pasti baru **Next.js App Router** & **Prisma 7 ORM**)  
**Dokumen terkait:** [08-adr/ADR-002-web-framework-and-hosting.md](../08-adr/ADR-002-web-framework-and-hosting.md), [08-adr/ADR-003-orm-and-database-selection.md](../08-adr/ADR-003-orm-and-database-selection.md)

---

## Ringkasan Stack Teknologi

| Lapisan | Teknologi | Status | Referensi ADR |
|---|---|---|---|
| **Web Framework & Runtime** | **Next.js (App Router)** / TypeScript (Node.js) | **`Accepted` (Sudah Pasti)** | [ADR-002](../08-adr/ADR-002-web-framework-and-hosting.md) |
| **ORM & Migrations** | **Prisma 7 ORM** | **`Accepted` (Sudah Pasti)** | [ADR-003](../08-adr/ADR-003-orm-and-database-selection.md) |
| **Database Engine & Provider** | PostgreSQL — usulan **Supabase PostgreSQL** (alt. **Neon**) | `Proposed` | [ADR-003](../08-adr/ADR-003-orm-and-database-selection.md) |
| **Authentication Library** | **Better Auth** (mengacu `004-security-requirements.md`) | `Proposed` | [ADR-007](../08-adr/ADR-007-auth-admin-provisioning-and-logging.md) |
| **Hosting Platform** | **Vercel** (alt. Railway / Render / VPS) | `Proposed` | [ADR-002](../08-adr/ADR-002-web-framework-and-hosting.md) |
| **Object Storage** | **Supabase Storage** (Private & Public Buckets; alt. Cloudflare R2) | `Proposed` | [ADR-005](../08-adr/ADR-005-file-storage-and-upload-limits.md) |
| **Payment Gateway (Sandbox)** | **iPaymu Sandbox** via `PaymentGatewayAdapter` (alt. Xendit/Midtrans) | `Proposed` | [ADR-004](../08-adr/ADR-004-payment-gateway-and-escrow.md) |
| **Rate Limit Store** | Tabel PostgreSQL `rate_limit_buckets` (alt. Upstash Redis) | `Proposed` | [ADR-008](../08-adr/ADR-008-rate-limiting-strategy.md) |
| **Scheduler / Cron** | **Supabase `pg_cron`** / **`cron-job.org`** tiap 5 menit | `Proposed` | [ADR-009](../08-adr/ADR-009-scheduler-and-idempotent-retry.md) |
| **Input Validation & Logging** | Zod (`strict()`) & `pino` (JSON structured logger) | `Proposed` | [ADR-007](../08-adr/ADR-007-auth-admin-provisioning-and-logging.md) |
