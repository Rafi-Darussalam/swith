import { z } from "zod";

import type {
  DisputeDecision,
  OrderStatus,
  SettlementStatus,
  SettlementTrigger,
  SettlementType,
} from "@/generated/prisma/enums";

export const ORDER_QUANTITY_MIN = 1;
export const ORDER_QUANTITY_MAX = 1_000_000;
export const ORDER_UNIT_PRICE_MIN = 1;
export const ORDER_UNIT_PRICE_MAX = Number.MAX_SAFE_INTEGER;
export const MAX_PENDING_ORDERS_PER_REQUESTER = 3;
export const ORDER_PAYMENT_WINDOW_MS = 60 * 60 * 1000;
export const ORDER_AUTO_CONFIRM_DAYS = 7;
export const ORDER_AUTO_CONFIRM_WINDOW_MS =
  ORDER_AUTO_CONFIRM_DAYS * 24 * 60 * 60 * 1000;
export const DISPUTE_REASON_MIN_LENGTH = 10;
export const DISPUTE_REASON_MAX_LENGTH = 500;
export const DISPUTE_DECISION_NOTE_MAX_LENGTH = 500;
export const CANCEL_REASON_MAX_LENGTH = 300;
export const ORDER_LIST_DEFAULT_PAGE = 1;
export const ORDER_LIST_MAX_PAGE = 1000;
export const ORDER_LIST_DEFAULT_LIMIT = 20;
export const ORDER_LIST_MAX_LIMIT = 30;
export const MAX_SETTLEMENT_RETRIES = 5;

export const createOrderInputSchema = z.strictObject({
  listingId: z.uuid("ID barang tidak valid."),
  quantity: z
    .number({ message: "Jumlah pesanan wajib berupa angka." })
    .int("Jumlah pesanan harus berupa bilangan bulat.")
    .min(ORDER_QUANTITY_MIN, "Jumlah pesanan minimal 1.")
    .max(ORDER_QUANTITY_MAX, "Jumlah pesanan maksimal 1.000.000."),
  expectedUnitPrice: z
    .number({ message: "Harga satuan wajib berupa angka." })
    .int("Harga satuan harus berupa bilangan bulat.")
    .min(ORDER_UNIT_PRICE_MIN, "Harga satuan minimal Rp1.")
    .max(ORDER_UNIT_PRICE_MAX, "Harga satuan melebihi batas yang aman."),
});

export type CreateOrderInput = z.infer<typeof createOrderInputSchema>;

export interface CreateOrderOutput {
  id: string;
  orderCode: string;
  status: "pending_payment";
  quantity: number;
  unitPriceSnapshot: number;
  totalAmount: number;
  listingTitleSnapshot: string;
  listingUnitSnapshot: string;
  paymentExpiresAt: string;
  createdAt: string;
}

export const initiateOrderPaymentInputSchema = z.strictObject({
  orderId: z.uuid("ID pesanan tidak valid."),
});

export type InitiateOrderPaymentInput = z.infer<
  typeof initiateOrderPaymentInputSchema
>;

export interface InitiateOrderPaymentOutput {
  orderId: string;
  paymentTransactionId: string;
  providerReferenceId: string;
  checkoutUrl: string;
}

export const cancelOrderInputSchema = z.strictObject({
  orderId: z.uuid("ID pesanan tidak valid."),
  reason: z
    .string()
    .trim()
    .max(CANCEL_REASON_MAX_LENGTH, "Alasan pembatalan maksimal 300 karakter.")
    .optional(),
});

export type CancelOrderInput = z.infer<typeof cancelOrderInputSchema>;

export interface CancelOrderOutput {
  orderId: string;
  status: "cancelled";
  cancelledAt: string;
}

export const confirmOrderReceiptInputSchema = z.strictObject({
  orderId: z.uuid("ID pesanan tidak valid."),
});

export type ConfirmOrderReceiptInput = z.infer<
  typeof confirmOrderReceiptInputSchema
>;

export interface ConfirmOrderReceiptOutput {
  orderId: string;
  status: "completed" | "paid";
  settlementStatus: SettlementStatus;
}

export const createOrderDisputeInputSchema = z.strictObject({
  orderId: z.uuid("ID pesanan tidak valid."),
  reason: z
    .string({ message: "Alasan laporan wajib diisi." })
    .trim()
    .min(
      DISPUTE_REASON_MIN_LENGTH,
      `Alasan laporan minimal ${DISPUTE_REASON_MIN_LENGTH} karakter.`,
    )
    .max(
      DISPUTE_REASON_MAX_LENGTH,
      `Alasan laporan maksimal ${DISPUTE_REASON_MAX_LENGTH} karakter.`,
    ),
});

export type CreateOrderDisputeInput = z.infer<
  typeof createOrderDisputeInputSchema
>;

export interface CreateOrderDisputeOutput {
  id: string;
  orderId: string;
  status: "disputed";
  reason: string;
  createdAt: string;
}

export const decideOrderDisputeInputSchema = z.strictObject({
  orderId: z.uuid("ID pesanan tidak valid."),
  decision: z.enum(["release_to_supplier", "refund_to_requester"], {
    message: "Keputusan sengketa tidak valid.",
  }),
  decisionNote: z
    .string()
    .trim()
    .max(
      DISPUTE_DECISION_NOTE_MAX_LENGTH,
      `Catatan keputusan maksimal ${DISPUTE_DECISION_NOTE_MAX_LENGTH} karakter.`,
    )
    .optional(),
});

export type DecideOrderDisputeInput = z.infer<
  typeof decideOrderDisputeInputSchema
>;

export interface DecideOrderDisputeOutput {
  orderId: string;
  decision: DisputeDecision;
  orderStatus: "completed" | "refunded" | "disputed";
  settlementStatus: SettlementStatus;
}

export const listOrdersQuerySchema = z.strictObject({
  page: z.coerce
    .number()
    .int("Halaman harus berupa bilangan bulat.")
    .min(ORDER_LIST_DEFAULT_PAGE, "Halaman minimal 1.")
    .max(ORDER_LIST_MAX_PAGE, "Halaman melebihi batas.")
    .default(ORDER_LIST_DEFAULT_PAGE),
  limit: z.coerce
    .number()
    .int("Limit harus berupa bilangan bulat.")
    .min(1, "Limit minimal 1.")
    .max(ORDER_LIST_MAX_LIMIT, `Limit maksimal ${ORDER_LIST_MAX_LIMIT}.`)
    .default(ORDER_LIST_DEFAULT_LIMIT),
  status: z
    .enum([
      "pending_payment",
      "paid",
      "completed",
      "cancelled",
      "disputed",
      "refunded",
    ])
    .optional(),
});

export type ListOrdersQueryInput = z.input<typeof listOrdersQuerySchema>;

export const listRequesterOrdersQuerySchema = z.strictObject({
  page: z.coerce
    .number()
    .int("Halaman harus berupa bilangan bulat.")
    .min(ORDER_LIST_DEFAULT_PAGE, "Halaman minimal 1.")
    .default(ORDER_LIST_DEFAULT_PAGE),
  limit: z.coerce
    .number()
    .int("Limit harus berupa bilangan bulat.")
    .min(1, "Limit minimal 1.")
    .max(ORDER_LIST_MAX_LIMIT, "Limit maksimal 30.")
    .default(ORDER_LIST_DEFAULT_LIMIT),
  status: z
    .enum([
      "pending_payment",
      "paid",
      "completed",
      "cancelled",
      "disputed",
      "refunded",
    ])
    .optional(),
});

export type ListRequesterOrdersQueryInput = z.input<
  typeof listRequesterOrdersQuerySchema
>;

export const listAdminDisputesQuerySchema = z.strictObject({
  page: z.coerce
    .number()
    .int("Halaman harus berupa bilangan bulat.")
    .min(ORDER_LIST_DEFAULT_PAGE, "Halaman minimal 1.")
    .max(ORDER_LIST_MAX_PAGE, "Halaman melebihi batas.")
    .default(ORDER_LIST_DEFAULT_PAGE),
  limit: z.coerce
    .number()
    .int("Limit harus berupa bilangan bulat.")
    .min(1, "Limit minimal 1.")
    .max(ORDER_LIST_MAX_LIMIT, `Limit maksimal ${ORDER_LIST_MAX_LIMIT}.`)
    .default(ORDER_LIST_DEFAULT_LIMIT),
  pendingOnly: z.boolean().default(false),
});

export type ListAdminDisputesQueryInput = z.input<
  typeof listAdminDisputesQuerySchema
>;

export const sandboxWebhookPayloadSchema = z.strictObject({
  eventId: z.string().trim().min(1).max(128),
  eventType: z.enum(["payment.succeeded", "payment.failed", "payment.expired"]),
  orderId: z.uuid(),
  providerReferenceId: z.string().trim().min(1).max(128),
  amount: z.number().int().min(1),
});

export const ipaymuWebhookPayloadSchema = z.object({
  trx_id: z.union([z.string().trim().min(1), z.number().int().positive()]),
  sid: z.string().trim().min(1).max(128),
  reference_id: z.string().trim().min(1).max(64),
  status: z.string().trim().min(1).max(64),
  status_code: z.coerce.number().int(),
  amount: z.coerce.number().int().min(1),
});

export type SandboxWebhookPayload = z.infer<typeof sandboxWebhookPayloadSchema>;
export type IpaymuWebhookPayload = z.infer<typeof ipaymuWebhookPayloadSchema>;

export type NormalizedWebhookEventType =
  "payment.succeeded" | "payment.failed" | "payment.expired";

export interface NormalizedPaymentWebhook {
  provider: "sandbox" | "ipaymu";
  providerEventId: string;
  eventType: NormalizedWebhookEventType;
  orderId?: string;
  orderCode?: string;
  providerReferenceId: string;
  amount: number;
}

export interface OrderSettlementSummary {
  settlementType: SettlementType;
  triggerSource: SettlementTrigger;
  status: SettlementStatus;
  retryCount: number;
  settledAt: string | null;
}

export interface OrderDisputeSummary {
  id: string;
  reason: string;
  decision: DisputeDecision | null;
  decisionNote: string | null;
  decidedAt: string | null;
  createdAt: string;
}

export interface OrderDetailOutput {
  id: string;
  orderCode: string;
  listingId: string;
  status: OrderStatus;
  quantity: number;
  unitPriceSnapshot: number;
  totalAmount: number;
  listingTitleSnapshot: string;
  listingUnitSnapshot: string;
  requesterNameSnapshot: string;
  requesterTypeSnapshot: string;
  requesterRegencyNameSnapshot: string;
  requesterDistrictNameSnapshot: string;
  supplierBusinessName: string | null;
  paymentExpiresAt: string;
  paidAt: string | null;
  autoConfirmAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdAt: string;
  counterpartyWhatsappUrl: string | null;
  settlement: OrderSettlementSummary | null;
  dispute: OrderDisputeSummary | null;
}

export interface SupplierOrderListItem {
  id: string;
  orderCode: string;
  listingId: string;
  status: OrderStatus;
  quantity: number;
  unitPriceSnapshot: number;
  totalAmount: number;
  listingTitleSnapshot: string;
  listingUnitSnapshot: string;
  requesterNameSnapshot: string;
  requesterTypeSnapshot: string;
  requesterRegencyNameSnapshot: string;
  requesterDistrictNameSnapshot: string;
  paymentExpiresAt: string;
  paidAt: string | null;
  autoConfirmAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  counterpartyWhatsappUrl: string | null;
  settlementStatus: SettlementStatus | null;
  disputeDecision: DisputeDecision | null;
  disputeDecisionNote: string | null;
}

export interface RequesterOrderListItem {
  id: string;
  orderCode: string;
  listingId: string;
  status: OrderStatus;
  quantity: number;
  unitPriceSnapshot: number;
  totalAmount: number;
  listingTitleSnapshot: string;
  listingUnitSnapshot: string;
  supplierBusinessName: string | null;
  supplierRegencyName: string | null;
  supplierDistrictName: string | null;
  supplierVerified: boolean;
  paymentExpiresAt: string;
  paidAt: string | null;
  autoConfirmAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  counterpartyWhatsappUrl: string | null;
  settlementStatus: SettlementStatus | null;
  settlement: Pick<
    OrderSettlementSummary,
    "settlementType" | "status" | "settledAt"
  > | null;
  disputeDecision: DisputeDecision | null;
}

export interface PaginatedResult<T> {
  data: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
