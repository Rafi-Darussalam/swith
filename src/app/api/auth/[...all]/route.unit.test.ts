import { describe, expect, it } from "vitest";
import { z } from "zod";

import { hashIdentifier, type SecurityLogEntry } from "@/lib/logger";
import type { RateLimitResult } from "@/lib/rate-limit";

import { createAuthRouteHandlers } from "./handler";

interface SignUpTestBody {
  email: string;
  password: string;
  role: string;
  name?: string;
}

const errorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
  }),
});

const forwardedBodySchema = z.object({
  email: z.string(),
  password: z.string(),
  role: z.string(),
  name: z.string(),
});

const buildSignUpRequest = (body: SignUpTestBody) =>
  new Request("http://localhost:3000/api/auth/sign-up/email", {
    method: "POST",
    headers: {
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });

const createTestHarness = (rateLimitResult: RateLimitResult) => {
  const forwardedRequests: Request[] = [];
  const recordedEvents: SecurityLogEntry[] = [];

  const handlers = createAuthRouteHandlers({
    authHandler: {
      GET: async () => new Response(null, { status: 200 }),
      POST: async (request) => {
        forwardedRequests.push(request);

        return new Response(JSON.stringify({ user: { id: "u1" } }), {
          status: 200,
        });
      },
    },
    buildIpRateLimitKey: () => "sign-up:ip:test-hash",
    checkRateLimit: async () => rateLimitResult,
    getClientIp: () => "203.0.113.10",
    hashIdentifier,
    logSecurityEvent: (entry) => {
      recordedEvents.push(entry);
    },
  });

  return {
    forwardedRequests,
    handlers,
    recordedEvents,
  };
};

describe("POST /api/auth/sign-up/email (US-101)", () => {
  it("returns 429 with Retry-After when rate limit is exceeded (SR-016)", async () => {
    const { forwardedRequests, handlers } = createTestHarness({
      allowed: false,
      unavailable: false,
      retryAfterSeconds: 120,
    });

    const response = await handlers.POST(
      buildSignUpRequest({
        email: "user@example.com",
        password: "password123",
        role: "peminta",
      })
    );

    const json = errorResponseSchema.parse(await response.json());

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("120");
    expect(json.error.code).toBe("RATE_LIMITED");
    expect(forwardedRequests).toHaveLength(0);
  });

  it("fails closed with 503 when rate limit storage is unavailable (ADR-008)", async () => {
    const { forwardedRequests, handlers } = createTestHarness({
      allowed: false,
      unavailable: true,
      retryAfterSeconds: 900,
    });

    const response = await handlers.POST(
      buildSignUpRequest({
        email: "user@example.com",
        password: "password123",
        role: "peminta",
      })
    );

    expect(response.status).toBe(503);
    expect(forwardedRequests).toHaveLength(0);
  });

  it("rejects admin role before reaching Better Auth (SR-015)", async () => {
    const { forwardedRequests, handlers } = createTestHarness({
      allowed: true,
      unavailable: false,
      retryAfterSeconds: 0,
    });

    const response = await handlers.POST(
      buildSignUpRequest({
        email: "admin@example.com",
        password: "password123",
        role: "admin",
      })
    );

    const json = errorResponseSchema.parse(await response.json());

    expect(response.status).toBe(400);
    expect(json.error.code).toBe("VALIDATION_ERROR");
    expect(forwardedRequests).toHaveLength(0);
  });

  it("normalizes email, preserves password verbatim, and derives default name", async () => {
    const { forwardedRequests, handlers } = createTestHarness({
      allowed: true,
      unavailable: false,
      retryAfterSeconds: 0,
    });

    const rawPassword = "  My Unicode 🚀 Pass 123  ";

    const response = await handlers.POST(
      buildSignUpRequest({
        email: "  Budi@Example.COM ",
        password: rawPassword,
        role: "pemasok",
      })
    );

    expect(response.status).toBe(200);
    expect(forwardedRequests).toHaveLength(1);

    const forwardedRequest = forwardedRequests.at(0);

    expect(forwardedRequest).toBeDefined();

    if (forwardedRequest === undefined) {
      return;
    }

    const forwardedBody = forwardedBodySchema.parse(
      await forwardedRequest.json()
    );

    expect(forwardedBody).toEqual({
      email: "budi@example.com",
      password: rawPassword,
      role: "pemasok",
      name: "budi",
    });
  });
});
