import { describe, expect, it } from "vitest";

import {
  calculateAutoConfirmDeadline,
  isOrderEligibleForAutoConfirm,
  verifyInternalCronSecret,
} from "./cron-service";
import { buildCounterpartyWhatsappUrl } from "./order-lifecycle-service";
import { MAX_SETTLEMENT_RETRIES } from "./order-schema";
import {
  computeSettlementBackoffMs,
  isSettlementEligibleForRetry,
} from "./settlement-service";

describe("settlement-service and cron-service helpers", () => {
  describe("verifyInternalCronSecret", () => {
    it("validates cron secret in constant time and fails closed", () => {
      expect(verifyInternalCronSecret("secret-123", "secret-123")).toBe(true);
      expect(verifyInternalCronSecret("wrong", "secret-123")).toBe(false);
      expect(verifyInternalCronSecret(null, "secret-123")).toBe(false);
      expect(verifyInternalCronSecret("", "secret-123")).toBe(false);
      expect(verifyInternalCronSecret("secret-123", "")).toBe(false);
    });
  });

  describe("isOrderEligibleForAutoConfirm (US-406)", () => {
    const paidAt = new Date("2026-12-01T00:00:00.000Z");

    it("returns true once 7 days have elapsed with no dispute and no settlement", () => {
      const deadline = calculateAutoConfirmDeadline(paidAt);

      expect(deadline.toISOString()).toBe("2026-12-08T00:00:00.000Z");

      expect(
        isOrderEligibleForAutoConfirm({
          status: "paid",
          paidAt,
          autoConfirmAt: deadline,
          hasDispute: false,
          settlementStatus: null,
          now: new Date("2026-12-08T00:00:00.000Z"),
        }),
      ).toBe(true);
    });

    it("returns false before 7 days, when disputed, or when any settlement already exists", () => {
      const after7Days = new Date("2026-12-09T00:00:00.000Z");

      expect(
        isOrderEligibleForAutoConfirm({
          status: "paid",
          paidAt,
          hasDispute: false,
          settlementStatus: null,
          now: new Date("2026-12-07T23:59:59.000Z"),
        }),
      ).toBe(false);

      expect(
        isOrderEligibleForAutoConfirm({
          status: "paid",
          paidAt,
          hasDispute: true,
          settlementStatus: null,
          now: after7Days,
        }),
      ).toBe(false);

      for (const existingStatus of [
        "pending",
        "processing",
        "failed",
        "succeeded",
      ] as const) {
        expect(
          isOrderEligibleForAutoConfirm({
            status: "paid",
            paidAt,
            hasDispute: false,
            settlementStatus: existingStatus,
            now: after7Days,
          }),
        ).toBe(false);
      }
    });
  });

  describe("isSettlementEligibleForRetry (ADR-009)", () => {
    const baseTime = new Date("2026-12-16T10:00:00.000Z");

    it("picks up pending immediately, processing after stale lease, and failed after exponential backoff", () => {
      expect(computeSettlementBackoffMs(0)).toBe(0);
      expect(computeSettlementBackoffMs(1)).toBe(5 * 60 * 1000);
      expect(computeSettlementBackoffMs(2)).toBe(10 * 60 * 1000);
      expect(computeSettlementBackoffMs(3)).toBe(20 * 60 * 1000);

      expect(
        isSettlementEligibleForRetry({
          status: "pending",
          retryCount: 0,
          updatedAt: baseTime,
          now: baseTime,
        }),
      ).toBe(true);

      expect(
        isSettlementEligibleForRetry({
          status: "processing",
          retryCount: 0,
          updatedAt: new Date(baseTime.getTime() - 2 * 60 * 1000),
          now: baseTime,
        }),
      ).toBe(false);

      expect(
        isSettlementEligibleForRetry({
          status: "processing",
          retryCount: 0,
          updatedAt: new Date(baseTime.getTime() - 6 * 60 * 1000),
          now: baseTime,
        }),
      ).toBe(true);

      expect(
        isSettlementEligibleForRetry({
          status: "failed",
          retryCount: 1,
          updatedAt: new Date(baseTime.getTime() - 4 * 60 * 1000),
          now: baseTime,
        }),
      ).toBe(false);

      expect(
        isSettlementEligibleForRetry({
          status: "failed",
          retryCount: 1,
          updatedAt: new Date(baseTime.getTime() - 6 * 60 * 1000),
          now: baseTime,
        }),
      ).toBe(true);

      expect(
        isSettlementEligibleForRetry({
          status: "failed",
          retryCount: MAX_SETTLEMENT_RETRIES,
          updatedAt: new Date(baseTime.getTime() - 24 * 60 * 60 * 1000),
          now: baseTime,
        }),
      ).toBe(false);
    });
  });

  describe("buildCounterpartyWhatsappUrl (US-404 / SR-404-02)", () => {
    it("returns null for pending_payment and cancelled orders", () => {
      expect(
        buildCounterpartyWhatsappUrl({
          orderStatus: "pending_payment",
          phoneNumber: "6281234567890",
          orderCode: "SW-20261216-AAAA",
          listingTitle: "Kardus",
        }),
      ).toBeNull();

      expect(
        buildCounterpartyWhatsappUrl({
          orderStatus: "cancelled",
          phoneNumber: "6281234567890",
          orderCode: "SW-20261216-AAAA",
          listingTitle: "Kardus",
        }),
      ).toBeNull();
    });

    it("returns wa.me URL for paid, completed, disputed, and refunded orders", () => {
      for (const status of [
        "paid",
        "completed",
        "disputed",
        "refunded",
      ] as const) {
        const url = buildCounterpartyWhatsappUrl({
          orderStatus: status,
          phoneNumber: "+62 812-3456-7890",
          orderCode: "SW-20261216-AAAA",
          listingTitle: "Kardus Bekas",
        });

        expect(url).toMatch(/^https:\/\/wa\.me\/6281234567890\?text=/u);
      }
    });
  });
});
