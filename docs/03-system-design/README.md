# System Design Documentation — Swith

**Nama project:** Swith  
**Status:** Accepted  
**Dokumen hulu:**

- [001-project-vision.md](../01-initiation/001-project-vision.md)
- [002-problem-statement.md](../01-initiation/002-problem-statement.md)
- [003-project-scope.md](../01-initiation/003-project-scope.md)
- [001-product-backlog.md](../02-requirements/001-product-backlog.md)
- [002-user-story.md](../02-requirements/002-user-story.md)
- [003-acceptance-criteria.md](../02-requirements/003-acceptance-criteria.md)
- [004-security-requirements.md](../02-requirements/004-security-requirements.md)

---

## Struktur Dokumentasi

| Folder | Fokus | Dokumen |
| --- | --- | --- |
| `01-architecture/` | Konteks, container, komponen, aliran data, deployment | [001-system-context.md](./01-architecture/001-system-context.md), [002-container-architecture.md](./01-architecture/002-container-architecture.md), [003-component-architecture.md](./01-architecture/003-component-architecture.md), [004-data-flow.md](./01-architecture/004-data-flow.md), [005-deployment-architecture.md](./01-architecture/005-deployment-architecture.md) |
| `02-database/` | ERD, skema tabel, integritas, indexing, siklus hidup | [001-entity-relationship-diagram.md](./02-database/001-entity-relationship-diagram.md), [002-database-schema.md](./02-database/002-database-schema.md), [003-data-integrity-and-constraints.md](./02-database/003-data-integrity-and-constraints.md), [004-indexing-and-performance.md](./02-database/004-indexing-and-performance.md), [005-data-lifecycle.md](./02-database/005-data-lifecycle.md) |
| `03-api/` | Batas Server Actions vs Route Handlers, katalog operasi, kontrak, error, pagination | [001-api-overview.md](./03-api/001-api-overview.md), [002-api-endpoints.md](./03-api/002-api-endpoints.md), [003-request-response-contracts.md](./03-api/003-request-response-contracts.md), [004-error-handling.md](./03-api/004-error-handling.md), [005-pagination-filtering-sorting.md](./03-api/005-pagination-filtering-sorting.md) |
| `04-authentication-authorization/` | Autentikasi, RBAC/ownership, sesi, matriks akses | [001-authentication-flow.md](./04-authentication-authorization/001-authentication-flow.md), [002-authorization-and-rbac.md](./04-authentication-authorization/002-authorization-and-rbac.md), [003-session-management.md](./04-authentication-authorization/003-session-management.md), [004-access-control-matrix.md](./04-authentication-authorization/004-access-control-matrix.md) |
| `05-security/` | Threat model, arsitektur keamanan, kontrol aplikasi, proteksi data, audit | [001-threat-modeling.md](./05-security/001-threat-modeling.md), [002-security-architecture.md](./05-security/002-security-architecture.md), [003-application-security.md](./05-security/003-application-security.md), [004-data-protection.md](./05-security/004-data-protection.md), [005-security-monitoring-and-audit.md](./05-security/005-security-monitoring-and-audit.md) |
| `06-business-workflows/` | Alur end-to-end E1–E5, notifikasi, dan background jobs | [001-account-and-verification.md](./06-business-workflows/001-account-and-verification.md), [002-listing-management.md](./06-business-workflows/002-listing-management.md), [003-paid-order-and-escrow.md](./06-business-workflows/003-paid-order-and-escrow.md), [004-free-item-request.md](./06-business-workflows/004-free-item-request.md), [005-notification-workflow.md](./06-business-workflows/005-notification-workflow.md), [006-scheduler-and-background-jobs.md](./06-business-workflows/006-scheduler-and-background-jobs.md) |
| `07-infrastructure/` | Tech stack, env config, deployment/CI-CD, backup, observability | [001-technology-stack.md](./07-infrastructure/001-technology-stack.md), [002-environment-configuration.md](./07-infrastructure/002-environment-configuration.md), [003-deployment-and-ci-cd.md](./07-infrastructure/003-deployment-and-ci-cd.md), [004-backup-and-recovery.md](./07-infrastructure/004-backup-and-recovery.md), [005-observability.md](./07-infrastructure/005-observability.md) |
| `08-adr/` | Architecture Decision Records (ADR-001 s.d. ADR-017) | [ADR-001](./08-adr/ADR-001-architecture-style.md), [ADR-002](./08-adr/ADR-002-web-framework-and-hosting.md), [ADR-003](./08-adr/ADR-003-orm-and-database-selection.md), [ADR-004](./08-adr/ADR-004-payment-gateway-and-escrow.md), [ADR-005](./08-adr/ADR-005-file-storage-and-upload-limits.md), [ADR-006](./08-adr/ADR-006-business-limits-and-listing-locks.md), [ADR-007](./08-adr/ADR-007-auth-admin-provisioning-and-logging.md), [ADR-008](./08-adr/ADR-008-rate-limiting-strategy.md), [ADR-009](./08-adr/ADR-009-scheduler-and-idempotent-retry.md), [ADR-010](./08-adr/ADR-010-region-master-data.md), [ADR-011](./08-adr/ADR-011-backend-server-actions-and-api-boundaries.md), [ADR-012](./08-adr/ADR-012-data-fetching-tanstack-query.md), [ADR-013](./08-adr/ADR-013-ui-components-shadcn-ui.md), [ADR-014](./08-adr/ADR-014-unit-testing-vitest.md), [ADR-015](./08-adr/ADR-015-e2e-testing-playwright.md), [ADR-016](./08-adr/ADR-016-linter-ultracite-oxlint.md), [ADR-017](./08-adr/ADR-017-schema-validation-zod.md) |
| `09-frontend/` | Arsitektur UI (`shadcn/ui`, Tailwind CSS v4) & Data Fetching (RSC, Server Actions, TanStack Query) | [001-ui-component-architecture.md](./09-frontend/001-ui-component-architecture.md), [002-data-fetching-and-state-management.md](./09-frontend/002-data-fetching-and-state-management.md) |
| `10-testing/` | Strategi pengujian, Unit & Integration (Vitest), E2E (Playwright) | [001-testing-strategy.md](./10-testing/001-testing-strategy.md), [002-unit-and-integration-testing-vitest.md](./10-testing/002-unit-and-integration-testing-vitest.md), [003-e2e-testing-playwright.md](./10-testing/003-e2e-testing-playwright.md) |
