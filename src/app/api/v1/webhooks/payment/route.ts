import type { NextRequest } from "next/server";

import { resolvePaymentAdapterName } from "@/modules/order/payment-config";
import {
  parsePaymentWebhookPayload,
  verifyPaymentCallbackToken,
} from "@/modules/order/payment-gateway";
import { processPaymentWebhook } from "@/modules/order/webhook-service";

import { handleWebhookPost } from "../webhook-route-helper";

export const POST = async (request: NextRequest) =>
  await handleWebhookPost(request, {
    componentEventPrefix: "payment_webhook",
    verifyToken: (token) => verifyPaymentCallbackToken(token),
    parsePayload: (rawJson) =>
      parsePaymentWebhookPayload(rawJson, resolvePaymentAdapterName()),
    processPayload: async ({ rawBody, payload, requestId }) =>
      await processPaymentWebhook({ rawBody, payload }, { requestId }),
  });
