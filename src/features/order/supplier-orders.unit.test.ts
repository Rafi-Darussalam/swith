import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.DATABASE_URL ??= "postgresql://dummy:dummy@localhost:5432/dummy";
});

import type { OrderDomainError } from "@/features/order/order-error";
import {
  getSupplierOrders,
  supplierOrdersQuerySchema,
} from "./supplier-orders";

describe("supplierOrdersQuerySchema", () => {
  it("applies default pagination and accepts valid status", () => {
    const parsed = supplierOrdersQuerySchema.parse({ status: "paid" });

    expect(parsed).toEqual({
      page: 1,
      limit: 20,
      status: "paid",
    });
  });
});

describe("getSupplierOrders", () => {
  it("throws FORBIDDEN when role is not pemasok", async () => {
    await expect(
      getSupplierOrders({
        supplierUserId: "user-1",
        role: "peminta",
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      httpStatus: 403,
    } satisfies Partial<OrderDomainError>);
  });
});
