import { describe, expect, it } from "vitest";
import { z } from "zod";

import type { SecurityLogEntry } from "@/lib/logger";
import { hashIdentifier } from "@/lib/logger";
import type { RateLimitResult } from "@/lib/rate-limit";

import { createAuthRouteHandlers } from "./handler";

interface SignUpTestBody {
  email: string;
  password: string;
  role: string;
  name?: string;
}

interface SignInTestBody {
  email: string;
  password: string;
  callbackURL?: string;
}

interface HarnessOptions {
  rateLimitResult: RateLimitResult;
  authPostStatus?: number;
}

const errorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});

const forwardedSignUpBodySchema = z.object({
  email: z.string(),
  password: z.string(),
  role: z.string(),
  name: z.string(),
});

const forwardedSignInBodySchema = z.object({
  email: z.string(),
  password: z.string(),
});

const buildSignUpRequest = (body: SignUpTestBody) =>
  new Request("http://localhost:3000/api/auth/sign-up/email", {
    method: "POST",
    headers: {
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });

const buildSignInRequest = (body: SignInTestBody) =>
  new Request("http://localhost:3000/api/auth/sign-in/email", {
    method: "POST",
    headers: {
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });

const buildSignOutRequest = () =>
  new Request("http://localhost:3000/api/auth/sign-out", {
    method: "POST",
    headers: {
      cookie: "better-auth.session_token=test-token",
    },
  });

const createTestHarness = (options: HarnessOptions) => {
  const forwardedRequests: Request[] = [];
  const recordedEvents: SecurityLogEntry[] = [];
  const postStatus = options.authPostStatus ?? 200;

  const handlers = createAuthRouteHandlers({
    authHandler: {
      GET: () => new Response(null, { status: 200 }),
      POST: (request) => {
        forwardedRequests.push(request);

        return Response.json(
          postStatus >= 400
            ? { message: "Invalid email or password" }
            : { user: { id: "u1" } },
          { status: postStatus },
        );
      },
    },
    buildIpRateLimitKey: (action) => `${action}:ip:test-hash`,
    checkRateLimit: () => options.rateLimitResult,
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
      rateLimitResult: {
        allowed: false,
        unavailable: false,
        retryAfterSeconds: 120,
      },
    });

    const response = await handlers.POST(
      buildSignUpRequest({
        email: "user@example.com",
        password: "password123",
        role: "peminta",
      }),
    );

    const json = errorResponseSchema.parse(await response.json());

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("120");
    expect(json.error.code).toBe("RATE_LIMITED");
    expect(forwardedRequests).toHaveLength(0);
  });

  it("fails closed with 503 when rate limit storage is unavailable (ADR-008)", async () => {
    const { forwardedRequests, handlers } = createTestHarness({
      rateLimitResult: {
        allowed: false,
        unavailable: true,
        retryAfterSeconds: 900,
      },
    });

    const response = await handlers.POST(
      buildSignUpRequest({
        email: "user@example.com",
        password: "password123",
        role: "peminta",
      }),
    );

    expect(response.status).toBe(503);
    expect(forwardedRequests).toHaveLength(0);
  });

  it("rejects admin role before reaching Better Auth (SR-015)", async () => {
    const { forwardedRequests, handlers } = createTestHarness({
      rateLimitResult: {
        allowed: true,
        unavailable: false,
        retryAfterSeconds: 0,
      },
    });

    const response = await handlers.POST(
      buildSignUpRequest({
        email: "admin@example.com",
        password: "password123",
        role: "admin",
      }),
    );

    const json = errorResponseSchema.parse(await response.json());

    expect(response.status).toBe(400);
    expect(json.error.code).toBe("VALIDATION_ERROR");
    expect(forwardedRequests).toHaveLength(0);
  });

  it("normalizes email, preserves password verbatim, and derives default name", async () => {
    const { forwardedRequests, handlers } = createTestHarness({
      rateLimitResult: {
        allowed: true,
        unavailable: false,
        retryAfterSeconds: 0,
      },
    });

    const rawPassword = "  My Unicode 🚀 Pass 123  ";

    const response = await handlers.POST(
      buildSignUpRequest({
        email: "  Budi@Example.COM ",
        password: rawPassword,
        role: "pemasok",
      }),
    );

    expect(response.status).toBe(200);
    expect(forwardedRequests).toHaveLength(1);

    const forwardedRequest = forwardedRequests.at(0);

    expect(forwardedRequest).toBeDefined();

    if (forwardedRequest === undefined) {
      return;
    }

    const forwardedBody = forwardedSignUpBodySchema.parse(
      await forwardedRequest.json(),
    );

    expect(forwardedBody).toEqual({
      email: "budi@example.com",
      password: rawPassword,
      role: "pemasok",
      name: "budi",
    });
  });
});

describe("POST /api/auth/sign-in/email (US-102)", () => {
  it("returns 429 with Retry-After when login rate limit is exceeded (SR-001)", async () => {
    const { forwardedRequests, handlers, recordedEvents } = createTestHarness({
      rateLimitResult: {
        allowed: false,
        unavailable: false,
        retryAfterSeconds: 300,
      },
    });

    const response = await handlers.POST(
      buildSignInRequest({
        email: "user@example.com",
        password: "wrong-password",
      }),
    );

    const json = errorResponseSchema.parse(await response.json());

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("300");
    expect(response.headers.get("Cache-Control")).toBe("no-store, private");
    expect(json.error.code).toBe("RATE_LIMITED");
    expect(forwardedRequests).toHaveLength(0);
    expect(recordedEvents.at(0)?.event).toBe("auth.sign_in.rate_limited");
  });

  it("fails closed with 503 when rate limit storage is unavailable (ADR-008)", async () => {
    const { forwardedRequests, handlers } = createTestHarness({
      rateLimitResult: {
        allowed: false,
        unavailable: true,
        retryAfterSeconds: 900,
      },
    });

    const response = await handlers.POST(
      buildSignInRequest({
        email: "user@example.com",
        password: "password123",
      }),
    );

    expect(response.status).toBe(503);
    expect(forwardedRequests).toHaveLength(0);
  });

  it("returns identical 401 response for invalid input and failed auth (SR-005)", async () => {
    const invalidInputHarness = createTestHarness({
      rateLimitResult: {
        allowed: true,
        unavailable: false,
        retryAfterSeconds: 0,
      },
    });

    const invalidInputResponse = await invalidInputHarness.handlers.POST(
      buildSignInRequest({
        email: "not-an-email",
        password: "password123",
      }),
    );

    const invalidInputJson = errorResponseSchema.parse(
      await invalidInputResponse.json(),
    );

    const wrongCredsHarness = createTestHarness({
      rateLimitResult: {
        allowed: true,
        unavailable: false,
        retryAfterSeconds: 0,
      },
      authPostStatus: 401,
    });

    const wrongCredsResponse = await wrongCredsHarness.handlers.POST(
      buildSignInRequest({
        email: "ghost@example.com",
        password: "wrong-password",
      }),
    );

    const wrongCredsJson = errorResponseSchema.parse(
      await wrongCredsResponse.json(),
    );

    expect(invalidInputResponse.status).toBe(401);
    expect(wrongCredsResponse.status).toBe(401);
    expect(invalidInputJson).toEqual(wrongCredsJson);
    expect(wrongCredsJson.error.code).toBe("INVALID_CREDENTIALS");
    expect(wrongCredsResponse.headers.get("Cache-Control")).toBe(
      "no-store, private",
    );
  });

  it("normalizes email, preserves password verbatim, and logs success without secrets (SR-008, SR-011, SR-022)", async () => {
    const { forwardedRequests, handlers, recordedEvents } = createTestHarness({
      rateLimitResult: {
        allowed: true,
        unavailable: false,
        retryAfterSeconds: 0,
      },
    });

    const rawPassword = "  My Unicode 🚀 Pass 123  ";

    const response = await handlers.POST(
      buildSignInRequest({
        email: "  Siti@Example.COM ",
        password: rawPassword,
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store, private");
    expect(forwardedRequests).toHaveLength(1);

    const forwardedRequest = forwardedRequests.at(0);

    expect(forwardedRequest).toBeDefined();

    if (forwardedRequest === undefined) {
      return;
    }

    const forwardedBody = forwardedSignInBodySchema.parse(
      await forwardedRequest.json(),
    );

    expect(forwardedBody).toEqual({
      email: "siti@example.com",
      password: rawPassword,
    });

    const event = recordedEvents.at(0);

    expect(event?.event).toBe("auth.sign_in.succeeded");
    expect(event?.outcome).toBe("success");
    expect(JSON.stringify(event)).not.toContain(rawPassword);
    expect(JSON.stringify(event)).not.toContain("siti@example.com");
  });
});

describe("POST /api/auth/sign-out (US-102)", () => {
  it("forwards logout to Better Auth, sets no-store header, and logs event (SR-002, SR-008)", async () => {
    const { forwardedRequests, handlers, recordedEvents } = createTestHarness({
      rateLimitResult: {
        allowed: true,
        unavailable: false,
        retryAfterSeconds: 0,
      },
    });

    const response = await handlers.POST(buildSignOutRequest());

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store, private");
    expect(forwardedRequests).toHaveLength(1);
    expect(recordedEvents.at(0)?.event).toBe("auth.sign_out.succeeded");
  });
});
