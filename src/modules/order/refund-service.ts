import type { PaymentGatewayAdapter } from "./payment-gateway";

export interface ExecuteRefundInput {
  orderId: string;
  orderCode: string;
  amount: number;
  currency: string;
  referenceId: string;
  idempotencyKey: string;
  triggerSource:
    | "manual_confirm"
    | "auto_confirm"
    | "admin_dispute_release"
    | "admin_dispute_refund"
    | "late_payment_refund";
  paymentTransaction: {
    paymentId: string | null;
    paymentSessionId: string | null;
    paymentRequestId: string | null;
    providerReferenceId: string | null;
  } | null;
}

export interface ExecuteRefundResult {
  status: "succeeded" | "processing" | "failed" | "manual_review";
  providerReferenceId: string | null;
  referenceId: string;
  errorCode: string | null;
}

export const executeRefundWithGateway = async (
  input: ExecuteRefundInput,
  gateway: PaymentGatewayAdapter,
): Promise<ExecuteRefundResult> => {
  const tx = input.paymentTransaction;
  const resolvedPaymentId =
    gateway.provider === "sandbox"
      ? (tx?.paymentId ??
        tx?.providerReferenceId ??
        `sbx_py_${input.orderCode}`)
      : (tx?.paymentId ?? "");

  if (resolvedPaymentId.trim().length === 0) {
    return {
      status: "manual_review",
      providerReferenceId: null,
      referenceId: input.referenceId,
      errorCode: "MISSING_PROVIDER_PAYMENT_ID",
    };
  }

  const result = await gateway.createRefund({
    orderId: input.orderId,
    orderCode: input.orderCode,
    referenceId: input.referenceId,
    paymentId: resolvedPaymentId,
    paymentSessionId: tx?.paymentSessionId ?? null,
    paymentRequestId: tx?.paymentRequestId ?? null,
    amount: input.amount,
    currency: input.currency,
    reason:
      input.triggerSource === "late_payment_refund"
        ? "CANCELLATION"
        : "REQUESTED_BY_CUSTOMER",
    idempotencyKey: input.idempotencyKey,
  });

  return {
    status: result.status,
    providerReferenceId: result.providerReferenceId,
    referenceId: input.referenceId,
    errorCode: result.errorCode ?? null,
  };
};
