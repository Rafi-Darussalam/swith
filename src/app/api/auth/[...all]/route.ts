import { toNextJsHandler } from "better-auth/next-js";
import { NextResponse } from "next/server";

import { signInSchema, signUpSchema } from "@/features/auth/schemas";
import { auth } from "@/lib/auth";
import { PRIVATE_NO_STORE_HEADERS, RATE_LIMITS } from "@/lib/constants";
import { DomainError, toHttpErrorResponse } from "@/lib/errors";
import { hashEmailForLog, logInfo, logWarn } from "@/lib/logger";
import {
  assertNotRateLimited,
  assertRateLimit,
  extractClientIpHash,
} from "@/lib/rate-limit";

const baseHandler = toNextJsHandler(auth);

const parseJsonBody = async (request: Request): Promise<unknown> => {
  try {
    return await request.json();
  } catch {
    throw new DomainError({
      code: "VALIDATION_ERROR",
      httpStatus: 400,
      safeMessage: "Format permintaan tidak valid.",
    });
  }
};

const cloneJsonPostRequest = (
  original: Request,
  payload: Record<string, unknown>
): Request => {
  const clonedHeaders = new Headers(original.headers);
  clonedHeaders.set("content-type", "application/json");
  clonedHeaders.delete("content-length");

  return new Request(original.url, {
    method: "POST",
    headers: clonedHeaders,
    body: JSON.stringify(payload),
  });
};

export const GET = async (request: Request): Promise<Response> => {
  const response = await baseHandler.GET(request);
  response.headers.set("Cache-Control", "no-store, private");
  return response;
};

export const POST = async (request: Request): Promise<Response> => {
  const { pathname } = new URL(request.url);

  try {
    if (pathname.endsWith("/api/auth/sign-up/email")) {
      const ipHash = extractClientIpHash(request.headers);
      await assertRateLimit({
        bucketKey: `auth:signup:${ipHash}`,
        limit: RATE_LIMITS.signUp.limit,
        windowSeconds: RATE_LIMITS.signUp.windowSeconds,
      });

      const body = await parseJsonBody(request);
      const parsed = signUpSchema.safeParse(body);
      if (!parsed.success) {
        logWarn("auth.signup_rejected", { ipHash });
        const fieldErrors: Record<string, string[]> = {};
        for (const issue of parsed.error.issues) {
          const key = issue.path.length > 0 ? issue.path.join(".") : "_form";
          const current = fieldErrors[key];
          if (current) {
            current.push(issue.message);
          } else {
            fieldErrors[key] = [issue.message];
          }
        }
        throw new DomainError({
          code: "VALIDATION_ERROR",
          httpStatus: 400,
          safeMessage: "Data pendaftaran tidak valid.",
          fieldErrors,
        });
      }

      const derivedName =
        parsed.data.name ?? parsed.data.email.split("@")[0] ?? "Pengguna";

      const forwarded = cloneJsonPostRequest(request, {
        email: parsed.data.email,
        password: parsed.data.password,
        name: derivedName,
        role: parsed.data.role,
      });

      const response = await baseHandler.POST(forwarded);
      response.headers.set("Cache-Control", "no-store, private");
      if (response.ok) {
        logInfo("auth.signup_succeeded", {
          ipHash,
          role: parsed.data.role,
          emailHash: hashEmailForLog(parsed.data.email),
        });
      } else {
        logWarn("auth.signup_failed", {
          ipHash,
          status: response.status,
          emailHash: hashEmailForLog(parsed.data.email),
        });
      }
      return response;
    }

    if (pathname.endsWith("/api/auth/sign-in/email")) {
      const ipHash = extractClientIpHash(request.headers);
      const signInBucketKey = `auth:signin:${ipHash}`;

      // SR-001: block before auth check if failed-attempt limit is already reached.
      await assertNotRateLimited(signInBucketKey, RATE_LIMITS.signIn.limit);

      const body = await parseJsonBody(request);
      const parsed = signInSchema.safeParse(body);
      if (!parsed.success) {
        await assertRateLimit({
          bucketKey: signInBucketKey,
          limit: RATE_LIMITS.signIn.limit,
          windowSeconds: RATE_LIMITS.signIn.windowSeconds,
        });
        logWarn("auth.signin_failed", { ipHash, reason: "invalid_input" });
        throw new DomainError({
          code: "INVALID_CREDENTIALS",
          httpStatus: 401,
          safeMessage: "Email atau kata sandi salah.",
        });
      }

      const forwarded = cloneJsonPostRequest(request, {
        email: parsed.data.email,
        password: parsed.data.password,
      });

      const response = await baseHandler.POST(forwarded);
      if (response.status >= 400 && response.status < 500) {
        await assertRateLimit({
          bucketKey: signInBucketKey,
          limit: RATE_LIMITS.signIn.limit,
          windowSeconds: RATE_LIMITS.signIn.windowSeconds,
        });

        // SR-005 / SR-008: identical error response for unknown email & wrong password; log only truncated email hash.
        logWarn("auth.signin_failed", {
          emailHash: hashEmailForLog(parsed.data.email),
          ipHash,
        });
        return NextResponse.json(
          {
            error: {
              code: "INVALID_CREDENTIALS",
              message: "Email atau kata sandi salah.",
            },
          },
          { status: 401, headers: PRIVATE_NO_STORE_HEADERS }
        );
      }

      if (response.ok) {
        logInfo("auth.signin_succeeded", {
          emailHash: hashEmailForLog(parsed.data.email),
          ipHash,
        });
      }
      response.headers.set("Cache-Control", "no-store, private");
      return response;
    }

    const response = await baseHandler.POST(request);
    if (pathname.endsWith("/api/auth/sign-out") && response.ok) {
      logInfo("auth.signout_succeeded", {
        ipHash: extractClientIpHash(request.headers),
      });
    }
    response.headers.set("Cache-Control", "no-store, private");
    return response;
  } catch (error) {
    return toHttpErrorResponse(error, "api.auth.post");
  }
};
