import { afterEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.DATABASE_URL ??= "postgresql://dummy:dummy@localhost:5432/dummy";
});

import { OrderStatus, SettlementStatus } from "@/generated/prisma/enums";
import {
  isOrderEligibleForAutoConfirm,
  verifyCronSecret,
} from "./auto-confirm-orders";

describe("isOrderEligibleForAutoConfirm", () => {
  const now = new Date("2026-12-16T10:00:00.000Z");
  const eightDaysAgo = new Date("2026-12-08T10:00:00.000Z");
  const sixDaysAgo = new Date("2026-12-10T10:00:00.000Z");

  it("returns false when order has not passed 7 days since paidAt", () => {
    expect(
      isOrderEligibleForAutoConfirm({
        status: OrderStatus.paid,
        paidAt: sixDaysAgo,
        hasDispute: false,
        settlementStatus: null,
        now,
      }),
    ).toBe(false);
  });

  it("returns true when order has passed 7 days since paidAt", () => {
    expect(
      isOrderEligibleForAutoConfirm({
        status: OrderStatus.paid,
        paidAt: eightDaysAgo,
        hasDispute: false,
        settlementStatus: null,
        now,
      }),
    ).toBe(true);
  });

  it("returns false when order is disputed", () => {
    expect(
      isOrderEligibleForAutoConfirm({
        status: OrderStatus.paid,
        paidAt: eightDaysAgo,
        hasDispute: true,
        settlementStatus: null,
        now,
      }),
    ).toBe(false);
  });

  it("returns false when order is already completed", () => {
    expect(
      isOrderEligibleForAutoConfirm({
        status: OrderStatus.completed,
        paidAt: eightDaysAgo,
        hasDispute: false,
        settlementStatus: null,
        now,
      }),
    ).toBe(false);
  });

  it("returns false when order already has succeeded or processing payout", () => {
    expect(
      isOrderEligibleForAutoConfirm({
        status: OrderStatus.paid,
        paidAt: eightDaysAgo,
        hasDispute: false,
        settlementStatus: SettlementStatus.succeeded,
        now,
      }),
    ).toBe(false);

    expect(
      isOrderEligibleForAutoConfirm({
        status: OrderStatus.paid,
        paidAt: eightDaysAgo,
        hasDispute: false,
        settlementStatus: SettlementStatus.processing,
        now,
      }),
    ).toBe(false);
  });

  it("returns true for safe retry when previous payout failed", () => {
    expect(
      isOrderEligibleForAutoConfirm({
        status: OrderStatus.paid,
        paidAt: eightDaysAgo,
        hasDispute: false,
        settlementStatus: SettlementStatus.failed,
        now,
      }),
    ).toBe(true);
  });
});

describe("verifyCronSecret", () => {
  const originalSecret = process.env.CRON_SECRET;

  afterEach(() => {
    process.env.CRON_SECRET = originalSecret;
  });

  it("fails closed when CRON_SECRET is not set", () => {
    delete process.env.CRON_SECRET;

    expect(verifyCronSecret("Bearer any-token")).toBe(false);
  });

  it("returns true for matching Bearer token and false otherwise", () => {
    process.env.CRON_SECRET = "super-secret-cron";

    expect(verifyCronSecret("Bearer super-secret-cron")).toBe(true);
    expect(verifyCronSecret("Bearer wrong-token")).toBe(false);
    expect(verifyCronSecret("super-secret-cron")).toBe(false);
    expect(verifyCronSecret(null)).toBe(false);
  });
});
