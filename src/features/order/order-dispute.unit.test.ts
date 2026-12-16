import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.DATABASE_URL ??= "postgresql://dummy:dummy@localhost:5432/dummy";
});

import type { OrderDomainError } from "@/features/order/create-order";
import {
  createOrderDisputeInputSchema,
  decideOrderDispute,
  decideOrderDisputeInputSchema,
} from "./order-dispute";

describe("order dispute schemas", () => {
  it("validates createOrderDisputeInputSchema", () => {
    expect(
      createOrderDisputeInputSchema.safeParse({
        orderId: "0193d8c1-44aa-7120-8c33-9f8e7d6c5b4a",
        reason: "Barang yang diterima tidak sesuai deskripsi.",
      }).success,
    ).toBe(true);

    expect(
      createOrderDisputeInputSchema.safeParse({
        orderId: "0193d8c1-44aa-7120-8c33-9f8e7d6c5b4a",
        reason: "pendek",
      }).success,
    ).toBe(false);
  });

  it("validates decideOrderDisputeInputSchema", () => {
    expect(
      decideOrderDisputeInputSchema.safeParse({
        orderId: "0193d8c1-44aa-7120-8c33-9f8e7d6c5b4a",
        decision: "refund_to_requester",
        decisionNote: "Bukti foto valid.",
      }).success,
    ).toBe(true);
  });
});

describe("decideOrderDispute", () => {
  it("throws FORBIDDEN when role is not admin", async () => {
    await expect(
      decideOrderDispute({
        adminUserId: "user-1",
        role: "peminta",
        orderId: "0193d8c1-44aa-7120-8c33-9f8e7d6c5b4a",
        decision: "refund_to_requester",
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      httpStatus: 403,
    } satisfies Partial<OrderDomainError>);
  });
});
