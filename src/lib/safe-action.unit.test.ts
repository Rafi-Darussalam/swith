import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { DomainError } from "./errors";
import { createSafeActionRunner, extractRequestOrigin } from "./safe-action";

const sampleSchema = z.strictObject({
  name: z.string().trim().min(2, "Nama minimal 2 karakter"),
});

const createAuthenticatedRunner = (role: "admin" | "peminta" | "pemasok") =>
  createSafeActionRunner({
    getHeaders: () => new Headers({ origin: "http://localhost:3000" }),
    getSessionUserId: () => "user-1",
    findUserRole: () => role,
    getTrustedOrigins: () => ["http://localhost:3000"],
    logSecurityEvent: () => {},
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
    const runner = createAuthenticatedRunner("pemasok");

    const result = await runner.executeSafeAction(
      {
        actionName: "createFreeRequest",
        roles: ["peminta"],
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

  it("allows Peminta and passes the schema-transformed input to the handler", async () => {
    const runner = createAuthenticatedRunner("peminta");
    const transformedSchema = z.strictObject({
      quantity: z
        .string()
        .regex(/^[0-9]+$/u)
        .transform((value) => Number(value)),
    });

    const result = await runner.executeSafeAction(
      {
        actionName: "createFreeRequest",
        roles: ["peminta"],
        schema: transformedSchema,
        handler: async ({ actor, input }) => ({
          actorId: actor.userId,
          role: actor.role,
          quantity: input.quantity,
        }),
      },
      { quantity: "12" },
    );

    expect(result).toEqual({
      ok: true,
      data: {
        actorId: "user-1",
        role: "peminta",
        quantity: 12,
      },
    });
  });

  it("returns field errors for invalid schema input", async () => {
    const runner = createAuthenticatedRunner("peminta");

    const result = await runner.executeSafeAction(
      {
        actionName: "createFreeRequest",
        roles: ["peminta"],
        schema: sampleSchema,
        handler: async ({ input }) => await Promise.resolve(input),
      },
      { name: "" },
    );

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.error.code).toBe("VALIDATION_ERROR");
      expect(result.error.fieldErrors?.name).toContain(
        "Nama minimal 2 karakter",
      );
    }
  });

  it("maps DomainError and masks unexpected internal errors (SR-024)", async () => {
    const runner = createAuthenticatedRunner("admin");

    const domainResult = await runner.executeSafeAction(
      {
        actionName: "domainFail",
        roles: ["admin"],
        schema: sampleSchema,
        handler: async () =>
          await Promise.reject(
            new DomainError({
              code: "PROFILE_INCOMPLETE",
              httpStatus: 403,
              safeMessage: "Lengkapi profil Peminta terlebih dahulu.",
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
      expect(domainResult.error.code).toBe("PROFILE_INCOMPLETE");
      expect(domainResult.error.message).toBe(
        "Lengkapi profil Peminta terlebih dahulu.",
      );
    }

    expect(internalResult.ok).toBe(false);

    if (!internalResult.ok) {
      expect(internalResult.error.code).toBe("INTERNAL_ERROR");
      expect(internalResult.error.message).not.toContain("secret_table");
    }
  });
});
