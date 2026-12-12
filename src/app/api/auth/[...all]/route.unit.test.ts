import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockBetterAuthPost, mockCheckRateLimit } = vi.hoisted(() => ({
  mockBetterAuthPost: vi.fn(),
  mockCheckRateLimit: vi.fn(),
}));

vi.mock("better-auth/next-js", () => ({
  toNextJsHandler: () => ({
    GET: vi.fn(),
    POST: mockBetterAuthPost,
  }),
}));

vi.mock("@/lib/auth", () => ({
  auth: {},
}));

vi.mock("@/lib/rate-limit", () => ({
  buildIpRateLimitKey: () => "sign-up:ip:test-hash",
  checkRateLimit: mockCheckRateLimit,
  getClientIp: () => "203.0.113.10",
}));

vi.mock("@/lib/logger", () => ({
  hashIdentifier: (value: string) => `hash_${value.slice(0, 6)}`,
  logSecurityEvent: vi.fn(),
}));

import { POST } from "./route";

const buildSignUpRequest = (body: unknown): Request =>
  new Request("http://localhost:3000/api/auth/sign-up/email", {
    method: "POST",
    headers: {
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });

describe("POST /api/auth/sign-up/email (US-101)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCheckRateLimit.mockResolvedValue({
      allowed: true,
      unavailable: false,
      retryAfterSeconds: 0,
    });
    mockBetterAuthPost.mockResolvedValue(
      new Response(JSON.stringify({ user: { id: "u1" } }), { status: 200 })
    );
  });

  it("returns 429 with Retry-After when rate limit is exceeded (SR-016)", async () => {
    mockCheckRateLimit.mockResolvedValueOnce({
      allowed: false,
      unavailable: false,
      retryAfterSeconds: 120,
    });

    const response = await POST(
      buildSignUpRequest({
        email: "user@example.com",
        password: "password123",
        role: "peminta",
      })
    );
    const json = (await response.json()) as { error: { code: string } };

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("120");
    expect(json.error.code).toBe("RATE_LIMITED");
    expect(mockBetterAuthPost).not.toHaveBeenCalled();
  });

  it("fails closed with 503 when rate limit storage is unavailable (ADR-008)", async () => {
    mockCheckRateLimit.mockResolvedValueOnce({
      allowed: false,
      unavailable: true,
      retryAfterSeconds: 900,
    });

    const response = await POST(
      buildSignUpRequest({
        email: "user@example.com",
        password: "password123",
        role: "peminta",
      })
    );

    expect(response.status).toBe(503);
    expect(mockBetterAuthPost).not.toHaveBeenCalled();
  });

  it("rejects admin role before reaching Better Auth (SR-015)", async () => {
    const response = await POST(
      buildSignUpRequest({
        email: "admin@example.com",
        password: "password123",
        role: "admin",
      })
    );
    const json = (await response.json()) as { error: { code: string } };

    expect(response.status).toBe(400);
    expect(json.error.code).toBe("VALIDATION_ERROR");
    expect(mockBetterAuthPost).not.toHaveBeenCalled();
  });

  it("normalizes email, preserves password verbatim, and derives default name", async () => {
    const rawPassword = "  My Unicode 🚀 Pass 123  ";

    const response = await POST(
      buildSignUpRequest({
        email: "  Budi@Example.COM ",
        password: rawPassword,
        role: "pemasok",
      })
    );

    expect(response.status).toBe(200);
    expect(mockBetterAuthPost).toHaveBeenCalledTimes(1);

    const forwardedRequest = mockBetterAuthPost.mock.calls[0]?.[0] as Request;
    const forwardedBody = (await forwardedRequest.json()) as {
      email: string;
      password: string;
      role: string;
      name: string;
    };

    expect(forwardedBody).toEqual({
      email: "budi@example.com",
      password: rawPassword,
      role: "pemasok",
      name: "budi",
    });
  });
});
