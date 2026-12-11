# Technology Stack

**Nama project:** Swith  
**Status:** Draft Terkonsolidasi (Keputusan `Accepted`: **Next.js App Router**, **Prisma 7 ORM**, **Server Actions + Selective Route Handlers**, **TanStack Query**, **shadcn/ui + Tailwind CSS v4**, **Vitest**, **Playwright**)  
**Dokumen terkait:** [08-adr/ADR-002-web-framework-and-hosting.md](../08-adr/ADR-002-web-framework-and-hosting.md), [08-adr/ADR-003-orm-and-database-selection.md](../08-adr/ADR-003-orm-and-database-selection.md), [08-adr/ADR-011-backend-server-actions-and-api-boundaries.md](../08-adr/ADR-011-backend-server-actions-and-api-boundaries.md), [08-adr/ADR-012-data-fetching-tanstack-query.md](../08-adr/ADR-012-data-fetching-tanstack-query.md), [08-adr/ADR-013-ui-components-shadcn-ui.md](../08-adr/ADR-013-ui-components-shadcn-ui.md), [08-adr/ADR-014-unit-testing-vitest.md](../08-adr/ADR-014-unit-testing-vitest.md), [08-adr/ADR-015-e2e-testing-playwright.md](../08-adr/ADR-015-e2e-testing-playwright.md)

---

## Ringkasan Stack Teknologi

| Lapisan | Teknologi | Status | Referensi ADR |
| --- | --- | --- | --- |
| **Web Framework & Runtime** | **Next.js (App Router)** / TypeScript (Node.js) | **`Accepted`** | [ADR-002](../08-adr/ADR-002-web-framework-and-hosting.md) |
| **Backend Mutation & API Pattern** | **Next.js Server Actions** (mutasi internal) + **Selective Route Handlers** (auth, file, webhook, cron, dynamic `GET`) | **`Accepted`** | [ADR-011](../08-adr/ADR-011-backend-server-actions-and-api-boundaries.md) |
| **Client Server-State & Data Fetching** | **TanStack Query v5** (`@tanstack/react-query`) | **`Accepted`** | [ADR-012](../08-adr/ADR-012-data-fetching-tanstack-query.md) |
| **UI Foundation, Styling, & Forms** | **shadcn/ui** (Base UI _copy-and-own_ via `@base-ui/react`) + **Tailwind CSS v4** (light-mode MVP) + **React Hook Form** (`@hookform/resolvers/zod`) | **`Accepted`** | [ADR-013](../08-adr/ADR-013-ui-components-shadcn-ui.md) |
| **ORM & Migrations** | **Prisma 7 ORM** | **`Accepted`** | [ADR-003](../08-adr/ADR-003-orm-and-database-selection.md) |
| **Unit & Integration Testing** | **Vitest** (`@vitest/coverage-v8`) | **`Accepted`** | [ADR-014](../08-adr/ADR-014-unit-testing-vitest.md) |
| **End-to-End Testing** | **Playwright** (Chromium Desktop + Mobile) | **`Accepted`** | [ADR-015](../08-adr/ADR-015-e2e-testing-playwright.md) |
| **Database Engine & Provider** | PostgreSQL — usulan **Supabase PostgreSQL** (alt. **Neon**) | `Proposed` | [ADR-003](../08-adr/ADR-003-orm-and-database-selection.md) |
| **Authentication Library** | **Better Auth** (mengacu `004-security-requirements.md`) | `Proposed` | [ADR-007](../08-adr/ADR-007-auth-admin-provisioning-and-logging.md) |
| **Hosting Platform** | **Vercel** (alt. Railway / Render / VPS) | `Proposed` | [ADR-002](../08-adr/ADR-002-web-framework-and-hosting.md) |
| **Object Storage** | **Supabase Storage** (Private & Public Buckets; alt. Cloudflare R2) | `Proposed` | [ADR-005](../08-adr/ADR-005-file-storage-and-upload-limits.md) |
| **Payment Gateway (Sandbox)** | **iPaymu Sandbox** via `PaymentGatewayAdapter` (alt. Xendit/Midtrans; `mock` di test) | `Proposed` | [ADR-004](../08-adr/ADR-004-payment-gateway-and-escrow.md) |
| **Rate Limit Store** | Tabel PostgreSQL `rate_limit_buckets` (alt. Upstash Redis) | `Proposed` | [ADR-008](../08-adr/ADR-008-rate-limiting-strategy.md) |
| **Scheduler / Cron** | **Supabase `pg_cron`** / **`cron-job.org`** tiap 5 menit | **`Accepted`** | [ADR-009](../08-adr/ADR-009-scheduler-and-idempotent-retry.md) |
| **Input Validation & Logging** | Zod (`strict()`) & `pino` (JSON structured logger) | `Proposed` | [ADR-007](../08-adr/ADR-007-auth-admin-provisioning-and-logging.md) |
| **Linter & Formatter** | **Ultracite** + **Oxlint** / **Oxfmt** (`next`, `react`) | **`Accepted`** | [ADR-016](../08-adr/ADR-016-linter-ultracite-oxlint.md) |
