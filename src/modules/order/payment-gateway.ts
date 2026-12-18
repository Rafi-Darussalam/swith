import { createHash, timingSafeEqual } from "node:crypto";

import { z } from "zod";

import type {
  NormalizedPaymentWebhook,
  NormalizedPayoutWebhook,
  NormalizedRefundWebhook,
} from "./order-schema";
import {
  sandboxWebhookPayloadSchema,
  xenditPaymentWebhookSchema,
  xenditPayoutWebhookSchema,
  xenditRefundWebhookSchema,
} from "./order-schema";
import {
  DEFAULT_XENDIT_BASE_URL,
  resolvePaymentAdapterName,
  resolveXenditConfig,
} from "./payment-config";
import type { PaymentProviderName } from "./payment-config";

export type { PaymentProviderName };

export type SettlementExecutionModeValue = "provider" | "simulation";

export interface CheckoutCustomerInfo {
  referenceId: string;
  name: string;
  email?: string;
  phoneNumber?: string;
}

export interface CreateCheckoutSessionInput {
  orderId: string;
  orderCode: string;
  referenceId: string;
  listingTitle: string;
  amount: number;
  currency?: string;
  idempotencyKey: string;
  successReturnUrl: string;
  cancelReturnUrl: string;
  customer?: CheckoutCustomerInfo;
}

export interface CreateCheckoutSessionOutput {
  provider: PaymentProviderName;
  referenceId: string;
  paymentSessionId: string;
  paymentRequestId: string | null;
  paymentId: string | null;
  paymentLinkUrl: string;
  providerReferenceId: string;
  checkoutUrl: string;
}

export interface GetPaymentStatusInput {
  provider: PaymentProviderName;
  referenceId?: string | null;
  paymentSessionId?: string | null;
  paymentRequestId?: string | null;
  providerReferenceId: string;
  orderCode: string;
  expectedAmount: number;
  expectedCurrency?: string;
}

export interface GetPaymentStatusOutput {
  verified: boolean;
  status: "paid" | "pending" | "failed" | "expired" | "unknown";
  referenceId?: string | null;
  paymentSessionId?: string | null;
  paymentRequestId?: string | null;
  paymentId?: string | null;
  amount?: number;
  currency?: string;
  errorCode?: string;
}

export interface CreateRefundInput {
  orderId: string;
  orderCode: string;
  referenceId: string;
  paymentId: string;
  paymentSessionId?: string | null;
  paymentRequestId?: string | null;
  amount?: number;
  currency?: string;
  reason?:
    | "DUPLICATE"
    | "FRAUDULENT"
    | "REQUESTED_BY_CUSTOMER"
    | "CANCELLATION"
    | "OTHERS";
  idempotencyKey: string;
}

export interface CreateRefundOutput {
  status: "succeeded" | "processing" | "failed" | "manual_review";
  refundId: string | null;
  providerReferenceId: string | null;
  errorCode?: string;
}

export interface GetRefundStatusInput {
  refundId: string;
  referenceId?: string;
}

export interface GetRefundStatusOutput {
  status: "succeeded" | "processing" | "failed" | "manual_review";
  refundId: string;
  referenceId?: string | null;
  paymentId?: string | null;
  amount?: number;
  currency?: string;
  errorCode?: string;
}

export interface PayoutRecipientAccount {
  accountHolderName: string;
  channelCode: string;
  accountNumber: string;
  country: string;
  currency: string;
}

export interface CreatePayoutInput {
  orderId: string;
  orderCode: string;
  referenceId: string;
  amount: number;
  currency?: string;
  idempotencyKey: string;
  description?: string;
  recipient: PayoutRecipientAccount;
}

export interface CreatePayoutOutput {
  status:
    | "succeeded"
    | "processing"
    | "pending_compliance"
    | "failed"
    | "rejected"
    | "reversed";
  payoutId: string | null;
  providerReferenceId: string | null;
  errorCode?: string;
}

export interface GetPayoutStatusInput {
  payoutId: string;
  referenceId?: string;
}

export interface GetPayoutStatusOutput {
  status:
    | "succeeded"
    | "processing"
    | "pending_compliance"
    | "failed"
    | "rejected"
    | "reversed";
  payoutId: string;
  referenceId?: string | null;
  errorCode?: string;
}

export interface PaymentGatewayAdapter {
  readonly provider: PaymentProviderName;
  createCheckoutSession: (
    input: CreateCheckoutSessionInput,
  ) => Promise<CreateCheckoutSessionOutput>;
  getPaymentStatus: (
    input: GetPaymentStatusInput,
  ) => Promise<GetPaymentStatusOutput>;
  createRefund: (input: CreateRefundInput) => Promise<CreateRefundOutput>;
  getRefundStatus: (
    input: GetRefundStatusInput,
  ) => Promise<GetRefundStatusOutput>;
  createPayout: (input: CreatePayoutInput) => Promise<CreatePayoutOutput>;
  getPayoutStatus: (
    input: GetPayoutStatusInput,
  ) => Promise<GetPayoutStatusOutput>;
}

const DEFAULT_APP_URL = "http://localhost:3000";
const PROVIDER_FETCH_TIMEOUT_MS = 10_000;
const XENDIT_PAYMENTS_API_VERSION = "2024-11-11";
const XENDIT_PAYOUTS_API_VERSION = "2025-09-01";

const xenditSessionResponseSchema = z.object({
  payment_session_id: z.string().trim().min(1),
  reference_id: z.string().trim().min(1),
  status: z.string().trim().min(1),
  currency: z.string().trim().min(1),
  amount: z.coerce.number().int().min(1),
  mode: z.string().trim().optional(),
  payment_link_url: z.string().trim().url().nullable().optional(),
  payment_request_id: z.string().trim().min(1).nullable().optional(),
  payment_id: z.string().trim().min(1).nullable().optional(),
});

const xenditPaymentRequestResponseSchema = z.object({
  id: z.string().trim().min(1),
  reference_id: z.string().trim().min(1),
  status: z.string().trim().min(1),
  currency: z.string().trim().min(1),
  request_amount: z.coerce.number().int().min(1).optional(),
  captured_amount: z.coerce.number().int().min(0).optional(),
  amount: z.coerce.number().int().min(1).optional(),
  payment_id: z.string().trim().min(1).nullable().optional(),
});

const xenditRefundResponseSchema = z.object({
  id: z.string().trim().min(1),
  reference_id: z.string().trim().min(1),
  payment_id: z.string().trim().min(1).nullable().optional(),
  payment_request_id: z.string().trim().min(1).nullable().optional(),
  status: z.string().trim().min(1),
  amount: z.coerce.number().int().min(1),
  currency: z.string().trim().min(1),
  failure_code: z.string().trim().nullable().optional(),
});

const xenditPayoutResponseSchema = z.object({
  id: z.string().trim().min(1),
  reference_id: z.string().trim().min(1),
  status: z.string().trim().min(1),
  failure_code: z.string().trim().nullable().optional(),
});

const xenditErrorPayloadSchema = z.object({
  error_code: z.string().trim().optional(),
  code: z.string().trim().optional(),
  message: z.string().trim().optional(),
});

export const resolveAppBaseUrl = () => {
  const raw =
    process.env.APP_URL ?? process.env.BETTER_AUTH_URL ?? DEFAULT_APP_URL;

  return raw.replace(/\/$/u, "");
};

const sha256Buffer = (value: string) =>
  createHash("sha256").update(value, "utf8").digest();

export const verifyXenditCallbackToken = (params: {
  token: string | null;
  expectedToken?: string;
}) => {
  const expected = (params.expectedToken ?? "").trim();
  const actual = (params.token ?? "").trim();

  if (expected.length === 0 || actual.length === 0) {
    return false;
  }

  return timingSafeEqual(sha256Buffer(expected), sha256Buffer(actual));
};

export const verifyPaymentCallbackToken = (
  token: string | null,
  expectedToken?: string,
) =>
  verifyXenditCallbackToken({
    token,
    expectedToken: expectedToken ?? process.env.XENDIT_WEBHOOK_TOKEN_PAYMENT,
  });

export const verifyRefundCallbackToken = (
  token: string | null,
  expectedToken?: string,
) =>
  verifyXenditCallbackToken({
    token,
    expectedToken: expectedToken ?? process.env.XENDIT_WEBHOOK_TOKEN_REFUND,
  });

export const verifyPayoutCallbackToken = (
  token: string | null,
  expectedToken?: string,
) =>
  verifyXenditCallbackToken({
    token,
    expectedToken: expectedToken ?? process.env.XENDIT_WEBHOOK_TOKEN_PAYOUT,
  });

const mapXenditPaymentEventType = (
  event: z.infer<typeof xenditPaymentWebhookSchema>["event"],
  status: string,
): NormalizedPaymentWebhook["eventType"] | null => {
  const normalizedStatus = status.trim().toUpperCase();

  if (event === "payment_session.completed" || event === "payment.succeeded") {
    return normalizedStatus === "COMPLETED" || normalizedStatus === "SUCCEEDED"
      ? "payment.succeeded"
      : null;
  }

  if (event === "payment_session.expired" || event === "payment.expired") {
    return "payment.expired";
  }

  if (event === "payment.failed") {
    return "payment.failed";
  }

  return null;
};

export const parsePaymentWebhookPayload = (
  rawJson: unknown,
  expectedProvider?: PaymentProviderName,
): NormalizedPaymentWebhook | null => {
  if (expectedProvider === undefined || expectedProvider === "sandbox") {
    const sandboxParsed = sandboxWebhookPayloadSchema.safeParse(rawJson);

    if (sandboxParsed.success) {
      return {
        provider: "sandbox",
        providerEventId: sandboxParsed.data.eventId,
        eventType: sandboxParsed.data.eventType,
        orderId: sandboxParsed.data.orderId,
        referenceId: sandboxParsed.data.referenceId,
        paymentSessionId: sandboxParsed.data.paymentSessionId,
        paymentRequestId: sandboxParsed.data.paymentRequestId,
        paymentId: sandboxParsed.data.paymentId,
        providerReferenceId: sandboxParsed.data.providerReferenceId,
        currency: sandboxParsed.data.currency,
        amount: sandboxParsed.data.amount,
      };
    }

    if (expectedProvider === "sandbox") {
      return null;
    }
  }

  const xenditParsed = xenditPaymentWebhookSchema.safeParse(rawJson);

  if (!xenditParsed.success) {
    return null;
  }

  const payload = xenditParsed.data;
  const eventType = mapXenditPaymentEventType(
    payload.event,
    payload.data.status,
  );

  if (eventType === null) {
    return null;
  }

  if (
    payload.event === "payment_session.completed" ||
    payload.event === "payment_session.expired"
  ) {
    const paymentId =
      payload.event === "payment_session.completed"
        ? payload.data.payment_id
        : undefined;
    const providerEventId =
      payload.id ??
      `xendit:${payload.event}:${payload.data.payment_session_id}`;

    return {
      provider: "xendit",
      providerEventId,
      eventType,
      referenceId: payload.data.reference_id,
      paymentSessionId: payload.data.payment_session_id,
      paymentRequestId: payload.data.payment_request_id,
      paymentId,
      providerReferenceId: payload.data.payment_session_id,
      currency: payload.data.currency.toUpperCase(),
      amount: payload.data.amount,
    };
  }

  const paymentId = payload.data.payment_id ?? payload.data.id;
  const primaryRef =
    payload.data.payment_session_id ??
    payload.data.payment_request_id ??
    paymentId ??
    payload.data.reference_id;
  const providerEventId =
    payload.id ??
    `xendit:${payload.event}:${paymentId ?? payload.data.payment_request_id ?? payload.data.reference_id}`;

  return {
    provider: "xendit",
    providerEventId,
    eventType,
    referenceId: payload.data.reference_id,
    paymentSessionId: payload.data.payment_session_id,
    paymentRequestId: payload.data.payment_request_id,
    paymentId,
    providerReferenceId: primaryRef,
    currency: payload.data.currency.toUpperCase(),
    amount: payload.data.amount,
  };
};

export const parseRefundWebhookPayload = (
  rawJson: unknown,
): NormalizedRefundWebhook | null => {
  const parsed = xenditRefundWebhookSchema.safeParse(rawJson);

  if (!parsed.success) {
    return null;
  }

  const { event, id, data } = parsed.data;
  const refundId = data.refund_id ?? data.id;

  if (refundId === undefined) {
    return null;
  }

  return {
    provider: "xendit",
    providerEventId: id ?? `xendit:${event}:${refundId}`,
    eventType: event,
    refundId,
    referenceId: data.reference_id,
    paymentId: data.payment_id,
    currency: data.currency.toUpperCase(),
    amount: data.amount,
    failureCode: data.failure_code ?? null,
  };
};

export const parsePayoutWebhookPayload = (
  rawJson: unknown,
): NormalizedPayoutWebhook | null => {
  const parsed = xenditPayoutWebhookSchema.safeParse(rawJson);

  if (!parsed.success) {
    return null;
  }

  const { event, id, data } = parsed.data;
  const payoutId = data.payout_id ?? data.id;

  if (payoutId === undefined) {
    return null;
  }

  return {
    provider: "xendit",
    providerEventId: id ?? `xendit:${event}:${payoutId}`,
    eventType: event,
    payoutId,
    referenceId: data.reference_id,
    currency: (
      data.payout_details?.destination_currency ?? data.currency
    )?.toUpperCase(),
    amount: data.payout_details?.destination_amount ?? data.amount,
    failureCode: data.failure_code ?? null,
  };
};

const buildBasicAuthHeader = (secretKey: string) => {
  const encoded = Buffer.from(`${secretKey}:`, "utf8").toString("base64");

  return `Basic ${encoded}`;
};

const sanitizeXenditErrorCode = (rawJson: unknown, fallbackStatus: number) => {
  const parsed = xenditErrorPayloadSchema.safeParse(rawJson);

  if (parsed.success) {
    const code = parsed.data.error_code ?? parsed.data.code;

    if (code !== undefined && code.length > 0) {
      return code.slice(0, 64);
    }
  }

  return `HTTP_${fallbackStatus}`;
};

const isRefundUnsupportedError = (errorCode: string) =>
  [
    "CHANNEL_NOT_SUPPORTED",
    "REFUND_NOT_SUPPORTED",
    "INELIGIBLE_FOR_REFUND",
    "UNSUPPORTED_PAYMENT_METHOD",
  ].some((token) => errorCode.toUpperCase().includes(token));

const mapXenditPaymentStatus = (
  rawStatus: string,
): GetPaymentStatusOutput["status"] => {
  const normalized = rawStatus.trim().toUpperCase();

  if (normalized === "SUCCEEDED" || normalized === "COMPLETED") {
    return "paid";
  }

  if (normalized === "EXPIRED") {
    return "expired";
  }

  if (normalized === "FAILED" || normalized === "CANCELLED") {
    return "failed";
  }

  if (
    normalized === "ACTIVE" ||
    normalized === "PENDING" ||
    normalized === "REQUIRES_ACTION" ||
    normalized === "ACCEPTING_PAYMENTS"
  ) {
    return "pending";
  }

  return "unknown";
};

const mapXenditRefundStatus = (
  rawStatus: string,
): GetRefundStatusOutput["status"] => {
  const normalized = rawStatus.trim().toUpperCase();

  if (normalized === "SUCCEEDED") {
    return "succeeded";
  }

  if (normalized === "FAILED" || normalized === "CANCELLED") {
    return "failed";
  }

  return "processing";
};

const mapXenditPayoutStatus = (
  rawStatus: string,
): CreatePayoutOutput["status"] => {
  const normalized = rawStatus.trim().toUpperCase();

  if (normalized === "SUCCEEDED") {
    return "succeeded";
  }

  if (
    normalized === "PENDING_COMPLIANCE_ASSESSMENT" ||
    normalized === "PENDING_COMPLIANCE"
  ) {
    return "pending_compliance";
  }

  if (normalized === "COMPLIANCE_REJECTED" || normalized === "REJECTED") {
    return "rejected";
  }

  if (normalized === "REVERSED") {
    return "reversed";
  }

  if (normalized === "FAILED" || normalized === "CANCELLED") {
    return "failed";
  }

  return "processing";
};

const safeParseJson = async (response: Response): Promise<unknown> => {
  try {
    return await response.json();
  } catch {
    return null;
  }
};

export const createSandboxPaymentGatewayAdapter = (options?: {
  baseUrl?: string;
}): PaymentGatewayAdapter => ({
  provider: "sandbox",

  createCheckoutSession: async (input) => {
    const baseUrl = (options?.baseUrl ?? resolveAppBaseUrl()).replace(
      /\/$/u,
      "",
    );
    const attemptHash = createHash("sha256")
      .update(input.idempotencyKey, "utf8")
      .digest("hex")
      .slice(0, 8);
    const paymentSessionId = `sbx_ps_${input.orderCode}_${attemptHash}`;
    const paymentRequestId = `sbx_pr_${input.orderCode}_${attemptHash}`;
    const checkoutUrl = `${baseUrl}/orders/${input.orderId}/sandbox-checkout?ref=${encodeURIComponent(paymentSessionId)}`;

    return await Promise.resolve({
      provider: "sandbox",
      referenceId: input.referenceId,
      paymentSessionId,
      paymentRequestId,
      paymentId: null,
      paymentLinkUrl: checkoutUrl,
      providerReferenceId: paymentSessionId,
      checkoutUrl,
    });
  },

  getPaymentStatus: async (input) => {
    const ref = input.paymentSessionId ?? input.providerReferenceId;

    if (!ref.startsWith("sbx_") || input.expectedAmount <= 0) {
      return await Promise.resolve({
        verified: false,
        status: "unknown",
        errorCode: "INVALID_SANDBOX_REFERENCE",
      });
    }

    return await Promise.resolve({
      verified: true,
      status: "paid",
      referenceId: input.referenceId ?? input.orderCode,
      paymentSessionId: ref,
      paymentRequestId: input.paymentRequestId ?? `sbx_pr_${input.orderCode}`,
      paymentId: `sbx_py_${input.orderCode}`,
      amount: input.expectedAmount,
      currency: input.expectedCurrency ?? "IDR",
    });
  },

  createRefund: async (input) => {
    const keyHash = createHash("sha256")
      .update(input.idempotencyKey, "utf8")
      .digest("hex")
      .slice(0, 8);
    const refundId = `sbx_rfd_${input.orderCode}_${keyHash}`;

    return await Promise.resolve({
      status: "succeeded",
      refundId,
      providerReferenceId: refundId,
    });
  },

  getRefundStatus: async (input) =>
    await Promise.resolve({
      status: "succeeded",
      refundId: input.refundId,
      referenceId: input.referenceId ?? null,
    }),

  createPayout: async (input) => {
    const keyHash = createHash("sha256")
      .update(input.idempotencyKey, "utf8")
      .digest("hex")
      .slice(0, 8);
    const payoutId = `sbx_po_${input.orderCode}_${keyHash}`;

    return await Promise.resolve({
      status: "succeeded",
      payoutId,
      providerReferenceId: payoutId,
    });
  },

  getPayoutStatus: async (input) =>
    await Promise.resolve({
      status: "succeeded",
      payoutId: input.payoutId,
      referenceId: input.referenceId ?? null,
    }),
});

export const createXenditPaymentGatewayAdapter = (config?: {
  baseUrl?: string;
  secretKey?: string;
  fetchImpl?: typeof fetch;
}): PaymentGatewayAdapter => {
  const baseUrl = (
    config?.baseUrl ??
    process.env.XENDIT_BASE_URL ??
    DEFAULT_XENDIT_BASE_URL
  )
    .trim()
    .replace(/\/$/u, "");
  const secretKey = (
    config?.secretKey ??
    process.env.XENDIT_SECRET_KEY ??
    ""
  ).trim();
  const fetchImpl = config?.fetchImpl ?? fetch;

  const getAuthHeader = () => {
    if (secretKey.length === 0) {
      throw new Error("Xendit secret API key is not configured.");
    }

    return buildBasicAuthHeader(secretKey);
  };

  const fetchPaymentRequestById = async (
    paymentRequestId: string,
    expected: {
      referenceId?: string | null;
      expectedAmount: number;
      expectedCurrency: string;
    },
  ): Promise<GetPaymentStatusOutput> => {
    const response = await fetchImpl(
      `${baseUrl}/v3/payment_requests/${encodeURIComponent(paymentRequestId)}`,
      {
        method: "GET",
        headers: {
          Authorization: getAuthHeader(),
          "api-version": XENDIT_PAYMENTS_API_VERSION,
        },
        signal: AbortSignal.timeout(PROVIDER_FETCH_TIMEOUT_MS),
      },
    );

    const rawJson = await safeParseJson(response);

    if (!response.ok) {
      return {
        verified: false,
        status: "unknown",
        errorCode: sanitizeXenditErrorCode(rawJson, response.status),
      };
    }

    const parsed = xenditPaymentRequestResponseSchema.safeParse(rawJson);

    if (!parsed.success) {
      return {
        verified: false,
        status: "unknown",
        errorCode: "INVALID_PROVIDER_RESPONSE",
      };
    }

    const data = parsed.data;
    const providerAmount =
      data.captured_amount ?? data.request_amount ?? data.amount;
    const normalizedCurrency = data.currency.toUpperCase();
    const mappedStatus = mapXenditPaymentStatus(data.status);

    if (
      expected.referenceId !== undefined &&
      expected.referenceId !== null &&
      data.reference_id !== expected.referenceId
    ) {
      return {
        verified: false,
        status: "unknown",
        errorCode: "REFERENCE_MISMATCH",
      };
    }

    if (normalizedCurrency !== expected.expectedCurrency) {
      return {
        verified: false,
        status: "unknown",
        errorCode: "CURRENCY_MISMATCH",
      };
    }

    if (
      providerAmount === undefined ||
      providerAmount !== expected.expectedAmount
    ) {
      return {
        verified: false,
        status: "unknown",
        errorCode: "AMOUNT_MISMATCH",
      };
    }

    return {
      verified: mappedStatus !== "unknown" && mappedStatus !== "pending",
      status: mappedStatus,
      referenceId: data.reference_id,
      paymentRequestId: data.id,
      paymentId: data.payment_id ?? null,
      amount: providerAmount,
      currency: normalizedCurrency,
    };
  };

  return {
    provider: "xendit",

    createCheckoutSession: async (input) => {
      const authHeader = getAuthHeader();
      const body = {
        reference_id: input.referenceId,
        session_type: "PAY",
        mode: "PAYMENT_LINK",
        currency: input.currency ?? "IDR",
        country: "ID",
        amount: input.amount,
        description: `Pembayaran pesanan ${input.orderCode} - ${input.listingTitle}`,
        success_return_url: input.successReturnUrl,
        cancel_return_url: input.cancelReturnUrl,
        ...(input.customer !== undefined
          ? {
              customer: {
                reference_id: input.customer.referenceId,
                type: "INDIVIDUAL",
                ...(input.customer.email !== undefined
                  ? { email: input.customer.email }
                  : {}),
                ...(input.customer.phoneNumber !== undefined
                  ? { mobile_number: input.customer.phoneNumber }
                  : {}),
                individual_detail: {
                  given_names: input.customer.name,
                },
              },
            }
          : {}),
      };

      const response = await fetchImpl(`${baseUrl}/sessions`, {
        method: "POST",
        headers: {
          Authorization: authHeader,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(PROVIDER_FETCH_TIMEOUT_MS),
      });

      const rawJson = await safeParseJson(response);

      if (!response.ok) {
        const errorCode = sanitizeXenditErrorCode(rawJson, response.status);

        throw new Error(`Xendit checkout session failed (${errorCode}).`);
      }

      const parsed = xenditSessionResponseSchema.safeParse(rawJson);

      if (
        !parsed.success ||
        parsed.data.payment_link_url === null ||
        parsed.data.payment_link_url === undefined
      ) {
        throw new Error(
          "Xendit checkout session returned invalid or incomplete response.",
        );
      }

      return {
        provider: "xendit",
        referenceId: parsed.data.reference_id,
        paymentSessionId: parsed.data.payment_session_id,
        paymentRequestId: parsed.data.payment_request_id ?? null,
        paymentId: parsed.data.payment_id ?? null,
        paymentLinkUrl: parsed.data.payment_link_url,
        providerReferenceId: parsed.data.payment_session_id,
        checkoutUrl: parsed.data.payment_link_url,
      };
    },

    getPaymentStatus: async (input) => {
      if (secretKey.length === 0) {
        return {
          verified: false,
          status: "unknown",
          errorCode: "PROVIDER_NOT_CONFIGURED",
        };
      }

      const expectedCurrency = (input.expectedCurrency ?? "IDR").toUpperCase();

      try {
        if (
          input.paymentRequestId !== undefined &&
          input.paymentRequestId !== null &&
          input.paymentRequestId.length > 0
        ) {
          return await fetchPaymentRequestById(input.paymentRequestId, {
            referenceId: input.referenceId,
            expectedAmount: input.expectedAmount,
            expectedCurrency,
          });
        }

        const sessionId = input.paymentSessionId ?? input.providerReferenceId;
        const response = await fetchImpl(
          `${baseUrl}/sessions/${encodeURIComponent(sessionId)}`,
          {
            method: "GET",
            headers: {
              Authorization: getAuthHeader(),
            },
            signal: AbortSignal.timeout(PROVIDER_FETCH_TIMEOUT_MS),
          },
        );

        const rawJson = await safeParseJson(response);

        if (!response.ok) {
          return {
            verified: false,
            status: "unknown",
            errorCode: sanitizeXenditErrorCode(rawJson, response.status),
          };
        }

        const parsed = xenditSessionResponseSchema.safeParse(rawJson);

        if (!parsed.success) {
          return {
            verified: false,
            status: "unknown",
            errorCode: "INVALID_PROVIDER_RESPONSE",
          };
        }

        const sessionData = parsed.data;

        if (
          input.referenceId !== undefined &&
          input.referenceId !== null &&
          sessionData.reference_id !== input.referenceId
        ) {
          return {
            verified: false,
            status: "unknown",
            errorCode: "REFERENCE_MISMATCH",
          };
        }

        if (sessionData.currency.toUpperCase() !== expectedCurrency) {
          return {
            verified: false,
            status: "unknown",
            errorCode: "CURRENCY_MISMATCH",
          };
        }

        if (sessionData.amount !== input.expectedAmount) {
          return {
            verified: false,
            status: "unknown",
            errorCode: "AMOUNT_MISMATCH",
          };
        }

        if (
          sessionData.payment_request_id !== null &&
          sessionData.payment_request_id !== undefined
        ) {
          const requestResult = await fetchPaymentRequestById(
            sessionData.payment_request_id,
            {
              referenceId: input.referenceId,
              expectedAmount: input.expectedAmount,
              expectedCurrency,
            },
          );

          return {
            ...requestResult,
            paymentSessionId: sessionData.payment_session_id,
            paymentId:
              requestResult.paymentId ?? sessionData.payment_id ?? null,
          };
        }

        const mappedStatus = mapXenditPaymentStatus(sessionData.status);

        return {
          verified: mappedStatus !== "unknown" && mappedStatus !== "pending",
          status: mappedStatus,
          referenceId: sessionData.reference_id,
          paymentSessionId: sessionData.payment_session_id,
          paymentRequestId: sessionData.payment_request_id ?? null,
          paymentId: sessionData.payment_id ?? null,
          amount: sessionData.amount,
          currency: sessionData.currency.toUpperCase(),
        };
      } catch {
        return {
          verified: false,
          status: "unknown",
          errorCode: "PROVIDER_UNREACHABLE",
        };
      }
    },

    createRefund: async (input) => {
      if (secretKey.length === 0) {
        return {
          status: "failed",
          refundId: null,
          providerReferenceId: null,
          errorCode: "PROVIDER_NOT_CONFIGURED",
        };
      }

      if (
        input.paymentId.trim().length === 0 ||
        input.paymentId === input.orderId ||
        input.paymentId === input.paymentSessionId ||
        input.paymentId === input.paymentRequestId
      ) {
        return {
          status: "manual_review",
          refundId: null,
          providerReferenceId: null,
          errorCode: "MISSING_PROVIDER_PAYMENT_ID",
        };
      }

      try {
        const body = {
          reference_id: input.referenceId,
          payment_id: input.paymentId,
          reason: input.reason ?? "REQUESTED_BY_CUSTOMER",
          ...(input.amount !== undefined ? { amount: input.amount } : {}),
        };

        const response = await fetchImpl(`${baseUrl}/v3/refunds`, {
          method: "POST",
          headers: {
            Authorization: getAuthHeader(),
            "Content-Type": "application/json",
            "api-version": XENDIT_PAYMENTS_API_VERSION,
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(PROVIDER_FETCH_TIMEOUT_MS),
        });

        const rawJson = await safeParseJson(response);

        if (!response.ok) {
          const errorCode = sanitizeXenditErrorCode(rawJson, response.status);

          if (isRefundUnsupportedError(errorCode)) {
            return {
              status: "manual_review",
              refundId: null,
              providerReferenceId: null,
              errorCode,
            };
          }

          return {
            status: "failed",
            refundId: null,
            providerReferenceId: null,
            errorCode,
          };
        }

        const parsed = xenditRefundResponseSchema.safeParse(rawJson);

        if (!parsed.success) {
          return {
            status: "failed",
            refundId: null,
            providerReferenceId: null,
            errorCode: "INVALID_PROVIDER_RESPONSE",
          };
        }

        const mappedStatus = mapXenditRefundStatus(parsed.data.status);

        return {
          status: mappedStatus,
          refundId: parsed.data.id,
          providerReferenceId: parsed.data.id,
          errorCode: parsed.data.failure_code ?? undefined,
        };
      } catch {
        return {
          status: "failed",
          refundId: null,
          providerReferenceId: null,
          errorCode: "PROVIDER_UNREACHABLE",
        };
      }
    },

    getRefundStatus: async (input) => {
      const response = await fetchImpl(
        `${baseUrl}/v3/refunds/${encodeURIComponent(input.refundId)}`,
        {
          method: "GET",
          headers: {
            Authorization: getAuthHeader(),
            "api-version": XENDIT_PAYMENTS_API_VERSION,
          },
          signal: AbortSignal.timeout(PROVIDER_FETCH_TIMEOUT_MS),
        },
      );

      const rawJson = await safeParseJson(response);

      if (!response.ok) {
        return {
          status: "processing",
          refundId: input.refundId,
          errorCode: sanitizeXenditErrorCode(rawJson, response.status),
        };
      }

      const parsed = xenditRefundResponseSchema.safeParse(rawJson);

      if (!parsed.success) {
        return {
          status: "processing",
          refundId: input.refundId,
          errorCode: "INVALID_PROVIDER_RESPONSE",
        };
      }

      return {
        status: mapXenditRefundStatus(parsed.data.status),
        refundId: parsed.data.id,
        referenceId: parsed.data.reference_id,
        paymentId: parsed.data.payment_id ?? null,
        amount: parsed.data.amount,
        currency: parsed.data.currency.toUpperCase(),
        errorCode: parsed.data.failure_code ?? undefined,
      };
    },

    createPayout: async (input) => {
      if (secretKey.length === 0) {
        return {
          status: "failed",
          payoutId: null,
          providerReferenceId: null,
          errorCode: "PROVIDER_NOT_CONFIGURED",
        };
      }

      try {
        const body = {
          reference_id: input.referenceId,
          recipient: {
            type: "BUSINESS",
            business_name: input.recipient.accountHolderName,
            account_details: {
              currency: input.recipient.currency,
              account_country: input.recipient.country,
              channel_code: input.recipient.channelCode,
              account_holder_name: input.recipient.accountHolderName,
              account_number: input.recipient.accountNumber,
            },
          },
          payout_details: {
            source_currency: input.currency ?? "IDR",
            destination_currency: input.recipient.currency,
            destination_amount: input.amount,
          },
          source_of_fund: "BUSINESS_OPERATIONS",
          purpose_code: "SETTLEMENT",
          ...(input.description !== undefined
            ? { description: input.description }
            : {}),
        };

        const response = await fetchImpl(`${baseUrl}/v3/payouts`, {
          method: "POST",
          headers: {
            Authorization: getAuthHeader(),
            "Content-Type": "application/json",
            "api-version": XENDIT_PAYOUTS_API_VERSION,
            "idempotency-key": input.idempotencyKey,
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(PROVIDER_FETCH_TIMEOUT_MS),
        });

        const rawJson = await safeParseJson(response);

        if (!response.ok) {
          return {
            status: "failed",
            payoutId: null,
            providerReferenceId: null,
            errorCode: sanitizeXenditErrorCode(rawJson, response.status),
          };
        }

        const parsed = xenditPayoutResponseSchema.safeParse(rawJson);

        if (!parsed.success) {
          return {
            status: "failed",
            payoutId: null,
            providerReferenceId: null,
            errorCode: "INVALID_PROVIDER_RESPONSE",
          };
        }

        return {
          status: mapXenditPayoutStatus(parsed.data.status),
          payoutId: parsed.data.id,
          providerReferenceId: parsed.data.id,
          errorCode: parsed.data.failure_code ?? undefined,
        };
      } catch {
        return {
          status: "failed",
          payoutId: null,
          providerReferenceId: null,
          errorCode: "PROVIDER_UNREACHABLE",
        };
      }
    },

    getPayoutStatus: async (input) => {
      const response = await fetchImpl(
        `${baseUrl}/v3/payouts/${encodeURIComponent(input.payoutId)}`,
        {
          method: "GET",
          headers: {
            Authorization: getAuthHeader(),
            "api-version": XENDIT_PAYOUTS_API_VERSION,
          },
          signal: AbortSignal.timeout(PROVIDER_FETCH_TIMEOUT_MS),
        },
      );

      const rawJson = await safeParseJson(response);

      if (!response.ok) {
        return {
          status: "processing",
          payoutId: input.payoutId,
          errorCode: sanitizeXenditErrorCode(rawJson, response.status),
        };
      }

      const parsed = xenditPayoutResponseSchema.safeParse(rawJson);

      if (!parsed.success) {
        return {
          status: "processing",
          payoutId: input.payoutId,
          errorCode: "INVALID_PROVIDER_RESPONSE",
        };
      }

      return {
        status: mapXenditPayoutStatus(parsed.data.status),
        payoutId: parsed.data.id,
        referenceId: parsed.data.reference_id,
        errorCode: parsed.data.failure_code ?? undefined,
      };
    },
  };
};

export const createPaymentGatewayAdapter = (): PaymentGatewayAdapter => {
  const adapterName = resolvePaymentAdapterName(process.env.PAYMENT_ADAPTER);

  if (adapterName === "xendit") {
    const config = resolveXenditConfig(process.env);

    return createXenditPaymentGatewayAdapter({
      baseUrl: config.baseUrl,
      secretKey: config.secretKey,
    });
  }

  return createSandboxPaymentGatewayAdapter();
};
