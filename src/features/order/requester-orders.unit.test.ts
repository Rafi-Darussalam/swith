import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.DATABASE_URL ??= "postgresql://dummy:dummy@localhost:5432/dummy";
});

import type { DomainError } from "@/lib/errors";
import {
  getRequesterOrders,
  requesterOrdersQuerySchema,
} from "./requester-orders";

describe("requesterOrdersQuerySchema", () => {
  it("applies default pagination (page=1, limit=20) and accepts valid params", () => {
    expect(requesterOrdersQuerySchema.parse({})).toEqual({
      page: 1,
      limit: 20,
    });

    expect(
      requesterOrdersQuerySchema.parse({
        page: 2,
        limit: 30,
        status: "paid",
      }),
    ).toEqual({
      page: 2,
      limit: 30,
      status: "paid",
    });
  });

  it("rejects page <= 0, limit > 30, non-integer values, and unknown keys", () => {
    const invalidInputs = [
      { page: 0 },
      { page: -1 },
      { page: 1.5 },
      { page: "abc" },
      { limit: 0 },
      { limit: 31 },
      { limit: 2.5 },
      { status: "unknown" },
      { requesterId: "spoofed-id" },
    ];

    for (const input of invalidInputs) {
      expect(requesterOrdersQuerySchema.safeParse(input).success).toBe(false);
    }
  });
});

describe("getRequesterOrders", () => {
  it("throws FORBIDDEN when role is not peminta", async () => {
    await expect(
      getRequesterOrders({
        requesterUserId: "user-1",
        role: "pemasok",
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      httpStatus: 403,
    } satisfies Partial<DomainError>);
  });

  it("throws VALIDATION_ERROR when pagination params are invalid", async () => {
    await expect(
      getRequesterOrders({
        requesterUserId: "user-1",
        role: "peminta",
        query: { page: 0, limit: 50 },
      }),
    ).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      httpStatus: 400,
    } satisfies Partial<DomainError>);
  });
});
