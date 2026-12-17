import { describe, expect, it } from "vitest";
import { z } from "zod";

import { DomainError } from "./errors";
import { createSafeActionRunner } from "./safe-action";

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
