import { randomUUID } from "node:crypto";

import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { DomainError } from "@/lib/errors";
import { logSecurityEvent } from "@/lib/logger";

export const handleWebhookPost = async <TPayload>(
  request: NextRequest,
  params: {
    componentEventPrefix: string;
    verifyToken: (token: string | null) => boolean;
    parsePayload: (rawJson: unknown) => TPayload | null;
    processPayload: (args: {
      rawBody: string;
      payload: TPayload;
      requestId: string;
    }) => Promise<{ ok: true; idempotent: boolean }>;
  },
) => {
  const requestId = randomUUID();
  const callbackToken = request.headers.get("x-callback-token");

  if (!params.verifyToken(callbackToken)) {
    logSecurityEvent({
      component: "webhook",
      actorId: "anonymous",
      event: `${params.componentEventPrefix}.invalid_callback_token`,
      outcome: "denied",
      requestId,
    });

    return NextResponse.json(
      {
        error: {
          code: "UNAUTHENTICATED",
          message: "Callback token webhook tidak valid.",
        },
      },
      { status: 401 },
    );
  }

  const rawBody = await request.text();
  let parsedJson: unknown;

  try {
    parsedJson = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Payload JSON webhook tidak valid.",
        },
      },
      { status: 400 },
    );
  }

  const normalizedPayload = params.parsePayload(parsedJson);

  if (normalizedPayload === null) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Struktur payload webhook tidak valid.",
        },
      },
      { status: 400 },
    );
  }

  try {
    const result = await params.processPayload({
      rawBody,
      payload: normalizedPayload,
      requestId,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    if (error instanceof DomainError) {
      return NextResponse.json(
        {
          error: {
            code: error.code,
            message: error.safeMessage,
            ...(error.details !== undefined ? { details: error.details } : {}),
          },
        },
        { status: error.httpStatus },
      );
    }

    logSecurityEvent({
      component: "webhook",
      actorId: "system",
      event: `${params.componentEventPrefix}.internal_error`,
      outcome: "error",
      requestId,
      details: {
        errorName: error instanceof Error ? error.name : "UnknownError",
      },
    });

    return NextResponse.json(
      {
        error: {
          code: "INTERNAL_ERROR",
          message: "Terjadi kesalahan pada server.",
        },
      },
      { status: 500 },
    );
  }
};
