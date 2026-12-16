import { createHmac, timingSafeEqual } from "node:crypto";

export interface CreatePaymentSessionInput {
  orderId: string;
  orderCode: string;
  amount: number;
  idempotencyKey: string;
}

export interface CreatePaymentSessionOutput {
  provider: string;
  providerReferenceId: string;
  checkoutUrl: string;
}

export const createSandboxPaymentSession = (
  input: CreatePaymentSessionInput,
): CreatePaymentSessionOutput => {
  const baseUrl =
    process.env.APP_URL ??
    process.env.BETTER_AUTH_URL ??
    "http://localhost:3000";
  const providerReferenceId = `sbx_${input.orderCode}_${input.orderId.slice(0, 8)}`;
  const checkoutUrl = `${baseUrl.replace(/\/$/u, "")}/orders/${input.orderId}/sandbox-checkout?ref=${encodeURIComponent(providerReferenceId)}`;

  return {
    provider: "sandbox",
    providerReferenceId,
    checkoutUrl,
  };
};

export const verifyPaymentWebhookSignature = (params: {
  rawBody: string;
  signature: string | null;
}) => {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET;

  if (
    secret === undefined ||
    secret === "" ||
    params.signature === null ||
    params.signature === ""
  ) {
    return false;
  }

  const expectedHex = createHmac("sha256", secret)
    .update(params.rawBody, "utf8")
    .digest("hex");

  const expectedBuffer = Buffer.from(expectedHex, "utf8");
  const actualBuffer = Buffer.from(params.signature, "utf8");

  if (expectedBuffer.length !== actualBuffer.length) {
    return false;
  }

  return timingSafeEqual(expectedBuffer, actualBuffer);
};

export interface TriggerPayoutInput {
  orderId: string;
  orderCode: string;
  amount: number;
  idempotencyKey: string;
}

export interface TriggerPayoutOutput {
  status: "succeeded" | "processing" | "failed";
  providerReferenceId: string;
  errorCode?: string;
}

export const triggerSandboxPayout = (
  input: TriggerPayoutInput,
): TriggerPayoutOutput => ({
  status: "succeeded",
  providerReferenceId: `sbx_payout_${input.orderCode}_${input.orderId.slice(0, 8)}`,
});

export const triggerSandboxRefund = (
  input: TriggerPayoutInput,
): TriggerPayoutOutput => ({
  status: "succeeded",
  providerReferenceId: `sbx_refund_${input.orderCode}_${input.orderId.slice(0, 8)}`,
});
