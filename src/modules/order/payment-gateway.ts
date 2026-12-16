import { createHash, createHmac, timingSafeEqual } from "node:crypto";

import type { NormalizedPaymentWebhook } from "./order-schema";
import {
  ipaymuWebhookPayloadSchema,
  sandboxWebhookPayloadSchema,
} from "./order-schema";

export type PaymentProviderName = "sandbox" | "ipaymu";

export interface CreatePaymentSessionInput {
  orderId: string;
  orderCode: string;
  listingTitle: string;
  amount: number;
  idempotencyKey: string;
  returnUrl: string;
  notifyUrl: string;
}

export interface CreatePaymentSessionOutput {
  provider: PaymentProviderName;
  providerReferenceId: string;
  checkoutUrl: string;
}

export interface VerifyPaymentStatusInput {
  provider: PaymentProviderName;
  providerReferenceId: string;
  orderCode: string;
  expectedAmount: number;
}

export interface VerifyPaymentStatusOutput {
  verified: boolean;
  status: "paid" | "pending" | "failed" | "expired" | "unknown";
  errorCode?: string;
}

export interface TriggerSettlementInput {
  orderId: string;
  orderCode: string;
  amount: number;
  idempotencyKey: string;
  providerPaymentReferenceId?: string | null;
}

export interface TriggerSettlementOutput {
  status: "succeeded" | "processing" | "failed";
  providerReferenceId: string;
  errorCode?: string;
}

export interface PaymentGatewayAdapter {
  readonly provider: PaymentProviderName;
  createPaymentSession: (
    input: CreatePaymentSessionInput,
  ) => Promise<CreatePaymentSessionOutput>;
  verifyPaymentStatus: (
    input: VerifyPaymentStatusInput,
  ) => Promise<VerifyPaymentStatusOutput>;
  triggerPayout: (
    input: TriggerSettlementInput,
  ) => Promise<TriggerSettlementOutput>;
  triggerRefund: (
    input: TriggerSettlementInput,
  ) => Promise<TriggerSettlementOutput>;
}

const DEFAULT_APP_URL = "http://localhost:3000";
const DEFAULT_IPAYMU_BASE_URL = "https://sandbox.ipaymu.com";
const PROVIDER_FETCH_TIMEOUT_MS = 10_000;

export const resolveAppBaseUrl = () => {
  const raw =
    process.env.APP_URL ?? process.env.BETTER_AUTH_URL ?? DEFAULT_APP_URL;

  return raw.replace(/\/$/u, "");
};

const computeHmacSha256Hex = (secret: string, data: string) =>
  createHmac("sha256", secret).update(data, "utf8").digest("hex");

const constantTimeEqualHex = (expected: string, actual: string) => {
  const expectedBuffer = Buffer.from(expected, "utf8");
  const actualBuffer = Buffer.from(actual, "utf8");

  if (expectedBuffer.length !== actualBuffer.length) {
    return false;
  }

  return timingSafeEqual(expectedBuffer, actualBuffer);
};

export const verifyPaymentWebhookSignature = (params: {
  rawBody: string;
  signature: string | null;
  secret?: string;
}) => {
  const secret = params.secret ?? process.env.PAYMENT_WEBHOOK_SECRET;

  if (
    secret === undefined ||
    secret.trim().length === 0 ||
    params.signature === null ||
    params.signature.trim().length === 0
  ) {
    return false;
  }

  const normalizedSignature = params.signature.trim().toLowerCase();
  const expectedHex = computeHmacSha256Hex(
    secret,
    params.rawBody,
  ).toLowerCase();

  return constantTimeEqualHex(expectedHex, normalizedSignature);
};

const mapIpaymuStatus = (
  status: string,
  statusCode: number,
): NormalizedPaymentWebhook["eventType"] | null => {
  const normalized = status.trim().toLowerCase();

  if (
    statusCode === 1 ||
    normalized === "berhasil" ||
    normalized === "paid" ||
    normalized === "settled"
  ) {
    return "payment.succeeded";
  }

  if (
    statusCode === -2 ||
    normalized === "expired" ||
    normalized === "kedaluwarsa"
  ) {
    return "payment.expired";
  }

  if (
    statusCode === 2 ||
    statusCode === -1 ||
    normalized === "gagal" ||
    normalized === "failed" ||
    normalized === "cancelled" ||
    normalized === "batal"
  ) {
    return "payment.failed";
  }

  return null;
};

export const parsePaymentWebhookPayload = (
  rawJson: unknown,
): NormalizedPaymentWebhook | null => {
  const sandboxParsed = sandboxWebhookPayloadSchema.safeParse(rawJson);

  if (sandboxParsed.success) {
    return {
      provider: "sandbox",
      providerEventId: sandboxParsed.data.eventId,
      eventType: sandboxParsed.data.eventType,
      orderId: sandboxParsed.data.orderId,
      providerReferenceId: sandboxParsed.data.providerReferenceId,
      amount: sandboxParsed.data.amount,
    };
  }

  const ipaymuParsed = ipaymuWebhookPayloadSchema.safeParse(rawJson);

  if (!ipaymuParsed.success) {
    return null;
  }

  const eventType = mapIpaymuStatus(
    ipaymuParsed.data.status,
    ipaymuParsed.data.status_code,
  );

  if (eventType === null) {
    return null;
  }

  return {
    provider: "ipaymu",
    providerEventId: `ipaymu:${String(ipaymuParsed.data.trx_id)}:${eventType}`,
    eventType,
    orderCode: ipaymuParsed.data.reference_id,
    providerReferenceId: ipaymuParsed.data.sid,
    amount: ipaymuParsed.data.amount,
  };
};

const buildIpaymuRequestSignature = (params: {
  method: "POST";
  va: string;
  apiKey: string;
  bodyString: string;
}) => {
  const bodySha256 = createHash("sha256")
    .update(params.bodyString, "utf8")
    .digest("hex")
    .toLowerCase();
  const stringToSign = `${params.method}:${params.va}:${bodySha256}:${params.apiKey}`;

  return computeHmacSha256Hex(params.apiKey, stringToSign);
};

export const createSandboxPaymentGatewayAdapter = (options?: {
  baseUrl?: string;
}): PaymentGatewayAdapter => ({
  provider: "sandbox",

  createPaymentSession: async (input) => {
    const baseUrl = (options?.baseUrl ?? resolveAppBaseUrl()).replace(
      /\/$/u,
      "",
    );
    const attemptHash = createHash("sha256")
      .update(input.idempotencyKey, "utf8")
      .digest("hex")
      .slice(0, 8);
    const providerReferenceId = `sbx_${input.orderCode}_${attemptHash}`;
    const checkoutUrl = `${baseUrl}/orders/${input.orderId}/sandbox-checkout?ref=${encodeURIComponent(providerReferenceId)}`;

    return await Promise.resolve({
      provider: "sandbox",
      providerReferenceId,
      checkoutUrl,
    });
  },

  verifyPaymentStatus: async (input) => {
    if (
      !input.providerReferenceId.startsWith("sbx_") ||
      input.expectedAmount <= 0
    ) {
      return await Promise.resolve({
        verified: false,
        status: "unknown",
        errorCode: "INVALID_SANDBOX_REFERENCE",
      });
    }

    return await Promise.resolve({
      verified: true,
      status: "paid",
    });
  },

  triggerPayout: async (input) => {
    const keyHash = createHash("sha256")
      .update(input.idempotencyKey, "utf8")
      .digest("hex")
      .slice(0, 8);

    return await Promise.resolve({
      status: "succeeded",
      providerReferenceId: `sbx_payout_${input.orderCode}_${keyHash}`,
    });
  },

  triggerRefund: async (input) => {
    const keyHash = createHash("sha256")
      .update(input.idempotencyKey, "utf8")
      .digest("hex")
      .slice(0, 8);

    return await Promise.resolve({
      status: "succeeded",
      providerReferenceId: `sbx_refund_${input.orderCode}_${keyHash}`,
    });
  },
});

export const createIpaymuPaymentGatewayAdapter = (config?: {
  baseUrl?: string;
  va?: string;
  apiKey?: string;
  fetchImpl?: typeof fetch;
}): PaymentGatewayAdapter => {
  const baseUrl = (
    config?.baseUrl ??
    process.env.PAYMENT_PROVIDER_BASE_URL ??
    DEFAULT_IPAYMU_BASE_URL
  ).replace(/\/$/u, "");
  const va = config?.va ?? process.env.PAYMENT_PROVIDER_VA ?? "";
  const apiKey = config?.apiKey ?? process.env.PAYMENT_PROVIDER_API_KEY ?? "";
  const fetchImpl = config?.fetchImpl ?? fetch;

  const requireCredentials = () => {
    if (va.trim().length === 0 || apiKey.trim().length === 0) {
      throw new Error("iPaymu credentials (VA / API key) are not configured.");
    }
  };

  return {
    provider: "ipaymu",

    createPaymentSession: async (input) => {
      requireCredentials();

      const body = {
        product: [input.listingTitle],
        qty: [1],
        price: [input.amount],
        returnUrl: input.returnUrl,
        notifyUrl: input.notifyUrl,
        referenceId: input.orderCode,
      };
      const bodyString = JSON.stringify(body);
      const signature = buildIpaymuRequestSignature({
        method: "POST",
        va,
        apiKey,
        bodyString,
      });

      const response = await fetchImpl(`${baseUrl}/api/v2/payment`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          va,
          signature,
          "Idempotency-Key": input.idempotencyKey,
        },
        body: bodyString,
        signal: AbortSignal.timeout(PROVIDER_FETCH_TIMEOUT_MS),
      });

      if (!response.ok) {
        throw new Error(`iPaymu payment session failed (${response.status}).`);
      }

      const json = (await response.json()) as {
        Status?: number;
        Data?: { SessionID?: string; Url?: string };
      };

      const sessionId = json.Data?.SessionID;
      const checkoutUrl = json.Data?.Url;

      if (
        json.Status !== 200 ||
        typeof sessionId !== "string" ||
        sessionId.length === 0 ||
        typeof checkoutUrl !== "string" ||
        checkoutUrl.length === 0
      ) {
        throw new Error("iPaymu payment session returned invalid payload.");
      }

      return {
        provider: "ipaymu",
        providerReferenceId: sessionId,
        checkoutUrl,
      };
    },

    verifyPaymentStatus: async (input) => {
      if (va.trim().length === 0 || apiKey.trim().length === 0) {
        return {
          verified: false,
          status: "unknown",
          errorCode: "PROVIDER_NOT_CONFIGURED",
        };
      }

      try {
        const bodyString = JSON.stringify({
          transactionId: input.providerReferenceId,
          referenceId: input.orderCode,
        });
        const signature = buildIpaymuRequestSignature({
          method: "POST",
          va,
          apiKey,
          bodyString,
        });

        const response = await fetchImpl(`${baseUrl}/api/v2/transaction`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            va,
            signature,
          },
          body: bodyString,
          signal: AbortSignal.timeout(PROVIDER_FETCH_TIMEOUT_MS),
        });

        if (!response.ok) {
          return {
            verified: false,
            status: "unknown",
            errorCode: `HTTP_${response.status}`,
          };
        }

        const json = (await response.json()) as {
          Status?: number;
          Data?: {
            Status?: number;
            StatusDesc?: string;
            Amount?: number | string;
          };
        };

        const providerStatus = json.Data?.Status;
        const providerAmount =
          json.Data?.Amount !== undefined ? Number(json.Data.Amount) : null;

        if (
          json.Status === 200 &&
          providerStatus === 1 &&
          (providerAmount === null || providerAmount === input.expectedAmount)
        ) {
          return {
            verified: true,
            status: "paid",
          };
        }

        if (providerStatus === -2) {
          return {
            verified: true,
            status: "expired",
          };
        }

        if (providerStatus === 2 || providerStatus === -1) {
          return {
            verified: true,
            status: "failed",
          };
        }

        return {
          verified: false,
          status: "pending",
          errorCode: "STATUS_NOT_PAID",
        };
      } catch {
        return {
          verified: false,
          status: "unknown",
          errorCode: "PROVIDER_UNREACHABLE",
        };
      }
    },

    // ADR-004: iPaymu sandbox does not expose automated payout/refund endpoints;
    // audited simulation mode runs full escrow_settlements state machine with fixed idempotency_key.
    triggerPayout: async (input) => {
      const keyHash = createHash("sha256")
        .update(input.idempotencyKey, "utf8")
        .digest("hex")
        .slice(0, 8);

      return await Promise.resolve({
        status: "succeeded",
        providerReferenceId: `ipaymu_sim_payout_${input.orderCode}_${keyHash}`,
      });
    },

    triggerRefund: async (input) => {
      const keyHash = createHash("sha256")
        .update(input.idempotencyKey, "utf8")
        .digest("hex")
        .slice(0, 8);

      return await Promise.resolve({
        status: "succeeded",
        providerReferenceId: `ipaymu_sim_refund_${input.orderCode}_${keyHash}`,
      });
    },
  };
};

export const createPaymentGatewayAdapter = (): PaymentGatewayAdapter => {
  const adapterName = (process.env.PAYMENT_ADAPTER ?? "sandbox")
    .trim()
    .toLowerCase();

  if (adapterName === "ipaymu") {
    return createIpaymuPaymentGatewayAdapter();
  }

  return createSandboxPaymentGatewayAdapter();
};
