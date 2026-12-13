export type DomainErrorCode =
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

export type ErrorDetailValue = string | number | boolean | null;

export interface ActionErrorPayload {
  code: DomainErrorCode;
  message: string;
  fieldErrors?: Record<string, string[]>;
  details?: Record<string, ErrorDetailValue>;
  retryAfterSeconds?: number;
}

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: ActionErrorPayload };

export interface DomainErrorOptions {
  code: DomainErrorCode;
  httpStatus: number;
  safeMessage: string;
  fieldErrors?: Record<string, string[]>;
  details?: Record<string, ErrorDetailValue>;
  retryAfterSeconds?: number;
}

export class DomainError extends Error {
  readonly code: DomainErrorCode;
  readonly httpStatus: number;
  readonly safeMessage: string;
  readonly fieldErrors?: Record<string, string[]>;
  readonly details?: Record<string, ErrorDetailValue>;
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

export const toActionError = (error: DomainError): ActionErrorPayload => {
  const payload: ActionErrorPayload = {
    code: error.code,
    message: error.safeMessage,
  };

  if (error.fieldErrors !== undefined) {
    payload.fieldErrors = error.fieldErrors;
  }

  if (error.details !== undefined) {
    payload.details = error.details;
  }

  if (error.retryAfterSeconds !== undefined) {
    payload.retryAfterSeconds = error.retryAfterSeconds;
  }

  return payload;
};
