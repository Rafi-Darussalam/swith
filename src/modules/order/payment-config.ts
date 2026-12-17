export type PaymentProviderName = "sandbox" | "xendit";

export interface XenditRuntimeConfig {
  baseUrl: string;
  secretKey: string;
  paymentWebhookToken: string;
  refundWebhookToken: string;
  payoutWebhookToken: string;
  payoutEnabled: boolean;
  isTestMode: boolean;
}

export const DEFAULT_XENDIT_BASE_URL = "https://api.xendit.co";

const isValidHttpsUrl = (value: string) => {
  try {
    const parsed = new URL(value);

    return parsed.protocol === "https:";
  } catch {
    return false;
  }
};

export const resolvePaymentAdapterName = (
  rawAdapter: string | undefined = process.env.PAYMENT_ADAPTER,
): PaymentProviderName => {
  if (rawAdapter === undefined) {
    return "sandbox";
  }

  const normalized = rawAdapter.trim().toLowerCase();

  if (normalized === "sandbox" || normalized === "xendit") {
    return normalized;
  }

  throw new Error(
    `Invalid PAYMENT_ADAPTER configuration: "${rawAdapter}". Expected "sandbox" or "xendit".`,
  );
};

export const isXenditPayoutEnabled = (
  rawFlag: string | undefined = process.env.XENDIT_PAYOUT_ENABLED,
) => (rawFlag ?? "false").trim().toLowerCase() === "true";

export const resolveXenditConfig = (
  env: NodeJS.ProcessEnv = process.env,
): XenditRuntimeConfig => {
  const baseUrl = (env.XENDIT_BASE_URL ?? DEFAULT_XENDIT_BASE_URL)
    .trim()
    .replace(/\/$/u, "");
  const secretKey = (env.XENDIT_SECRET_KEY ?? "").trim();
  const paymentWebhookToken = (env.XENDIT_WEBHOOK_TOKEN_PAYMENT ?? "").trim();
  const refundWebhookToken = (env.XENDIT_WEBHOOK_TOKEN_REFUND ?? "").trim();
  const payoutWebhookToken = (env.XENDIT_WEBHOOK_TOKEN_PAYOUT ?? "").trim();
  const payoutEnabled = isXenditPayoutEnabled(env.XENDIT_PAYOUT_ENABLED);

  if (secretKey.length === 0) {
    throw new Error(
      "Xendit configuration error: XENDIT_SECRET_KEY is required when PAYMENT_ADAPTER=xendit.",
    );
  }

  if (
    !secretKey.startsWith("xnd_development_") &&
    !secretKey.startsWith("xnd_production_")
  ) {
    throw new Error(
      "Xendit configuration error: XENDIT_SECRET_KEY must start with xnd_development_ or xnd_production_.",
    );
  }

  if (!isValidHttpsUrl(baseUrl)) {
    throw new Error(
      "Xendit configuration error: XENDIT_BASE_URL must be a valid HTTPS URL.",
    );
  }

  const isTestMode = secretKey.startsWith("xnd_development_");
  const appEnv = (env.APP_ENVIRONMENT ?? "").trim().toLowerCase();

  if (appEnv === "production" && isTestMode) {
    throw new Error(
      "Xendit configuration error: development test key cannot be used when APP_ENVIRONMENT=production.",
    );
  }

  return {
    baseUrl,
    secretKey,
    paymentWebhookToken,
    refundWebhookToken,
    payoutWebhookToken,
    payoutEnabled,
    isTestMode,
  };
};

export const validatePaymentConfig = (env: NodeJS.ProcessEnv = process.env) => {
  const adapterName = resolvePaymentAdapterName(env.PAYMENT_ADAPTER);

  if (adapterName === "sandbox") {
    return { adapterName, xendit: null };
  }

  const xendit = resolveXenditConfig(env);

  if (xendit.paymentWebhookToken.length === 0) {
    throw new Error(
      "Xendit configuration error: XENDIT_WEBHOOK_TOKEN_PAYMENT is required when PAYMENT_ADAPTER=xendit.",
    );
  }

  if (xendit.payoutEnabled && xendit.payoutWebhookToken.length === 0) {
    throw new Error(
      "Xendit configuration error: XENDIT_WEBHOOK_TOKEN_PAYOUT is required when XENDIT_PAYOUT_ENABLED=true.",
    );
  }

  return { adapterName, xendit };
};
