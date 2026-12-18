import type { NextRequest } from "next/server";

import {
  parseRefundWebhookPayload,
  verifyRefundCallbackToken,
} from "@/modules/order/payment-gateway";
import { processRefundWebhook } from "@/modules/order/webhook-service";

import { handleWebhookPost } from "../webhook-route-helper";

export const POST = async (request: NextRequest) =>
  await handleWebhookPost(request, {
    componentEventPrefix: "refund_webhook",
    verifyToken: (token) => verifyRefundCallbackToken(token),
    parsePayload: (rawJson) => parseRefundWebhookPayload(rawJson),
    processPayload: async ({ rawBody, payload, requestId }) =>
      await processRefundWebhook({ rawBody, payload }, { requestId }),
  });
