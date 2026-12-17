"use client";

export class ApiClientError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

export const toApiClientError = async (response: Response) => {
  let code = "INTERNAL_ERROR";
  let message = "Permintaan gagal diproses.";

  try {
    const payload: unknown = await response.json();

    if (isRecord(payload) && isRecord(payload.error)) {
      if (typeof payload.error.code === "string") {
        code = payload.error.code;
      }

      if (typeof payload.error.message === "string") {
        message = payload.error.message;
      }
    }
  } catch {
    // Keep the safe fallback when the response body is not valid JSON.
  }

  return new ApiClientError(message, response.status, code);
};
