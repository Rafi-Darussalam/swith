import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.DATABASE_URL ??= "postgresql://dummy:dummy@localhost:5432/dummy";
});

import {
  createOrder,
  createOrderInputSchema,
  OrderDomainError,
} from "./create-order";

describe("createOrderInputSchema", () => {
  it("accepts valid order input", () => {
    const result = createOrderInputSchema.safeParse({
      listingId: "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e6f",
      quantity: 5,
      expectedUnitPrice: 15_000,
    });

    expect(result.success).toBe(true);
  });

  it("rejects invalid listingId, non-positive or decimal quantity, and negative price", () => {
    const invalidInputs = [
      { listingId: "invalid-uuid", quantity: 1, expectedUnitPrice: 1000 },
      {
        listingId: "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e6f",
        quantity: 0,
        expectedUnitPrice: 1000,
      },
      {
        listingId: "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e6f",
        quantity: -2,
        expectedUnitPrice: 1000,
      },
      {
        listingId: "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e6f",
        quantity: 1.5,
        expectedUnitPrice: 1000,
      },
      {
        listingId: "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e6f",
        quantity: 1,
        expectedUnitPrice: -100,
      },
    ];

    for (const input of invalidInputs) {
      expect(createOrderInputSchema.safeParse(input).success).toBe(false);
    }
  });
});

describe("createOrder", () => {
  it("throws FORBIDDEN when role is not peminta", async () => {
    await expect(
      createOrder({
        requesterUserId: "user-1",
        role: "pemasok",
        input: {
          listingId: "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e6f",
          quantity: 1,
          expectedUnitPrice: 1000,
        },
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      httpStatus: 403,
    } satisfies Partial<OrderDomainError>);
  });
});
