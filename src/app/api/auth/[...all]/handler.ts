import { randomUUID } from "node:crypto";

import { NextResponse } from "next/server";
import { z } from "zod";

import type { SecurityLogEntry } from "@/lib/logger";
import type { RateLimitCheckInput, RateLimitResult } from "@/lib/rate-limit";
import {
  deriveDefaultUserName,
  registerSchema,
} from "@/shared/schemas/auth.schema";

const SIGN_UP_PATH = "/api/auth/sign-up/email";
const SIGN_UP_RATE_LIMIT = 5;
const SIGN_UP_WINDOW_SECONDS = 15 * 60;
const ALLOWED_RAW_KEYS = new Set(["email", "password", "role", "name"]);

const rawRegistrationProbeSchema = z.looseObject({
  role: z.string().optional(),
});

export interface AuthRouteDependencies {
  authHandler: {
    GET: (request: Request) => Promise<Response> | Response;
    POST: (request: Request) => Promise<Response> | Response;
  };
  buildIpRateLimitKey: (action: string, headers: Headers) => string;
  checkRateLimit: (
    input: RateLimitCheckInput
  ) => Promise<RateLimitResult> | RateLimitResult;
  getClientIp: (headers: Headers) => string;
  hashIdentifier: (value: string) => string;
  logSecurityEvent: (entry: SecurityLogEntry) => void;
}

const getFirstValidationMessage = (
  fieldErrors: Record<string, string[] | undefined>,
  formErrors: string[]
) => {
  const firstFormError = formErrors.at(0);

  if (firstFormError !== undefined && firstFormError.length > 0) {
    return firstFormError;
  }

  for (const messages of Object.values(fieldErrors)) {
    const firstFieldError = messages?.at(0);

    if (firstFieldError !== undefined && firstFieldError.length > 0) {
      return firstFieldError;
    }
  }

  return "Data registrasi tidak valid.";
};

export const createAuthRouteHandlers = (deps: AuthRouteDependencies) => {
  const handleSignUpEmail = async (request: Request) => {
    const requestId = randomUUID();
    const actorId = `ip:${deps.hashIdentifier(deps.getClientIp(request.headers))}`;

    const rateLimit = await deps.checkRateLimit({
      key: deps.buildIpRateLimitKey("sign-up", request.headers),
      limit: SIGN_UP_RATE_LIMIT,
      windowSeconds: SIGN_UP_WINDOW_SECONDS,
      requestId,
      actorId,
    });

    if (rateLimit.unavailable) {
      return NextResponse.json(
        {
          error: {
            code: "INTERNAL_ERROR",
            message:
              "Layanan sedang tidak tersedia. Silakan coba lagi beberapa saat.",
          },
        },
        { status: 503 }
      );
    }

    if (!rateLimit.allowed) {
      deps.logSecurityEvent({
        component: "auth",
        actorId,
        event: "auth.sign_up.rate_limited",
        outcome: "denied",
        requestId,
        details: { retryAfterSeconds: rateLimit.retryAfterSeconds },
      });

      return NextResponse.json(
        {
          error: {
            code: "RATE_LIMITED",
            message:
              "Terlalu banyak percobaan pendaftaran. Silakan coba lagi nanti.",
          },
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(rateLimit.retryAfterSeconds),
          },
        }
      );
    }

    let rawBody: unknown;

    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "Format permintaan tidak valid.",
          },
        },
        { status: 400 }
      );
    }

    const parsed = registerSchema.safeParse(rawBody);

    if (!parsed.success) {
      const flattened = z.flattenError(parsed.error);
      const probe = rawRegistrationProbeSchema.safeParse(rawBody);

      const hasUnknownKey =
        probe.success &&
        Object.keys(probe.data).some((key) => !ALLOWED_RAW_KEYS.has(key));

      const attemptedNonPublicRole =
        probe.success &&
        probe.data.role !== undefined &&
        probe.data.role !== "pemasok" &&
        probe.data.role !== "peminta";

      const isForbiddenAttempt = hasUnknownKey || attemptedNonPublicRole;

      deps.logSecurityEvent({
        component: "auth",
        actorId,
        event: isForbiddenAttempt
          ? "auth.sign_up.forbidden_input"
          : "auth.sign_up.validation_failed",
        outcome: "denied",
        requestId,
      });

      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: getFirstValidationMessage(
              flattened.fieldErrors,
              flattened.formErrors
            ),
            details: {
              fieldErrors: flattened.fieldErrors,
            },
          },
        },
        { status: 400 }
      );
    }

    const sanitizedPayload = {
      email: parsed.data.email,
      password: parsed.data.password,
      role: parsed.data.role,
      name: parsed.data.name ?? deriveDefaultUserName(parsed.data.email),
    };

    const forwardedHeaders = new Headers(request.headers);

    forwardedHeaders.delete("content-length");
    forwardedHeaders.set("content-type", "application/json");

    const forwardedRequest = new Request(request.url, {
      method: request.method,
      headers: forwardedHeaders,
      body: JSON.stringify(sanitizedPayload),
    });

    const response = await deps.authHandler.POST(forwardedRequest);

    deps.logSecurityEvent({
      component: "auth",
      actorId,
      event: response.ok ? "auth.sign_up.succeeded" : "auth.sign_up.failed",
      outcome: response.ok ? "success" : "denied",
      requestId,
      details: {
        emailHash: deps.hashIdentifier(sanitizedPayload.email),
        role: sanitizedPayload.role,
        status: response.status,
      },
    });

    return response;
  };

  const GET = async (request: Request) => await deps.authHandler.GET(request);

  const POST = async (request: Request) => {
    const { pathname } = new URL(request.url);

    if (pathname === SIGN_UP_PATH) {
      return await handleSignUpEmail(request);
    }

    return await deps.authHandler.POST(request);
  };

  return { GET, POST };
};
