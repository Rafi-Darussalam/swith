import type { z } from "zod";

interface StandardErrorResponse {
  error?: {
    code?: unknown;
    message?: unknown;
    details?: unknown;
  };
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(options: {
    status: number;
    code: string;
    message: string;
    details?: unknown;
  }) {
    super(options.message);
    this.name = "ApiClientError";
    this.status = options.status;
    this.code = options.code;
    this.details = options.details;
  }
}

const NON_RETRYABLE_STATUS_CODES = new Set([400, 401, 403, 404, 409, 422, 429]);

export const isRetryableApiError = (error: unknown): boolean => {
  if (error instanceof ApiClientError) {
    if (NON_RETRYABLE_STATUS_CODES.has(error.status)) {
      return false;
    }

    if (error.status >= 400 && error.status < 500) {
      return false;
    }
  }

  return true;
};

const parseErrorBody = async (
  response: Response,
  fallbackMessage: string,
): Promise<{ code: string; message: string; details?: unknown }> => {
  try {
    const json: unknown = await response.json();

    if (typeof json === "object" && json !== null && "error" in json) {
      const errorObj = (json as StandardErrorResponse).error;

      if (typeof errorObj === "object" && errorObj !== null) {
        return {
          code: typeof errorObj.code === "string" ? errorObj.code : "API_ERROR",
          message:
            typeof errorObj.message === "string"
              ? errorObj.message
              : fallbackMessage,
          details: errorObj.details,
        };
      }
    }
  } catch {
    // Ignore non-JSON error bodies and fall back to generic message.
  }

  return {
    code: "API_ERROR",
    message: fallbackMessage,
  };
};

export const toApiClientError = async (
  response: Response,
): Promise<ApiClientError> => {
  const parsedError = await parseErrorBody(
    response,
    "Permintaan gagal diproses.",
  );

  return new ApiClientError({
    status: response.status,
    code: parsedError.code,
    message: parsedError.message,
    details: parsedError.details,
  });
};

export interface FetchJsonOptions {
  signal?: AbortSignal;
  cache?: RequestCache;
  fallbackErrorMessage?: string;
  invalidFormatMessage?: string;
}

export const fetchJson = async <T>(
  url: string,
  schema: z.ZodType<T>,
  options: FetchJsonOptions = {},
): Promise<T> => {
  const {
    signal,
    cache,
    fallbackErrorMessage = "Gagal memuat data dari server.",
    invalidFormatMessage = "Format data dari server tidak sesuai.",
  } = options;

  const response = await fetch(url, {
    credentials: "same-origin",
    cache,
    signal,
  });

  if (!response.ok) {
    const parsedError = await parseErrorBody(response, fallbackErrorMessage);

    throw new ApiClientError({
      status: response.status,
      code: parsedError.code,
      message: parsedError.message,
      details: parsedError.details,
    });
  }

  const payload: unknown = await response.json();
  const parsed = schema.safeParse(payload);

  if (!parsed.success) {
    throw new ApiClientError({
      status: 502,
      code: "INVALID_RESPONSE",
      message: invalidFormatMessage,
    });
  }

  return parsed.data;
};
