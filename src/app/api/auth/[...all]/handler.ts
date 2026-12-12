import { randomUUID } from "node:crypto";

import { NextResponse } from "next/server";
import { z } from "zod";

import type { SecurityLogEntry } from "@/lib/logger";
import type { RateLimitCheckInput, RateLimitResult } from "@/lib/rate-limit";
import {
  deriveDefaultUserName,
  loginSchema,
  registerSchema,
} from "@/shared/schemas/auth.schema";

const SIGN_UP_PATH = "/api/auth/sign-up/email";
const SIGN_IN_PATH = "/api/auth/sign-in/email";
const SIGN_OUT_PATH = "/api/auth/sign-out";
const SIGN_UP_RATE_LIMIT = 5;
const SIGN_UP_WINDOW_SECONDS = 15 * 60;
const SIGN_IN_RATE_LIMIT = 5;
const SIGN_IN_WINDOW_SECONDS = 15 * 60;
const ALLOWED_RAW_KEYS = new Set(["email", "password", "role", "name"]);
const NO_STORE_CACHE_CONTROL = "no-store, private";
const INVALID_CREDENTIALS_MESSAGE = "Email atau kata sandi tidak valid.";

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

const withNoStoreHeader = (response: Response) => {
  const headers = new Headers(response.headers);

  headers.set("Cache-Control", NO_STORE_CACHE_CONTROL);

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
};

const buildInvalidCredentialsResponse = () =>
  NextResponse.json(
    {
      error: {
        code: "INVALID_CREDENTIALS",
        message: INVALID_CREDENTIALS_MESSAGE,
      },
    },
    {
      status: 401,
      headers: {
        "Cache-Control": NO_STORE_CACHE_CONTROL,
      },
    }
  );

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
        {
          status: 503,
          headers: {
            "Cache-Control": NO_STORE_CACHE_CONTROL,
          },
        }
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
            "Cache-Control": NO_STORE_CACHE_CONTROL,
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
        {
          status: 400,
          headers: {
            "Cache-Control": NO_STORE_CACHE_CONTROL,
          },
        }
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
        {
          status: 400,
          headers: {
            "Cache-Control": NO_STORE_CACHE_CONTROL,
          },
        }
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

    return withNoStoreHeader(response);
  };

  const handleSignInEmail = async (request: Request) => {
    const requestId = randomUUID();
    const actorId = `ip:${deps.hashIdentifier(deps.getClientIp(request.headers))}`;

    const rateLimit = await deps.checkRateLimit({
      key: deps.buildIpRateLimitKey("sign-in", request.headers),
      limit: SIGN_IN_RATE_LIMIT,
      windowSeconds: SIGN_IN_WINDOW_SECONDS,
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
        {
          status: 503,
          headers: {
            "Cache-Control": NO_STORE_CACHE_CONTROL,
          },
        }
      );
    }

    if (!rateLimit.allowed) {
      deps.logSecurityEvent({
        component: "auth",
        actorId,
        event: "auth.sign_in.rate_limited",
        outcome: "denied",
        requestId,
        details: { retryAfterSeconds: rateLimit.retryAfterSeconds },
      });

      return NextResponse.json(
        {
          error: {
            code: "RATE_LIMITED",
            message:
              "Terlalu banyak percobaan login. Silakan coba lagi beberapa saat.",
          },
        },
        {
          status: 429,
          headers: {
            "Cache-Control": NO_STORE_CACHE_CONTROL,
            "Retry-After": String(rateLimit.retryAfterSeconds),
          },
        }
      );
    }

    let rawBody: unknown;

    try {
      rawBody = await request.json();
    } catch {
      deps.logSecurityEvent({
        component: "auth",
        actorId,
        event: "auth.sign_in.failed",
        outcome: "denied",
        requestId,
      });

      return buildInvalidCredentialsResponse();
    }

    const parsed = loginSchema.safeParse(rawBody);

    if (!parsed.success) {
      deps.logSecurityEvent({
        component: "auth",
        actorId,
        event: "auth.sign_in.failed",
        outcome: "denied",
        requestId,
      });

      return buildInvalidCredentialsResponse();
    }

    const sanitizedPayload: {
      email: string;
      password: string;
      callbackURL?: string;
      rememberMe?: boolean;
    } = {
      email: parsed.data.email,
      password: parsed.data.password,
    };

    if (parsed.data.callbackURL !== undefined) {
      sanitizedPayload.callbackURL = parsed.data.callbackURL;
    }

    if (parsed.data.rememberMe !== undefined) {
      sanitizedPayload.rememberMe = parsed.data.rememberMe;
    }

    const forwardedHeaders = new Headers(request.headers);

    forwardedHeaders.delete("content-length");
    forwardedHeaders.set("content-type", "application/json");

    const forwardedRequest = new Request(request.url, {
      method: request.method,
      headers: forwardedHeaders,
      body: JSON.stringify(sanitizedPayload),
    });

    const response = await deps.authHandler.POST(forwardedRequest);
    const emailHash = deps.hashIdentifier(sanitizedPayload.email);

    if (!response.ok) {
      deps.logSecurityEvent({
        component: "auth",
        actorId,
        event: "auth.sign_in.failed",
        outcome: "denied",
        requestId,
        details: {
          emailHash,
          status: response.status,
        },
      });

      return buildInvalidCredentialsResponse();
    }

    deps.logSecurityEvent({
      component: "auth",
      actorId,
      event: "auth.sign_in.succeeded",
      outcome: "success",
      requestId,
      details: {
        emailHash,
        status: response.status,
      },
    });

    return withNoStoreHeader(response);
  };

  const handleSignOut = async (request: Request) => {
    const requestId = randomUUID();
    const actorId = `ip:${deps.hashIdentifier(deps.getClientIp(request.headers))}`;
    const response = await deps.authHandler.POST(request);

    deps.logSecurityEvent({
      component: "auth",
      actorId,
      event: response.ok ? "auth.sign_out.succeeded" : "auth.sign_out.failed",
      outcome: response.ok ? "success" : "denied",
      requestId,
      details: {
        status: response.status,
      },
    });

    return withNoStoreHeader(response);
  };

  const GET = async (request: Request) =>
    withNoStoreHeader(await deps.authHandler.GET(request));

  const POST = async (request: Request) => {
    const { pathname } = new URL(request.url);

    if (pathname === SIGN_UP_PATH) {
      return await handleSignUpEmail(request);
    }

    if (pathname === SIGN_IN_PATH) {
      return await handleSignInEmail(request);
    }

    if (pathname === SIGN_OUT_PATH) {
      return await handleSignOut(request);
    }

    return withNoStoreHeader(await deps.authHandler.POST(request));
  };

  return { GET, POST };
};
