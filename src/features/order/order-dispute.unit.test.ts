import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.DATABASE_URL ??= "postgresql://dummy:dummy@localhost:5432/dummy";
});

import type { OrderDomainError } from "@/features/order/create-order";
import { paymentWebhookPayloadSchema } from "@/features/order/process-payment-webhook";
import {
  createOrderDisputeInputSchema,
  decideOrderDispute,
  decideOrderDisputeInputSchema,
  listAdminDisputes,
} from "./order-dispute";

describe("order dispute schemas", () => {
  it("validates createOrderDisputeInputSchema (10..500 chars, strict)", () => {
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

    expect(
      createOrderDisputeInputSchema.safeParse({
        orderId: "0193d8c1-44aa-7120-8c33-9f8e7d6c5b4a",
        reason: "a".repeat(501),
      }).success,
    ).toBe(false);

    expect(
      createOrderDisputeInputSchema.safeParse({
        orderId: "0193d8c1-44aa-7120-8c33-9f8e7d6c5b4a",
        reason: "Barang yang diterima tidak sesuai deskripsi.",
        extraField: "unexpected",
      }).success,
    ).toBe(false);
  });

  it("validates decideOrderDisputeInputSchema (decisionNote <= 500 chars)", () => {
    expect(
      decideOrderDisputeInputSchema.safeParse({
        orderId: "0193d8c1-44aa-7120-8c33-9f8e7d6c5b4a",
        decision: "refund_to_requester",
        decisionNote: "Bukti foto valid.",
      }).success,
    ).toBe(true);

    expect(
      decideOrderDisputeInputSchema.safeParse({
        orderId: "0193d8c1-44aa-7120-8c33-9f8e7d6c5b4a",
        decision: "refund_to_requester",
        decisionNote: "a".repeat(501),
      }).success,
    ).toBe(false);
  });
});

describe("admin dispute authorization", () => {
  it("throws FORBIDDEN on decideOrderDispute when role is not admin", async () => {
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

  it("throws FORBIDDEN on listAdminDisputes when role is not admin", async () => {
    await expect(
      listAdminDisputes({
        role: "pemasok",
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      httpStatus: 403,
    } satisfies Partial<OrderDomainError>);
  });
});

describe("paymentWebhookPayloadSchema", () => {
  it("requires providerReferenceId and rejects unknown keys", () => {
    expect(
      paymentWebhookPayloadSchema.safeParse({
        eventId: "evt_1",
        eventType: "payment.succeeded",
        orderId: "0193d8c1-44aa-7120-8c33-9f8e7d6c5b4a",
        providerReferenceId: "sbx_SW-1_0193d8c1",
        amount: 150_000,
      }).success,
    ).toBe(true);

    expect(
      paymentWebhookPayloadSchema.safeParse({
        eventId: "evt_1",
        eventType: "payment.succeeded",
        orderId: "0193d8c1-44aa-7120-8c33-9f8e7d6c5b4a",
        amount: 150_000,
      }).success,
    ).toBe(false);
  });
});
