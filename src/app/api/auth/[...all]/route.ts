import { randomUUID } from "node:crypto";

import { toNextJsHandler } from "better-auth/next-js";
import { NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/lib/auth";
import { hashIdentifier, logSecurityEvent } from "@/lib/logger";
import {
  buildIpRateLimitKey,
  checkRateLimit,
  getClientIp,
} from "@/lib/rate-limit";
import {
  deriveDefaultUserName,
  registerSchema,
} from "@/shared/schemas/auth.schema";

const SIGN_UP_PATH = "/api/auth/sign-up/email";
const SIGN_UP_RATE_LIMIT = 5;
const SIGN_UP_WINDOW_SECONDS = 15 * 60;
const ALLOWED_RAW_KEYS = new Set(["email", "password", "role", "name"]);

const authHandler = toNextJsHandler(auth);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const hasForbiddenRegistrationAttempt = (body: unknown): boolean => {
  if (!isRecord(body)) {
    return false;
  }
  const hasUnknownKey = Object.keys(body).some(
    (key) => !ALLOWED_RAW_KEYS.has(key)
  );
  const attemptedNonPublicRole =
    typeof body.role === "string" &&
    body.role !== "pemasok" &&
    body.role !== "peminta";

  return hasUnknownKey || attemptedNonPublicRole;
};

const getFirstValidationMessage = (
  fieldErrors: Record<string, string[] | undefined>,
  formErrors: string[]
): string => {
  if (formErrors[0]) {
    return formErrors[0];
  }
  for (const messages of Object.values(fieldErrors)) {
    if (messages?.[0]) {
      return messages[0];
    }
  }
  return "Data registrasi tidak valid.";
};

const handleSignUpEmail = async (request: Request): Promise<Response> => {
  const requestId = randomUUID();
  const actorId = `ip:${hashIdentifier(getClientIp(request.headers))}`;

  const rateLimit = await checkRateLimit({
    key: buildIpRateLimitKey("sign-up", request.headers),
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
    logSecurityEvent({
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
    const isForbiddenAttempt = hasForbiddenRegistrationAttempt(rawBody);

    logSecurityEvent({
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

  const response = await authHandler.POST(forwardedRequest);

  logSecurityEvent({
    component: "auth",
    actorId,
    event: response.ok ? "auth.sign_up.succeeded" : "auth.sign_up.failed",
    outcome: response.ok ? "success" : "denied",
    requestId,
    details: {
      emailHash: hashIdentifier(sanitizedPayload.email),
      role: sanitizedPayload.role,
      status: response.status,
    },
  });

  return response;
};

export const GET = (request: Request): Promise<Response> =>
  authHandler.GET(request);

export const POST = (request: Request): Promise<Response> => {
  const { pathname } = new URL(request.url);
  if (pathname === SIGN_UP_PATH) {
    return handleSignUpEmail(request);
  }
  return authHandler.POST(request);
};
