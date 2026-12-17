import { describe, expect, it } from "vitest";

import {
  createFreeRequestSchema,
  createOrderSchema,
} from "./listing-transactions";

const listingId = "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e6f";

describe("listing transaction schemas", () => {
  describe("createOrderSchema", () => {
    it("accepts the documented order input", () => {
      expect(
        createOrderSchema.safeParse({
          listingId,
          quantity: 2,
          expectedUnitPrice: 15_000,
        }).success,
      ).toBe(true);
    });

    it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
      "rejects invalid order quantities: %s",
      (quantity) => {
        expect(
          createOrderSchema.safeParse({
            listingId,
            quantity,
            expectedUnitPrice: 15_000,
          }).success,
        ).toBe(false);
      },
    );

    it("rejects an expected price outside the safe integer range", () => {
      expect(
        createOrderSchema.safeParse({
          listingId,
          quantity: 1,
          expectedUnitPrice: Number.MAX_SAFE_INTEGER + 1,
        }).success,
      ).toBe(false);
    });

    it("rejects client-controlled fields outside the action contract", () => {
      expect(
        createOrderSchema.safeParse({
          listingId,
          quantity: 1,
          expectedUnitPrice: 15_000,
          requesterUserId: "another-user",
          status: "paid",
        }).success,
      ).toBe(false);
    });
  });

  describe("createFreeRequestSchema", () => {
    it("accepts an omitted note and a valid note", () => {
      expect(
        createFreeRequestSchema.safeParse({
          listingId,
          quantity: 1,
        }).success,
      ).toBe(true);
      expect(
        createFreeRequestSchema.safeParse({
          listingId,
          quantity: 1,
          note: "Ambil sore",
        }).success,
      ).toBe(true);
    });

    it("allows an empty note but rejects a one-character note", () => {
      expect(
        createFreeRequestSchema.safeParse({
          listingId,
          quantity: 1,
          note: "   ",
        }).success,
      ).toBe(true);
      expect(
        createFreeRequestSchema.safeParse({
          listingId,
          quantity: 1,
          note: "A",
        }).success,
      ).toBe(false);
    });

    it("rejects a note longer than 300 characters", () => {
      expect(
        createFreeRequestSchema.safeParse({
          listingId,
          quantity: 1,
          note: "a".repeat(301),
        }).success,
      ).toBe(false);
    });

    it("rejects non-integer quantities and additional client-controlled fields", () => {
      expect(
        createFreeRequestSchema.safeParse({
          listingId,
          quantity: 1.5,
        }).success,
      ).toBe(false);
      expect(
        createFreeRequestSchema.safeParse({
          listingId,
          quantity: 1,
          requesterUserId: "another-user",
          status: "approved",
        }).success,
      ).toBe(false);
    });
  });
});
