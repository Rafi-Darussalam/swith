import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { OrderDomainError } from "@/features/order/create-order";
import { verifyPaymentWebhookSignature } from "@/features/order/payment-gateway";
import {
  paymentWebhookPayloadSchema,
  processPaymentWebhook,
} from "@/features/order/process-payment-webhook";

export const POST = async (request: NextRequest) => {
  const rawBody = await request.text();
  const signature = request.headers.get("x-webhook-signature");

  if (!verifyPaymentWebhookSignature({ rawBody, signature })) {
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

  const parsed = paymentWebhookPayloadSchema.safeParse(parsedJson);

  if (!parsed.success) {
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
    const result = await processPaymentWebhook({
      rawBody,
      payload: parsed.data,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    if (error instanceof OrderDomainError) {
      return NextResponse.json(
        {
          error: {
            code: error.code,
            message: error.message,
            details: error.details,
          },
        },
        { status: error.httpStatus },
      );
    }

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
