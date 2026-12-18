# Etalase UI + E4 Paid Order Integration

> **Status: Planning only.** This document records the intended integration contract. It does not claim that the source branches have been merged, that the application is buildable, or that any validation has passed.

## Branches and safety

- Target/base: `feat/e4-paid-order-us401-406`
- UI/domain source: `feat/listings-ui-etalase`
- Integration workspace: `merge/etalase-ui-e4-paid-order`
- E4 base commit at branch creation: `70f33f30bed07377e28969a80ac03f1fd027c138`
- Etalase source head inspected: `05052c06ab7febeb28c87058f2de64922f40d9ae`

All implementation changes must remain on the integration branch. Do not rewrite, delete, force-push, or commit to either source branch. Do not merge this branch back to E4 automatically.

## Ownership

| Area | Source of truth |
|---|---|
| Public listings, search, filters, cursor pagination, listing cards and skeletons | Etalase |
| Public listing detail experience and reusable detail components | Etalase |
| Free-request lifecycle, contact authorization, history, expiry and status notifications | Etalase |
| Requester free-request page | E4 UI where retained, backed by Etalase lifecycle |
| Paid order creation, order lifecycle, checkout, payment, Xendit, webhooks, escrow, settlement, refunds and disputes | E4 |
| Order pages, supplier order pages and admin disputes | E4 |
| Shared authentication/profile and infrastructure | Preserve the working shared implementation |
| Prisma schema and migrations | Reconcile both deliberately; never discard applied history |

The main layout must use Etalase's header/mobile dock and must not render a footer. The root page redirects to `/listings`; the old Explore landing experience is not part of the integrated product.

## Paid-order handoff

The public listing detail component remains Etalase's `PublicListingDetailClient`. Its paid-order mutation must call E4's `createOrderAction` from `@/modules/order/actions`, supplying the listing ID, validated quantity, and currently displayed expected unit price.

E4 remains authoritative for requester/profile eligibility, listing type and status, price snapshot, available stock, pending-order quota, and transactional stock reservation. On `PRICE_CHANGED`, show the returned current price and require the requester to explicitly review and retry; never resubmit automatically.

After successful creation, navigate using E4's returned `id` to `/orders/{orderId}`. Payment initiation remains on the E4 order detail page through `initiateOrderPaymentAction`; the listing detail page must not create a checkout session or manage payment state.

The E4 `CreateOrderOutput` does not expose Etalase's `remainingStock`. Consumers must use the returned order `id`, and listing query invalidation must use Etalase's `listingKeys`, not the removed Explore query keys.

## Free-request and listing consistency

Retain Etalase's lifecycle services, transition helpers, read/contact services, Prisma adapter, actions, security logging and tests. Keep E4's requester page only where its query/UI behavior is useful; expiry reconciliation must be owned by Etalase's `reconcileRequesterFreeRequestExpiry`.

Listing management must retain Etalase's verified-supplier authorization, optimistic version checks, active order/free-request checks, atomic closure transitions, request history and free-request notifications. Integrate E4's `listing-stock.ts` helpers for paid-order row locking, reservation and restoration. Review every transaction's lock order with listings acquired before related free-request/order rows to avoid deadlocks.

## Notifications

Use E4's notification persistence, order/payment event builders, role-aware routing and security logging. Add Etalase's free-request incoming aggregation and status event builders/writers without removing E4's order/payment events.

The final list item contract must carry both `aggregatedCount` and role-aware `targetPath`. Preserve duplicate-query-parameter rejection and security logging in the notifications API handler.

Expected routes:
- Incoming free request → `/supplier/listings`
- Free-request status → `/free-requests`
- Requester order notifications → `/orders`
- Supplier order notifications → `/supplier/orders`
- Admin dispute decisions → `/admin/disputes`

## Database and migration safeguards

Use E4's order schema and E4's order/payment migration history. Start the free-request/notification schema from Etalase's engagement schema while preserving the requester-created index and all required Order/FreeRequest relations on Listing.

The two branches contain different versions of the US501 migration and E4 adds a second stock check constraint in the order migration. Do not overwrite or delete historical migration files until the target database's `_prisma_migrations` state is known. If a migration may have been applied, preserve it and add a forward-only reconciliation migration. Do not use `prisma db push` as a substitute.

Before deployment, verify whether both stock constraints can coexist, reconcile index/constraint naming, inspect pre-existing negative stock and duplicate unread incoming notifications, validate foreign keys and uniqueness, then validate against a clean database and a representative existing database.

## Documentation

Keep cursor pagination as ADR-019. Rename E4's Xendit ADR to ADR-020 and update all cross-references and indexes. Preserve ADR-004 as the superseded historical decision and keep its relationship to the accepted Xendit decision clear.

Merge API contracts, scheduler/background jobs, system/container/component/deployment architecture, database documentation, security architecture, environment configuration and CI/CD manually. Do not copy whole documentation directories blindly.

## Validation checklist

- [ ] Confirm working tree is clean before local checkout operations.
- [ ] Fetch both source refs and confirm their heads.
- [ ] Merge implementation only on this integration branch.
- [ ] Validate Prisma schema and migration ordering/compatibility.
- [ ] Generate Prisma Client.
- [ ] Run TypeScript typecheck and ESLint.
- [ ] Run formatting checks without rewriting unrelated files.
- [ ] Run unit tests from both feature sets.
- [ ] Run integration tests against an isolated PostgreSQL test database.
- [ ] Run paid-order and listing/free-request Playwright E2E scenarios.
- [ ] Run production build.
- [ ] Verify CI workflow configuration and results.

No check is considered passed until its exact command has been executed and the result recorded.

## Current PR state

This PR is opened as a draft to reserve the integration review thread and document the intended ownership and transaction boundaries. At creation it contains planning documentation only. The Etalase and E4 application changes have not yet been integrated, no migration has been applied, and no automated test or build result is claimed.
