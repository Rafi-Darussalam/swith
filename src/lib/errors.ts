import { NextResponse } from "next/server";

import { logError } from "@/lib/logger";

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHENTICATED"
  | "INVALID_CREDENTIALS"
  | "FORBIDDEN"
  | "PROFILE_INCOMPLETE"
  | "SUPPLIER_UNVERIFIED"
  | "INVALID_ORIGIN"
  | "INVALID_PASSWORD"
  | "NOT_FOUND"
  | "ALREADY_DECIDED"
  | "PENDING_SUBMISSION_EXISTS"
  | "PRICE_CHANGED"
  | "STALE_VERSION"
  | "STOCK_INSUFFICIENT"
  | "INVALID_STATE_TRANSITION"
  | "NO_CHANGES"
  | "QUOTA_EXCEEDED"
  | "COOLDOWN_ACTIVE"
  | "FIELD_LOCKED"
  | "RATE_LIMITED"
  | "INTERNAL_ERROR";

export interface ActionErrorPayload {
  code: ErrorCode;
  message: string;
  fieldErrors?: Record<string, string[]>;
  details?: Record<string, unknown>;
  retryAfterSeconds?: number;
}

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: ActionErrorPayload };

export interface DomainErrorOptions {
  code: ErrorCode;
  httpStatus: number;
  safeMessage: string;
  fieldErrors?: Record<string, string[]>;
  details?: Record<string, unknown>;
  retryAfterSeconds?: number;
}

export class DomainError extends Error {
  readonly code: ErrorCode;
  readonly httpStatus: number;
  readonly safeMessage: string;
  readonly fieldErrors?: Record<string, string[]>;
  readonly details?: Record<string, unknown>;
  readonly retryAfterSeconds?: number;

  constructor(options: DomainErrorOptions) {
    super(options.safeMessage);
    this.name = "DomainError";
    this.code = options.code;
    this.httpStatus = options.httpStatus;
    this.safeMessage = options.safeMessage;
    this.fieldErrors = options.fieldErrors;
    this.details = options.details;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

export const toActionResultError = (
  error: unknown,
  context: string
): ActionResult<never> => {
  if (error instanceof DomainError) {
    return {
      ok: false,
      error: {
        code: error.code,
        message: error.safeMessage,
        ...(error.fieldErrors ? { fieldErrors: error.fieldErrors } : {}),
        ...(error.details ? { details: error.details } : {}),
        ...(error.retryAfterSeconds === undefined
          ? {}
          : { retryAfterSeconds: error.retryAfterSeconds }),
      },
    };
  }

  logError(context, {
    errName: error instanceof Error ? error.name : "UnknownError",
    errMessage: error instanceof Error ? error.message : String(error),
  });

  return {
    ok: false,
    error: {
      code: "INTERNAL_ERROR",
      message: "Terjadi kesalahan pada server. Silakan coba lagi.",
    },
  };
};

export const toHttpErrorResponse = (
  error: unknown,
  context: string,
  extraHeaders?: Record<string, string>
): NextResponse => {
  if (error instanceof DomainError) {
    const headers: Record<string, string> = {
      "Cache-Control": "no-store, private",
      ...extraHeaders,
    };

    if (error.retryAfterSeconds !== undefined) {
      headers["Retry-After"] = String(Math.max(1, Math.ceil(error.retryAfterSeconds)));
    }

    return NextResponse.json(
      {
        error: {
          code: error.code,
          message: error.safeMessage,
          ...(error.fieldErrors ? { fieldErrors: error.fieldErrors } : {}),
          ...(error.details ? { details: error.details } : {}),
        },
      },
      { status: error.httpStatus, headers }
    );
  }

  logError(context, {
    errName: error instanceof Error ? error.name : "UnknownError",
    errMessage: error instanceof Error ? error.message : String(error),
  });

  return NextResponse.json(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "Terjadi kesalahan pada server. Silakan coba lagi.",
      },
    },
    {
      status: 500,
      headers: {
        "Cache-Control": "no-store, private",
        ...extraHeaders,
      },
    }
  );
};
