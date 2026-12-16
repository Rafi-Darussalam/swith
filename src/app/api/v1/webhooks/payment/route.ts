import { randomUUID } from "node:crypto";

import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { DomainError } from "@/lib/errors";
import { logSecurityEvent } from "@/lib/logger";
import {
  parsePaymentWebhookPayload,
  verifyPaymentWebhookSignature,
} from "@/modules/order/payment-gateway";
import { processPaymentWebhook } from "@/modules/order/webhook-service";

export const POST = async (request: NextRequest) => {
  const requestId = randomUUID();
  const rawBody = await request.text();
  const signature =
    request.headers.get("x-webhook-signature") ??
    request.headers.get("signature");

  if (!verifyPaymentWebhookSignature({ rawBody, signature })) {
    logSecurityEvent({
      component: "webhook",
      actorId: "anonymous",
      event: "payment_webhook.invalid_signature",
      outcome: "denied",
      requestId,
    });

    return NextResponse.json(
      {
        error: {
          code: "UNAUTHENTICATED",
          message: "Signature webhook tidak valid.",
        },
      },
      { status: 401 },
    );
  }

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

  const normalizedPayload = parsePaymentWebhookPayload(parsedJson);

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
    const result = await processPaymentWebhook(
      {
        rawBody,
        payload: normalizedPayload,
      },
      { requestId },
    );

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
      event: "payment_webhook.internal_error",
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
