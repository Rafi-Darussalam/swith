import { describe, expect, it } from "vitest";

import {
  cancelOrderInputSchema,
  createOrderDisputeInputSchema,
  createOrderInputSchema,
  decideOrderDisputeInputSchema,
  listOrdersQuerySchema,
} from "./order-schema";

const VALID_UUID = "550e8400-e29b-41d4-a716-446655440000";

describe("order-schema", () => {
  it("validates createOrderInputSchema strictly", () => {
    expect(
      createOrderInputSchema.safeParse({
        listingId: VALID_UUID,
        quantity: 2,
        expectedUnitPrice: 15000,
      }).success,
    ).toBe(true);

    expect(
      createOrderInputSchema.safeParse({
        listingId: VALID_UUID,
        quantity: 0,
        expectedUnitPrice: 15000,
      }).success,
    ).toBe(false);

    expect(
      createOrderInputSchema.safeParse({
        listingId: VALID_UUID,
        quantity: 1.5,
        expectedUnitPrice: 15000,
      }).success,
    ).toBe(false);

    expect(
      createOrderInputSchema.safeParse({
        listingId: VALID_UUID,
        quantity: 1,
        expectedUnitPrice: 0,
      }).success,
    ).toBe(false);
  });

  it("enforces dispute reason 10..500 chars and rejects whitespace-only (SR-405-01)", () => {
    expect(
      createOrderDisputeInputSchema.safeParse({
        orderId: VALID_UUID,
        reason: "          ",
      }).success,
    ).toBe(false);

    expect(
      createOrderDisputeInputSchema.safeParse({
        orderId: VALID_UUID,
        reason: "terlalu",
      }).success,
    ).toBe(false);

    expect(
      createOrderDisputeInputSchema.safeParse({
        orderId: VALID_UUID,
        reason: "Barang diterima rusak dan tidak sesuai deskripsi.",
      }).success,
    ).toBe(true);

    expect(
      createOrderDisputeInputSchema.safeParse({
        orderId: VALID_UUID,
        reason: "a".repeat(501),
      }).success,
    ).toBe(false);
  });

  it("validates admin dispute decision and optional note", () => {
    expect(
      decideOrderDisputeInputSchema.safeParse({
        orderId: VALID_UUID,
        decision: "release_to_supplier",
        decisionNote: "Barang sudah sesuai dengan deskripsi.",
      }).success,
    ).toBe(true);

    expect(
      decideOrderDisputeInputSchema.safeParse({
        orderId: VALID_UUID,
        decision: "invalid_decision",
      }).success,
    ).toBe(false);
  });

  it("enforces pagination limit <= 30 (SR-407-01)", () => {
    expect(
      listOrdersQuerySchema.safeParse({ page: 1, limit: 30 }).success,
    ).toBe(true);
    expect(
      listOrdersQuerySchema.safeParse({ page: 1, limit: 31 }).success,
    ).toBe(false);
    expect(
      listOrdersQuerySchema.safeParse({ page: 0, limit: 10 }).success,
    ).toBe(false);
  });

  it("validates cancelOrderInputSchema strictly", () => {
    expect(
      cancelOrderInputSchema.safeParse({
        orderId: VALID_UUID,
        reason: "Salah pilih barang",
      }).success,
    ).toBe(true);

    expect(
      cancelOrderInputSchema.safeParse({
        orderId: VALID_UUID,
        unexpected: true,
      }).success,
    ).toBe(false);
  });
});
