import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { DomainError } from "./errors";
import { createSafeActionRunner, extractRequestOrigin } from "./safe-action";

const sampleSchema = z.strictObject({
  name: z.string().trim().min(2, "Nama minimal 2 karakter"),
});

describe("createSafeActionRunner (ADR-011, SR-020, SR-032, SR-035)", () => {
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

  it("rejects requests with missing Origin even when Host or X-Forwarded-Host is set", async () => {
    const headers = new Headers({
      host: "localhost:3000",
      "x-forwarded-host": "localhost:3000",
      "x-forwarded-proto": "http",
    });

    expect(extractRequestOrigin(headers)).toBeNull();

    const runner = createSafeActionRunner({
      getHeaders: () => headers,
      getSessionUserId: () => "admin-1",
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

  it("enforces rate limiting and fails closed when rate limiter is unavailable (SR-020)", async () => {
    const logSecurityEvent = vi.fn();
    const handler = vi.fn(
      async ({ input }: { input: { name: string } }) =>
        await Promise.resolve(input),
    );

    const exceededRunner = createSafeActionRunner({
      getHeaders: () => new Headers({ origin: "http://localhost:3000" }),
      getSessionUserId: () => "admin-1",
      findUserRole: () => "admin",
      getTrustedOrigins: () => ["http://localhost:3000"],
      checkRateLimit: () => ({
        allowed: false,
        unavailable: false,
        retryAfterSeconds: 45,
      }),
      logSecurityEvent,
    });

    const limited = await exceededRunner.executeSafeAction(
      {
        actionName: "retryDisputeSettlement",
        roles: ["admin"],
        rateLimit: { limit: 20, windowSeconds: 600 },
        schema: sampleSchema,
        handler,
      },
      { name: "Valid" },
    );

    expect(limited.ok).toBe(false);

    if (!limited.ok) {
      expect(limited.error.code).toBe("RATE_LIMITED");
      expect(limited.error.retryAfterSeconds).toBe(45);
    }

    expect(handler).not.toHaveBeenCalled();
    expect(logSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "retryDisputeSettlement.rate_limited",
        outcome: "denied",
      }),
    );

    const unavailableRunner = createSafeActionRunner({
      getHeaders: () => new Headers({ origin: "http://localhost:3000" }),
      getSessionUserId: () => "admin-1",
      findUserRole: () => "admin",
      getTrustedOrigins: () => ["http://localhost:3000"],
      checkRateLimit: () => ({
        allowed: false,
        unavailable: true,
        retryAfterSeconds: 600,
      }),
      logSecurityEvent,
    });

    const failedClosed = await unavailableRunner.executeSafeAction(
      {
        actionName: "retryDisputeSettlement",
        roles: ["admin"],
        rateLimit: { limit: 20, windowSeconds: 600 },
        schema: sampleSchema,
        handler,
      },
      { name: "Valid" },
    );

    expect(failedClosed.ok).toBe(false);

    if (!failedClosed.ok) {
      expect(failedClosed.error.code).toBe("RATE_LIMITED");
    }

    expect(logSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "retryDisputeSettlement.rate_limit_unavailable",
        outcome: "denied",
      }),
    );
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
