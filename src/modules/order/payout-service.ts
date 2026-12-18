import { isXenditPayoutEnabled } from "./payment-config";
import type {
  PaymentGatewayAdapter,
  PayoutRecipientAccount,
} from "./payment-gateway";

const BANK_CHANNEL_MAP: Record<string, string> = {
  BCA: "ID_BCA",
  MANDIRI: "ID_MANDIRI",
  BNI: "ID_BNI",
  BRI: "ID_BRI",
  BSI: "ID_BSI",
  CIMB: "ID_CIMB",
  PERMATA: "ID_PERMATA",
  DANAMON: "ID_DANAMON",
  OVO: "ID_OVO",
  DANA: "ID_DANA",
  GOPAY: "ID_GOPAY",
  SHOPEEPAY: "ID_SHOPEEPAY",
  LINKAJA: "ID_LINKAJA",
};

export interface SupplierPayoutSource {
  verificationStatus: string;
  activeSubmission: {
    status: string;
    payoutChannel: string;
    payoutAccountNumber: string;
    payoutAccountHolder: string;
  } | null;
}

export interface ExecutePayoutInput {
  orderId: string;
  orderCode: string;
  amount: number;
  currency: string;
  referenceId: string;
  idempotencyKey: string;
  supplierProfile: SupplierPayoutSource | null;
}

export interface ExecutePayoutResult {
  status:
    | "succeeded"
    | "processing"
    | "pending_compliance"
    | "failed"
    | "rejected"
    | "reversed"
    | "manual_review"
    | "pending";
  providerReferenceId: string | null;
  referenceId: string;
  errorCode: string | null;
}

export const normalizePayoutChannelCode = (
  rawChannel: string,
): string | null => {
  const normalized = rawChannel.trim().toUpperCase().replace(/\s+/gu, "_");

  if (normalized.length === 0) {
    return null;
  }

  if (normalized.startsWith("ID_")) {
    return normalized;
  }

  return BANK_CHANNEL_MAP[normalized] ?? null;
};

export const maskAccountNumber = (accountNumber: string) => {
  const trimmed = accountNumber.trim();

  if (trimmed.length <= 4) {
    return "****";
  }

  return `${"*".repeat(trimmed.length - 4)}${trimmed.slice(-4)}`;
};

export const validateSupplierPayoutRecipient = (
  supplierProfile: SupplierPayoutSource | null,
):
  | { valid: true; recipient: PayoutRecipientAccount }
  | { valid: false; errorCode: string } => {
  if (
    supplierProfile === null ||
    supplierProfile.verificationStatus !== "verified" ||
    supplierProfile.activeSubmission === null ||
    supplierProfile.activeSubmission.status !== "approved"
  ) {
    return { valid: false, errorCode: "SUPPLIER_NOT_VERIFIED" };
  }

  const { payoutChannel, payoutAccountNumber, payoutAccountHolder } =
    supplierProfile.activeSubmission;
  const channelCode = normalizePayoutChannelCode(payoutChannel);
  const cleanAccountNumber = payoutAccountNumber.trim();
  const cleanAccountHolder = payoutAccountHolder.trim();

  if (
    channelCode === null ||
    cleanAccountNumber.length < 5 ||
    cleanAccountHolder.length < 2
  ) {
    return { valid: false, errorCode: "SUPPLIER_PAYOUT_ACCOUNT_MISSING" };
  }

  return {
    valid: true,
    recipient: {
      channelCode,
      accountNumber: cleanAccountNumber,
      accountHolderName: cleanAccountHolder,
      country: "ID",
      currency: "IDR",
    },
  };
};

export const executePayoutWithGateway = async (
  input: ExecutePayoutInput,
  gateway: PaymentGatewayAdapter,
  options?: { payoutEnabled?: boolean },
): Promise<ExecutePayoutResult> => {
  const payoutEnabled = options?.payoutEnabled ?? isXenditPayoutEnabled();

  if (gateway.provider === "xendit" && !payoutEnabled) {
    return {
      status: "pending",
      providerReferenceId: null,
      referenceId: input.referenceId,
      errorCode: "PAYOUT_FEATURE_DISABLED",
    };
  }

  const recipientCheck = validateSupplierPayoutRecipient(input.supplierProfile);

  if (!recipientCheck.valid) {
    return {
      status: "manual_review",
      providerReferenceId: null,
      referenceId: input.referenceId,
      errorCode: recipientCheck.errorCode,
    };
  }

  const result = await gateway.createPayout({
    orderId: input.orderId,
    orderCode: input.orderCode,
    referenceId: input.referenceId,
    amount: input.amount,
    currency: input.currency,
    idempotencyKey: input.idempotencyKey,
    description: `Payout pesanan ${input.orderCode}`,
    recipient: recipientCheck.recipient,
  });

  return {
    status: result.status,
    providerReferenceId: result.providerReferenceId,
    referenceId: input.referenceId,
    errorCode: result.errorCode ?? null,
  };
};
