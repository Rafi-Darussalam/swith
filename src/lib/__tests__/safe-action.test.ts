import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const mockHeaders = vi.hoisted(() => vi.fn());
const mockGetAuthenticatedUser = vi.hoisted(() => vi.fn());

vi.mock("next/headers", () => ({
  headers: mockHeaders,
}));

vi.mock("@/lib/rate-limit", () => ({
  assertRateLimit: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/session", () => ({
  requireAuthenticatedUser: async (options?: {
    roles?: readonly string[];
    requireVerifiedSupplier?: boolean;
  }) => {
    const user = await mockGetAuthenticatedUser();
    if (!user) {
      const { DomainError } = await import("@/lib/errors");
      throw new DomainError({
        code: "UNAUTHENTICATED",
        httpStatus: 401,
        safeMessage: "Silakan login terlebih dahulu.",
      });
    }
    if (options?.roles && !options.roles.includes(user.role)) {
      const { DomainError } = await import("@/lib/errors");
      throw new DomainError({
        code: "FORBIDDEN",
        httpStatus: 403,
        safeMessage: "Anda tidak memiliki izin.",
      });
    }
    if (
      options?.requireVerifiedSupplier &&
      (user.role !== "pemasok" || user.verificationStatus !== "verified")
    ) {
      const { DomainError } = await import("@/lib/errors");
      throw new DomainError({
        code: "SUPPLIER_UNVERIFIED",
        httpStatus: 403,
        safeMessage: "Pemasok belum terverifikasi.",
      });
    }
    return user;
  },
}));

import { createSafeAction } from "@/lib/safe-action";

const demoAction = createSafeAction(
  {
    name: "test.demo",
    schema: z.strictObject({ title: z.string().min(3) }),
    roles: ["pemasok"],
    requireVerifiedSupplier: true,
  },
  async ({ user, input }) => ({
    actor: user.userId,
    title: input.title,
  })
);

describe("createSafeAction security pipeline (ADR-011)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHeaders.mockResolvedValue(
      new Headers({ origin: "http://localhost:3000" })
    );
  });

  it("rejects untrusted origin before checking session (SR-035)", async () => {
    mockHeaders.mockResolvedValue(new Headers({ origin: "https://evil.test" }));

    const result = await demoAction({ title: "Valid" });
    expect(result).toMatchObject({
      ok: false,
      error: { code: "INVALID_ORIGIN" },
    });
    expect(mockGetAuthenticatedUser).not.toHaveBeenCalled();
  });

  it("rejects unauthenticated callers and wrong roles", async () => {
    mockGetAuthenticatedUser.mockResolvedValue(null);
    expect(await demoAction({ title: "Valid" })).toMatchObject({
      ok: false,
      error: { code: "UNAUTHENTICATED" },
    });

    mockGetAuthenticatedUser.mockResolvedValue({
      userId: "u-1",
      role: "peminta",
      verificationStatus: null,
      isProfileComplete: true,
    });
    expect(await demoAction({ title: "Valid" })).toMatchObject({
      ok: false,
      error: { code: "FORBIDDEN" },
    });
  });

  it("blocks unverified supplier and enforces strict Zod validation", async () => {
    mockGetAuthenticatedUser.mockResolvedValue({
      userId: "sup-1",
      role: "pemasok",
      verificationStatus: "pending",
      isProfileComplete: true,
    });
    expect(await demoAction({ title: "Valid" })).toMatchObject({
      ok: false,
      error: { code: "SUPPLIER_UNVERIFIED" },
    });

    mockGetAuthenticatedUser.mockResolvedValue({
      userId: "sup-1",
      role: "pemasok",
      verificationStatus: "verified",
      isProfileComplete: true,
    });

    const invalid = await demoAction({ title: "ok", extraField: true });
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.error.code).toBe("VALIDATION_ERROR");
      expect(invalid.error.fieldErrors).toBeDefined();
    }

    const ok = await demoAction({ title: "Kain Perca" });
    expect(ok).toEqual({
      ok: true,
      data: { actor: "sup-1", title: "Kain Perca" },
    });
  });
});
