import { describe, expect, it, vi } from "vitest";

import { DomainError } from "@/lib/errors";
import { SETTLEMENT_STALE_THRESHOLD_MS } from "@/modules/order/dispute-service";

import {
  buildSettlementsNeedingActionWhere,
  createAdminDashboardService,
} from "./admin-dashboard-service";
import type { AdminDashboardDependencies } from "./admin-dashboard-service";

const COUNTS = {
  pendingVerifications: 3,
  verifiedSuppliers: 12,
  openDisputes: 1,
  settlementsNeedingAction: 2,
};

const createStubDeps = (
  overrides: Partial<AdminDashboardDependencies> = {},
): AdminDashboardDependencies => ({
  loadCounts: vi.fn(async () => await Promise.resolve(COUNTS)),
  loadRecentSubmissions: vi.fn(async () => await Promise.resolve([])),
  loadRecentDisputes: vi.fn(async () => await Promise.resolve([])),
  logSecurityEvent: vi.fn(),
  ...overrides,
});

describe("adminDashboardService.getSummary", () => {
  it("returns database counts and recent submissions for an admin", async () => {
    const deps = createStubDeps();
    const service = createAdminDashboardService(deps);

    const summary = await service.getSummary({
      userId: "admin-1",
      role: "admin",
    });

    expect(summary.counts).toEqual(COUNTS);
    expect(summary.recentSubmissions).toEqual([]);
    expect(summary.recentDisputes).toEqual([]);
    expect(deps.loadRecentSubmissions).toHaveBeenCalledWith(5);
    expect(deps.loadRecentDisputes).toHaveBeenCalledWith(5);
  });

  it("rejects non-admin actors and logs the denial", async () => {
    const deps = createStubDeps();
    const service = createAdminDashboardService(deps);

    await expect(
      service.getSummary({ userId: "user-1", role: "pemasok" }, "req-1"),
    ).rejects.toBeInstanceOf(DomainError);

    expect(deps.loadCounts).not.toHaveBeenCalled();
    expect(deps.logSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: "user-1",
        event: "admin.dashboard.forbidden",
        outcome: "denied",
        requestId: "req-1",
      }),
    );
  });

  it("builds settlement needs-action filter covering failed and SLA-overdue pending/processing", () => {
    const now = new Date("2026-12-18T10:00:00.000Z");
    const where = buildSettlementsNeedingActionWhere(now);
    const expectedCutoff = new Date(
      now.getTime() - SETTLEMENT_STALE_THRESHOLD_MS,
    );

    expect(where).toEqual({
      OR: [
        { status: "failed" },
        {
          status: { in: ["pending", "processing"] },
          updatedAt: { lte: expectedCutoff },
        },
      ],
    });
  });
});
