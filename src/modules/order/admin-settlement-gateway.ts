import { createHash, createHmac } from "node:crypto";

export type GatewaySettlementStatus = "succeeded" | "processing" | "failed";

export type SettlementExecutionModeValue = "provider" | "simulation";

export interface ExecuteSettlementInput {
  orderId: string;
  orderCode: string;
  amount: number;
  idempotencyKey: string;
}

export interface ReconcileSettlementInput {
  orderId: string;
  orderCode: string;
  settlementType: "payout" | "refund";
  idempotencyKey: string;
  providerReferenceId: string | null;
}

export interface ExecuteSettlementOutput {
  status: GatewaySettlementStatus;
  providerReferenceId: string | null;
  executionMode: SettlementExecutionModeValue;
  errorCode?: string;
}

export interface PaymentGatewayAdapter {
  readonly adapterName: string;
  readonly executionMode: SettlementExecutionModeValue;
  executePayout: (
    input: ExecuteSettlementInput,
  ) => Promise<ExecuteSettlementOutput>;
  executeRefund: (
    input: ExecuteSettlementInput,
  ) => Promise<ExecuteSettlementOutput>;
  checkSettlementStatus: (
    input: ReconcileSettlementInput,
  ) => Promise<ExecuteSettlementOutput>;
}

export interface IPaymuSandboxConfig {
  baseUrl: string;
  va: string;
  apiKey: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export interface SimulationGatewayOptions {
  adapterName?: string;
  defaultStatus?: GatewaySettlementStatus;
}

const REFERENCE_HASH_LENGTH = 16;
const DEFAULT_PROVIDER_TIMEOUT_MS = 10_000;
const HTTP_CLIENT_ERROR_MIN = 400;
const HTTP_SERVER_ERROR_MIN = 500;

const buildDeterministicReferenceId = (
  prefix: "sim-payout" | "sim-refund",
  idempotencyKey: string,
) => {
  const digest = createHash("sha256")
    .update(idempotencyKey)
    .digest("hex")
    .slice(0, REFERENCE_HASH_LENGTH);

  return `${prefix}-${digest}`;
};

const buildIPaymuSignature = ({
  method,
  va,
  body,
  apiKey,
}: {
  method: "POST";
  va: string;
  body: string;
  apiKey: string;
}) => {
  const bodyHash = createHash("sha256").update(body).digest("hex");
  const stringToSign = `${method}:${va}:${bodyHash}:${apiKey}`;

  return createHmac("sha256", apiKey).update(stringToSign).digest("hex");
};

const extractSafeString = (
  record: Record<string, unknown>,
  keys: readonly string[],
): string | null => {
  for (const key of keys) {
    const value = record[key];

    if (typeof value === "string" && value.trim().length > 0) {
      return value.trim();
    }

    if (typeof value === "number" && Number.isFinite(value)) {
      return String(value);
    }
  }

  return null;
};

const parseProviderStatus = (
  rawStatus: string | null,
): GatewaySettlementStatus => {
  if (rawStatus === null) {
    return "processing";
  }

  const normalized = rawStatus.toLowerCase();

  if (
    normalized === "succeeded" ||
    normalized === "success" ||
    normalized === "berhasil" ||
    normalized === "completed" ||
    normalized === "settled"
  ) {
    return "succeeded";
  }

  if (
    normalized === "failed" ||
    normalized === "gagal" ||
    normalized === "rejected" ||
    normalized === "expired" ||
    normalized === "cancelled"
  ) {
    return "failed";
  }

  return "processing";
};

const parseJsonSafely = async (
  response: Response,
): Promise<Record<string, unknown>> => {
  try {
    const parsed: unknown = await response.json();

    if (
      typeof parsed === "object" &&
      parsed !== null &&
      !Array.isArray(parsed)
    ) {
      return parsed as Record<string, unknown>;
    }

    return {};
  } catch {
    return {};
  }
};

const mapProviderResponse = (
  httpStatus: number,
  payload: Record<string, unknown>,
  fallbackReferenceId: string | null,
): ExecuteSettlementOutput => {
  const nestedData =
    typeof payload.Data === "object" &&
    payload.Data !== null &&
    !Array.isArray(payload.Data)
      ? (payload.Data as Record<string, unknown>)
      : payload;

  const providerReferenceId =
    extractSafeString(nestedData, [
      "TransactionId",
      "transactionId",
      "referenceId",
      "ReferenceId",
      "id",
    ]) ?? fallbackReferenceId;

  if (httpStatus >= HTTP_SERVER_ERROR_MIN) {
    return {
      status: "processing",
      providerReferenceId,
      executionMode: "provider",
      errorCode: `PROVIDER_HTTP_${httpStatus}`,
    };
  }

  if (httpStatus >= HTTP_CLIENT_ERROR_MIN) {
    const rawCode = extractSafeString(payload, ["code", "errorCode", "Status"]);

    return {
      status: "failed",
      providerReferenceId,
      executionMode: "provider",
      errorCode: rawCode ?? `PROVIDER_HTTP_${httpStatus}`,
    };
  }

  const rawStatus =
    extractSafeString(nestedData, ["status", "Status", "StatusDesc"]) ??
    extractSafeString(payload, ["status", "Status"]);
  const status = parseProviderStatus(rawStatus);

  if (status === "failed") {
    return {
      status: "failed",
      providerReferenceId,
      executionMode: "provider",
      errorCode:
        extractSafeString(payload, ["errorCode", "code"]) ??
        "PROVIDER_SETTLEMENT_FAILED",
    };
  }

  if (status === "processing") {
    return {
      status: "processing",
      providerReferenceId,
      executionMode: "provider",
      errorCode: "PROVIDER_PROCESSING",
    };
  }

  return {
    status: "succeeded",
    providerReferenceId,
    executionMode: "provider",
  };
};

export const createIPaymuSandboxAdapter = (
  config: IPaymuSandboxConfig,
): PaymentGatewayAdapter => {
  const baseUrl = config.baseUrl.replace(/\/+$/u, "");
  const timeoutMs = config.timeoutMs ?? DEFAULT_PROVIDER_TIMEOUT_MS;
  const fetchFn = config.fetchImpl ?? fetch;

  const postSigned = async (
    path: string,
    payload: Record<string, unknown>,
    idempotencyKey: string,
    fallbackReferenceId: string | null,
  ): Promise<ExecuteSettlementOutput> => {
    const body = JSON.stringify(payload);
    const signature = buildIPaymuSignature({
      method: "POST",
      va: config.va,
      body,
      apiKey: config.apiKey,
    });

    try {
      const response = await fetchFn(`${baseUrl}${path}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          va: config.va,
          signature,
          timestamp: new Date().toISOString(),
          "Idempotency-Key": idempotencyKey,
        },
        body,
        signal: AbortSignal.timeout(timeoutMs),
      });

      const parsed = await parseJsonSafely(response);

      return mapProviderResponse(response.status, parsed, fallbackReferenceId);
    } catch (error) {
      const isTimeout =
        error instanceof Error &&
        (error.name === "TimeoutError" || error.name === "AbortError");

      return {
        status: "processing",
        providerReferenceId: fallbackReferenceId,
        executionMode: "provider",
        errorCode: isTimeout ? "GATEWAY_TIMEOUT" : "GATEWAY_NETWORK_UNCERTAIN",
      };
    }
  };

  return {
    adapterName: "ipaymu-sandbox",
    executionMode: "provider",

    executePayout: async (input) =>
      await postSigned(
        "/api/v2/payout",
        {
          referenceId: input.idempotencyKey,
          orderId: input.orderId,
          orderCode: input.orderCode,
          amount: input.amount,
        },
        input.idempotencyKey,
        null,
      ),

    executeRefund: async (input) =>
      await postSigned(
        "/api/v2/refund",
        {
          referenceId: input.idempotencyKey,
          orderId: input.orderId,
          orderCode: input.orderCode,
          amount: input.amount,
        },
        input.idempotencyKey,
        null,
      ),

    checkSettlementStatus: async (input) =>
      await postSigned(
        "/api/v2/transaction",
        {
          referenceId: input.idempotencyKey,
          transactionId: input.providerReferenceId ?? undefined,
          settlementType: input.settlementType,
        },
        input.idempotencyKey,
        input.providerReferenceId,
      ),
  };
};

export const createSimulationPaymentGatewayAdapter = (
  options: SimulationGatewayOptions = {},
): PaymentGatewayAdapter => {
  const adapterName = options.adapterName ?? "sandbox-simulation";
  const defaultStatus = options.defaultStatus ?? "succeeded";

  const simulate = (
    prefix: "sim-payout" | "sim-refund",
    idempotencyKey: string,
    orderCode: string,
  ): ExecuteSettlementOutput => {
    const providerReferenceId = buildDeterministicReferenceId(
      prefix,
      idempotencyKey,
    );

    if (
      process.env.NODE_ENV !== "production" &&
      adapterName === "test-mock" &&
      orderCode.includes("SIMFAIL")
    ) {
      return {
        status: "failed",
        providerReferenceId,
        executionMode: "simulation",
        errorCode: "MOCK_SIMULATED_FAILURE",
      };
    }

    if (defaultStatus === "failed") {
      return {
        status: "failed",
        providerReferenceId,
        executionMode: "simulation",
        errorCode: "SIMULATION_FAILED",
      };
    }

    if (defaultStatus === "processing") {
      return {
        status: "processing",
        providerReferenceId,
        executionMode: "simulation",
        errorCode: "SIMULATION_PROCESSING",
      };
    }

    return {
      status: "succeeded",
      providerReferenceId,
      executionMode: "simulation",
    };
  };

  return {
    adapterName,
    executionMode: "simulation",

    executePayout: async (input) =>
      await Promise.resolve(
        simulate("sim-payout", input.idempotencyKey, input.orderCode),
      ),

    executeRefund: async (input) =>
      await Promise.resolve(
        simulate("sim-refund", input.idempotencyKey, input.orderCode),
      ),

    checkSettlementStatus: async (input) => {
      const prefix =
        input.settlementType === "payout" ? "sim-payout" : "sim-refund";

      return await Promise.resolve({
        status: defaultStatus,
        providerReferenceId:
          input.providerReferenceId ??
          buildDeterministicReferenceId(prefix, input.idempotencyKey),
        executionMode: "simulation",
        errorCode:
          defaultStatus === "failed"
            ? "SIMULATION_FAILED"
            : defaultStatus === "processing"
              ? "SIMULATION_PROCESSING"
              : undefined,
      });
    },
  };
};

export const resolvePaymentGatewayAdapter = (
  env: NodeJS.ProcessEnv = process.env,
): PaymentGatewayAdapter => {
  const mode = (env.PAYMENT_ADAPTER ?? "").trim().toLowerCase();
  const isProduction = env.NODE_ENV === "production";

  if (mode === "mock") {
    if (isProduction) {
      throw new Error(
        "PAYMENT_ADAPTER=mock is forbidden in production environments.",
      );
    }

    return createSimulationPaymentGatewayAdapter({
      adapterName: "test-mock",
    });
  }

  if (mode === "sandbox_simulation" || mode === "simulation") {
    return createSimulationPaymentGatewayAdapter({
      adapterName: "ipaymu-sandbox-simulation",
    });
  }

  if (mode === "sandbox") {
    const settlementMode = (env.PAYMENT_PROVIDER_SETTLEMENT_MODE ?? "")
      .trim()
      .toLowerCase();

    if (settlementMode === "simulation") {
      return createSimulationPaymentGatewayAdapter({
        adapterName: "ipaymu-sandbox-simulation",
      });
    }

    const baseUrl = env.PAYMENT_PROVIDER_BASE_URL?.trim() ?? "";
    const va = env.PAYMENT_PROVIDER_VA?.trim() ?? "";
    const apiKey = env.PAYMENT_PROVIDER_API_KEY?.trim() ?? "";

    if (baseUrl.length === 0 || va.length === 0 || apiKey.length === 0) {
      throw new Error(
        "PAYMENT_ADAPTER=sandbox requires PAYMENT_PROVIDER_BASE_URL, PAYMENT_PROVIDER_VA, and PAYMENT_PROVIDER_API_KEY (or explicit PAYMENT_PROVIDER_SETTLEMENT_MODE=simulation).",
      );
    }

    return createIPaymuSandboxAdapter({
      baseUrl,
      va,
      apiKey,
    });
  }

  throw new Error(
    `Unsupported or missing PAYMENT_ADAPTER configuration: "${mode || "(empty)"}".`,
  );
};

export const createLazyEnvPaymentGatewayAdapter = (
  env: NodeJS.ProcessEnv = process.env,
): PaymentGatewayAdapter => ({
  get adapterName() {
    return (env.PAYMENT_ADAPTER ?? "unconfigured").trim().toLowerCase();
  },
  get executionMode(): SettlementExecutionModeValue {
    const mode = (env.PAYMENT_ADAPTER ?? "").trim().toLowerCase();
    const settlementMode = (env.PAYMENT_PROVIDER_SETTLEMENT_MODE ?? "")
      .trim()
      .toLowerCase();

    if (
      mode === "mock" ||
      mode === "simulation" ||
      mode === "sandbox_simulation" ||
      (mode === "sandbox" && settlementMode === "simulation")
    ) {
      return "simulation";
    }

    return "provider";
  },
  executePayout: async (input) =>
    await resolvePaymentGatewayAdapter(env).executePayout(input),
  executeRefund: async (input) =>
    await resolvePaymentGatewayAdapter(env).executeRefund(input),
  checkSettlementStatus: async (input) =>
    await resolvePaymentGatewayAdapter(env).checkSettlementStatus(input),
});
