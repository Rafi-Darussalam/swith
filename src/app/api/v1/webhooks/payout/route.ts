import type { NextRequest } from "next/server";

import {
  parsePayoutWebhookPayload,
  verifyPayoutCallbackToken,
} from "@/modules/order/payment-gateway";
import { processPayoutWebhook } from "@/modules/order/webhook-service";

import { handleWebhookPost } from "../webhook-route-helper";

export const POST = async (request: NextRequest) =>
  await handleWebhookPost(request, {
    componentEventPrefix: "payout_webhook",
    verifyToken: (token) => verifyPayoutCallbackToken(token),
    parsePayload: (rawJson) => parsePayoutWebhookPayload(rawJson),
    processPayload: async ({ rawBody, payload, requestId }) =>
      await processPayoutWebhook({ rawBody, payload }, { requestId }),
  });
