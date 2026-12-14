import { describe, expect, it } from "vitest";
import { z } from "zod";

import { DomainError } from "./errors";
import { createSafeActionRunner } from "./safe-action";

const sampleSchema = z.strictObject({
  name: z.string().trim().min(2, "Nama minimal 2 karakter"),
});

describe("createSafeActionRunner (ADR-011, SR-032, SR-035)", () => {
  it("rejects requests from untrusted origins", async () => {
    const runner = createSafeActionRunner({
      getHeaders: () => new Headers({ origin: "https://evil.example" }),
      getSessionUserId: () => "user-1",
      findUserRole: () => "admin",
      getTrustedOrigins: () => ["http://localhost:3000"],
      logSecurityEvent: () => {},
    });

    const result = await runner.executeSafeAction(
      {
        actionName: "testAction",
        roles: ["admin"],
        schema: sampleSchema,
        handler: async ({ input }) => await Promise.resolve(input),
      },
      { name: "Valid" },
    );

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.error.code).toBe("INVALID_ORIGIN");
    }
  });

  it("rejects unauthenticated callers", async () => {
    const runner = createSafeActionRunner({
      getHeaders: () => new Headers({ origin: "http://localhost:3000" }),
      getSessionUserId: () => null,
      findUserRole: () => null,
      getTrustedOrigins: () => ["http://localhost:3000"],
      logSecurityEvent: () => {},
    });

    const result = await runner.executeSafeAction(
      {
        actionName: "testAction",
        roles: ["admin"],
        schema: sampleSchema,
        handler: async ({ input }) => await Promise.resolve(input),
      },
      { name: "Valid" },
    );

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.error.code).toBe("UNAUTHENTICATED");
    }
  });

  it("enforces allowed roles and returns FORBIDDEN for unauthorized role", async () => {
    const runner = createSafeActionRunner({
      getHeaders: () => new Headers({ origin: "http://localhost:3000" }),
      getSessionUserId: () => "user-pemasok",
      findUserRole: () => "pemasok",
      getTrustedOrigins: () => ["http://localhost:3000"],
      logSecurityEvent: () => {},
    });

    const result = await runner.executeSafeAction(
      {
        actionName: "decideSupplierVerification",
        roles: ["admin"],
        schema: sampleSchema,
        handler: async ({ input }) => await Promise.resolve(input),
      },
      { name: "Valid" },
    );

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.error.code).toBe("FORBIDDEN");
    }
  });

  it("maps DomainError and masks unexpected internal errors (SR-024)", async () => {
    const runner = createSafeActionRunner({
      getHeaders: () => new Headers({ origin: "http://localhost:3000" }),
      getSessionUserId: () => "admin-1",
      findUserRole: () => "admin",
      getTrustedOrigins: () => ["http://localhost:3000"],
      logSecurityEvent: () => {},
    });

    const domainResult = await runner.executeSafeAction(
      {
        actionName: "domainFail",
        roles: ["admin"],
        schema: sampleSchema,
        handler: async () =>
          await Promise.reject(
            new DomainError({
              code: "ALREADY_DECIDED",
              httpStatus: 409,
              safeMessage: "Pengajuan verifikasi ini sudah diputuskan.",
            }),
          ),
      },
      { name: "Valid" },
    );

    const internalResult = await runner.executeSafeAction(
      {
        actionName: "internalFail",
        roles: ["admin"],
        schema: sampleSchema,
        handler: async () =>
          await Promise.reject(new Error("SELECT * FROM secret_table failed")),
      },
      { name: "Valid" },
    );

    expect(domainResult.ok).toBe(false);

    if (!domainResult.ok) {
      expect(domainResult.error.code).toBe("ALREADY_DECIDED");
      expect(domainResult.error.message).toBe(
        "Pengajuan verifikasi ini sudah diputuskan.",
      );
    }

    expect(internalResult.ok).toBe(false);

    if (!internalResult.ok) {
      expect(internalResult.error.code).toBe("INTERNAL_ERROR");
      expect(internalResult.error.message).not.toContain("secret_table");
    }
  });
});
