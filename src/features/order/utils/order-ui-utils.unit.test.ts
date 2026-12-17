import { describe, expect, it } from "vitest";

import {
  formatSupplierLocation,
  getOrderStatusSummaryText,
  getSettlementStatusSummaryText,
  shouldPollOrderDetail,
  toOrderCardItem,
  validateOrderQuantityInput,
} from "@/features/order/utils/order-ui-utils";
import type { RequesterOrderListItem } from "@/modules/order/order-schema";

const baseRequesterOrder = (): RequesterOrderListItem => ({
  id: "550e8400-e29b-41d4-a716-446655440000",
  orderCode: "SW-20261217-ABCD",
  listingId: "660e8400-e29b-41d4-a716-446655440000",
  status: "paid",
  quantity: 10,
  unitPriceSnapshot: 15000,
  totalAmount: 150000,
  listingTitleSnapshot: "Kain Katun Surplus",
  listingUnitSnapshot: "meter",
  supplierBusinessName: "CV Tekstil Harapan",
  supplierRegencyName: "Kota Bandung",
  supplierDistrictName: "Coblong",
  supplierVerified: false,
  paymentExpiresAt: "2026-12-17T11:00:00.000Z",
  paidAt: "2026-12-17T10:15:00.000Z",
  autoConfirmAt: "2026-12-24T10:15:00.000Z",
  completedAt: null,
  cancelledAt: null,
  createdAt: "2026-12-17T10:00:00.000Z",
  counterpartyWhatsappUrl: "https://wa.me/6281234567890?text=Halo",
  settlementStatus: null,
  settlement: null,
  disputeDecision: null,
});

describe("order-ui-utils", () => {
  it("maps RequesterOrderListItem using real backend supplier fields without static fallbacks", () => {
    const mapped = toOrderCardItem(baseRequesterOrder());

    expect(mapped.supplierName).toBe("CV Tekstil Harapan");
    expect(mapped.supplierLocation).toBe("Coblong, Kota Bandung");
    expect(mapped.supplierVerified).toBe(false);
    expect(mapped.counterpartyWhatsappUrl).toBe(
      "https://wa.me/6281234567890?text=Halo",
    );
  });

  it("handles null supplier metadata gracefully", () => {
    const mapped = toOrderCardItem({
      ...baseRequesterOrder(),
      supplierBusinessName: null,
      supplierRegencyName: null,
      supplierDistrictName: null,
      counterpartyWhatsappUrl: null,
      status: "pending_payment",
    });

    expect(mapped.supplierName).toBe("Pemasok terdaftar");
    expect(mapped.supplierLocation).toBe("Lokasi tidak dicantumkan");
    expect(mapped.counterpartyWhatsappUrl).toBeNull();
  });

  it("formats supplier location for partial region values", () => {
    expect(formatSupplierLocation("Coblong", "Kota Bandung")).toBe(
      "Coblong, Kota Bandung",
    );
    expect(formatSupplierLocation(null, "Kota Cimahi")).toBe("Kota Cimahi");
    expect(formatSupplierLocation("Dayeuhkolot", null)).toBe("Dayeuhkolot");
  });

  it("determines polling eligibility based on order and settlement status", () => {
    expect(
      shouldPollOrderDetail({
        status: "pending_payment",
        settlementStatus: null,
      }),
    ).toBe(true);
    expect(
      shouldPollOrderDetail({
        status: "paid",
        settlementStatus: "pending",
      }),
    ).toBe(true);
    expect(
      shouldPollOrderDetail({
        status: "paid",
        settlementStatus: "processing",
      }),
    ).toBe(true);
    expect(
      shouldPollOrderDetail({
        status: "paid",
        settlementStatus: "pending_compliance",
      }),
    ).toBe(true);
    expect(
      shouldPollOrderDetail({
        status: "paid",
        settlementStatus: null,
      }),
    ).toBe(false);
    expect(
      shouldPollOrderDetail({
        status: "paid",
        settlementStatus: "failed",
      }),
    ).toBe(false);
    expect(
      shouldPollOrderDetail({
        status: "completed",
        settlementStatus: "succeeded",
      }),
    ).toBe(false);
    expect(
      shouldPollOrderDetail({
        status: "cancelled",
        settlementStatus: null,
      }),
    ).toBe(false);
  });

  it("validates order quantity boundaries cleanly", () => {
    expect(validateOrderQuantityInput(1, 5)).toBeNull();
    expect(validateOrderQuantityInput(5, 5)).toBeNull();
    expect(validateOrderQuantityInput(0, 5)).not.toBeNull();
    expect(validateOrderQuantityInput(-2, 5)).not.toBeNull();
    expect(validateOrderQuantityInput(1.5, 5)).not.toBeNull();
    expect(validateOrderQuantityInput(Number.NaN, 5)).not.toBeNull();
    expect(validateOrderQuantityInput(6, 5)).not.toBeNull();
    expect(validateOrderQuantityInput(1, 0)).not.toBeNull();
  });

  it("provides distinct order and settlement status summaries", () => {
    expect(getOrderStatusSummaryText("paid")).toContain("Pembayaran berhasil");
    expect(
      getSettlementStatusSummaryText("processing", "payout").title,
    ).toContain("sedang diproses");
    expect(
      getSettlementStatusSummaryText("pending_compliance", "payout").title,
    ).toContain("pemeriksaan");
    expect(getSettlementStatusSummaryText("manual_review", "payout").tone).toBe(
      "warning",
    );
    expect(getSettlementStatusSummaryText("failed", "payout").tone).toBe(
      "warning",
    );
  });
});
