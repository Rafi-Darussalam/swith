import { createHash } from "node:crypto";

export type GatewaySettlementStatus = "succeeded" | "processing" | "failed";

export interface ExecuteSettlementInput {
  orderId: string;
  orderCode: string;
  amount: number;
  idempotencyKey: string;
}

export interface ExecuteSettlementOutput {
  status: GatewaySettlementStatus;
  providerReferenceId: string | null;
  errorCode?: string;
}

export interface PaymentGatewayAdapter {
  executePayout: (
    input: ExecuteSettlementInput,
  ) => Promise<ExecuteSettlementOutput>;
  executeRefund: (
    input: ExecuteSettlementInput,
  ) => Promise<ExecuteSettlementOutput>;
}

const REFERENCE_HASH_LENGTH = 16;

const buildSandboxReferenceId = (
  prefix: "sbx-payout" | "sbx-refund",
  idempotencyKey: string,
) => {
  const digest = createHash("sha256")
    .update(idempotencyKey)
    .digest("hex")
    .slice(0, REFERENCE_HASH_LENGTH);

  return `${prefix}-${digest}`;
};

export const createSandboxPaymentGatewayAdapter =
  (): PaymentGatewayAdapter => ({
    executePayout: async (input) =>
      await Promise.resolve({
        status: "succeeded",
        providerReferenceId: buildSandboxReferenceId(
          "sbx-payout",
          input.idempotencyKey,
        ),
      }),

    executeRefund: async (input) =>
      await Promise.resolve({
        status: "succeeded",
        providerReferenceId: buildSandboxReferenceId(
          "sbx-refund",
          input.idempotencyKey,
        ),
      }),
  });
