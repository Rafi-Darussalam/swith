import type {
  OrderStatus,
  SettlementStatus,
  SettlementTrigger,
  SettlementType,
} from "@/generated/prisma/enums";
import { logSecurityEvent } from "@/lib/logger";
import type { SecurityLogEntry } from "@/lib/logger";

import { MAX_SETTLEMENT_RETRIES } from "./order-schema";
import { createPaymentGatewayAdapter } from "./payment-gateway";
import type { PaymentGatewayAdapter } from "./payment-gateway";
import { executePayoutWithGateway } from "./payout-service";
import { executeRefundWithGateway } from "./refund-service";

const DEFAULT_RETRY_BATCH_SIZE = 20;
const CLAIM_LEASE_MS = 5 * 60 * 1000;
const BASE_BACKOFF_MS = 5 * 60 * 1000;

export const computeSettlementBackoffMs = (retryCount: number) => {
  if (retryCount <= 0) {
    return 0;
  }

  return BASE_BACKOFF_MS * 2 ** Math.min(retryCount - 1, 6);
};

export const isSettlementEligibleForRetry = (params: {
  status: SettlementStatus;
  retryCount: number;
  updatedAt: Date;
  now: Date;
}) => {
  if (
    params.status === "succeeded" ||
    params.status === "rejected" ||
    params.status === "reversed" ||
    params.status === "manual_review" ||
    params.status === "pending_compliance" ||
    params.retryCount >= MAX_SETTLEMENT_RETRIES
  ) {
    return false;
  }

  const elapsedMs = params.now.getTime() - params.updatedAt.getTime();

  if (params.status === "pending") {
    return true;
  }

  if (params.status === "processing") {
    return elapsedMs >= CLAIM_LEASE_MS;
  }

  return elapsedMs >= computeSettlementBackoffMs(params.retryCount);
};

interface ClaimedSettlementRow {
  id: string;
  order_id: string;
  settlement_type: SettlementType;
  trigger_source: SettlementTrigger;
  amount: bigint;
  currency: string;
  status: SettlementStatus;
  reference_id: string | null;
  idempotency_key: string;
  provider_reference_id: string | null;
  retry_count: number;
  updated_at: Date;
}

export interface ExecuteSettlementResult {
  settlementId: string;
  orderId: string;
  orderStatus: OrderStatus;
  settlementStatus: SettlementStatus;
  providerReferenceId: string | null;
  errorCode: string | null;
}

export interface SettlementServiceOptions {
  gateway?: PaymentGatewayAdapter;
  now?: () => Date;
  logEvent?: (entry: SecurityLogEntry) => void;
  requestId?: string;
  payoutEnabled?: boolean;
}

const loadPrisma = async () => {
  const { prisma } = await import("@/lib/prisma");

  return prisma;
};

export const buildSettlementReferenceId = (params: {
  settlementType: SettlementType;
  orderId: string;
}) =>
  params.settlementType === "payout"
    ? `po-${params.orderId}`
    : `rfd-${params.orderId}`;

const getNextOrderStatusForSucceededSettlement = (params: {
  settlementType: SettlementType;
  triggerSource: SettlementTrigger;
  currentOrderStatus: OrderStatus;
}): OrderStatus | null => {
  if (params.settlementType === "payout") {
    if (
      params.currentOrderStatus === "paid" ||
      params.currentOrderStatus === "disputed"
    ) {
      return "completed";
    }

    return null;
  }

  if (
    params.triggerSource === "admin_dispute_refund" &&
    params.currentOrderStatus === "disputed"
  ) {
    return "refunded";
  }

  // late_payment_refund keeps the order in cancelled status (US-402 AC 7).
  return null;
};

const buildSettlementNotifications = (params: {
  orderId: string;
  orderCode: string;
  listingTitle: string;
  requesterUserId: string;
  supplierUserId: string;
  settlementType: SettlementType;
  triggerSource: SettlementTrigger;
}) => {
  if (params.settlementType === "payout") {
    return [
      {
        recipientUserId: params.supplierUserId,
        category: "order_completed",
        entityType: "order" as const,
        entityId: params.orderId,
        dedupKey: `order:${params.orderId}:payout_succeeded:supplier`,
        title: "Dana Pesanan Dilepas",
        body: `Dana untuk pesanan ${params.orderCode} ("${params.listingTitle}") telah berhasil dilepas dan pesanan selesai.`,
      },
      {
        recipientUserId: params.requesterUserId,
        category: "order_completed",
        entityType: "order" as const,
        entityId: params.orderId,
        dedupKey: `order:${params.orderId}:payout_succeeded:requester`,
        title: "Pesanan Selesai",
        body: `Pesanan ${params.orderCode} ("${params.listingTitle}") telah selesai dan dana telah dilepas ke Pemasok.`,
      },
    ];
  }

  if (params.triggerSource === "late_payment_refund") {
    return [
      {
        recipientUserId: params.requesterUserId,
        category: "order_refunded",
        entityType: "order" as const,
        entityId: params.orderId,
        dedupKey: `order:${params.orderId}:late_refund_succeeded:requester`,
        title: "Pengembalian Dana Berhasil",
        body: `Pembayaran terlambat untuk pesanan ${params.orderCode} ("${params.listingTitle}") telah berhasil dikembalikan.`,
      },
    ];
  }

  return [
    {
      recipientUserId: params.requesterUserId,
      category: "order_refunded",
      entityType: "order" as const,
      entityId: params.orderId,
      dedupKey: `order:${params.orderId}:refund_succeeded:requester`,
      title: "Dana Pesanan Dikembalikan",
      body: `Dana untuk pesanan ${params.orderCode} ("${params.listingTitle}") telah berhasil dikembalikan sesuai keputusan sengketa.`,
    },
    {
      recipientUserId: params.supplierUserId,
      category: "order_refunded",
      entityType: "order" as const,
      entityId: params.orderId,
      dedupKey: `order:${params.orderId}:refund_succeeded:supplier`,
      title: "Pesanan Dikembalikan ke Peminta",
      body: `Dana pesanan ${params.orderCode} ("${params.listingTitle}") telah dikembalikan ke Peminta sesuai keputusan sengketa.`,
    },
  ];
};

export const applySettlementOutcome = async (params: {
  settlement: {
    id: string;
    orderId: string;
    settlementType: SettlementType;
    triggerSource: SettlementTrigger;
    retryCount: number;
  };
  order: {
    id: string;
    orderCode: string;
    status: OrderStatus;
    listingTitleSnapshot: string;
    requesterUserId: string;
    supplierUserId: string;
    hasDispute: boolean;
  };
  outcomeStatus: SettlementStatus;
  providerReferenceId: string | null;
  referenceId: string | null;
  errorCode: string | null;
  now: Date;
  logEvent: (entry: SecurityLogEntry) => void;
  requestId: string;
}): Promise<ExecuteSettlementResult> => {
  const prisma = await loadPrisma();
  const {
    settlement,
    order,
    outcomeStatus,
    providerReferenceId,
    referenceId,
    errorCode,
    now,
    logEvent,
    requestId,
  } = params;

  if (outcomeStatus === "succeeded") {
    const nextOrderStatus = getNextOrderStatusForSucceededSettlement({
      settlementType: settlement.settlementType,
      triggerSource: settlement.triggerSource,
      currentOrderStatus: order.status,
    });

    const finalOrderStatus = await prisma.$transaction(async (tx) => {
      await tx.escrowSettlement.update({
        where: { id: settlement.id },
        data: {
          status: "succeeded",
          ...(providerReferenceId !== null ? { providerReferenceId } : {}),
          ...(referenceId !== null ? { referenceId } : {}),
          lastErrorCode: null,
          settledAt: now,
        },
      });

      if (nextOrderStatus !== null) {
        await tx.order.updateMany({
          where: {
            id: order.id,
            status: order.status,
          },
          data: {
            status: nextOrderStatus,
            ...(nextOrderStatus === "completed" ? { completedAt: now } : {}),
          },
        });
      }

      const notifications = buildSettlementNotifications({
        orderId: order.id,
        orderCode: order.orderCode,
        listingTitle: order.listingTitleSnapshot,
        requesterUserId: order.requesterUserId,
        supplierUserId: order.supplierUserId,
        settlementType: settlement.settlementType,
        triggerSource: settlement.triggerSource,
      });

      await tx.notification.createMany({
        data: notifications,
        skipDuplicates: true,
      });

      return nextOrderStatus ?? order.status;
    });

    logEvent({
      component: "settlement",
      actorId: "system",
      event: `settlement.${settlement.settlementType}_succeeded`,
      outcome: "success",
      requestId,
      details: {
        settlementId: settlement.id,
        orderId: order.id,
        triggerSource: settlement.triggerSource,
      },
    });

    return {
      settlementId: settlement.id,
      orderId: order.id,
      orderStatus: finalOrderStatus,
      settlementStatus: "succeeded",
      providerReferenceId,
      errorCode: null,
    };
  }

  if (
    outcomeStatus === "reversed" &&
    settlement.settlementType === "payout" &&
    order.status === "completed"
  ) {
    const revertedOrderStatus: OrderStatus = order.hasDispute
      ? "disputed"
      : "paid";

    await prisma.$transaction(async (tx) => {
      await tx.escrowSettlement.update({
        where: { id: settlement.id },
        data: {
          status: "reversed",
          ...(providerReferenceId !== null ? { providerReferenceId } : {}),
          ...(referenceId !== null ? { referenceId } : {}),
          lastErrorCode: errorCode ?? "PAYOUT_REVERSED",
        },
      });

      await tx.order.updateMany({
        where: { id: order.id, status: "completed" },
        data: {
          status: revertedOrderStatus,
          completedAt: null,
        },
      });

      await tx.notification.createMany({
        data: [
          {
            recipientUserId: order.supplierUserId,
            category: "order_payout_reversed",
            entityType: "order",
            entityId: order.id,
            dedupKey: `order:${order.id}:payout_reversed:supplier`,
            title: "Pencairan Dana Dibatalkan Bank",
            body: `Pencairan dana untuk pesanan ${order.orderCode} mengalami pengembalian (reversed) dan sedang diperiksa ulang.`,
          },
        ],
        skipDuplicates: true,
      });
    });

    logEvent({
      component: "settlement",
      actorId: "system",
      event: "settlement.payout_reversed",
      outcome: "error",
      requestId,
      details: {
        settlementId: settlement.id,
        orderId: order.id,
        revertedOrderStatus,
        errorCode,
      },
    });

    return {
      settlementId: settlement.id,
      orderId: order.id,
      orderStatus: revertedOrderStatus,
      settlementStatus: "reversed",
      providerReferenceId,
      errorCode,
    };
  }

  const shouldIncrementRetry =
    outcomeStatus === "failed" && errorCode !== "PAYOUT_FEATURE_DISABLED";
  const nextRetryCount = shouldIncrementRetry
    ? settlement.retryCount + 1
    : settlement.retryCount;

  await prisma.escrowSettlement.update({
    where: { id: settlement.id },
    data: {
      status: outcomeStatus,
      ...(providerReferenceId !== null ? { providerReferenceId } : {}),
      ...(referenceId !== null ? { referenceId } : {}),
      lastErrorCode: errorCode,
      ...(shouldIncrementRetry ? { retryCount: { increment: 1 } } : {}),
    },
  });

  if (shouldIncrementRetry && nextRetryCount >= MAX_SETTLEMENT_RETRIES) {
    logEvent({
      component: "settlement",
      actorId: "system",
      event: "settlement.max_retries_exhausted",
      outcome: "error",
      requestId,
      details: {
        settlementId: settlement.id,
        orderId: order.id,
        settlementType: settlement.settlementType,
        retryCount: nextRetryCount,
        errorCode,
      },
    });
  } else {
    logEvent({
      component: "settlement",
      actorId: "system",
      event: `settlement.${settlement.settlementType}_${outcomeStatus}`,
      outcome:
        outcomeStatus === "failed" ||
        outcomeStatus === "rejected" ||
        outcomeStatus === "reversed"
          ? "error"
          : "success",
      requestId,
      details: {
        settlementId: settlement.id,
        orderId: order.id,
        retryCount: nextRetryCount,
        errorCode,
      },
    });
  }

  return {
    settlementId: settlement.id,
    orderId: order.id,
    orderStatus: order.status,
    settlementStatus: outcomeStatus,
    providerReferenceId,
    errorCode,
  };
};

const runGatewayAndFinalizeSettlement = async (params: {
  settlement: {
    id: string;
    orderId: string;
    settlementType: SettlementType;
    triggerSource: SettlementTrigger;
    amount: bigint;
    currency: string;
    referenceId: string | null;
    idempotencyKey: string;
    providerReferenceId: string | null;
    retryCount: number;
  };
  gateway: PaymentGatewayAdapter;
  nowFn: () => Date;
  logEvent: (entry: SecurityLogEntry) => void;
  requestId: string;
  payoutEnabled?: boolean;
}): Promise<ExecuteSettlementResult> => {
  const prisma = await loadPrisma();
  const { settlement, gateway, nowFn, logEvent, requestId } = params;

  const order = await prisma.order.findUnique({
    where: { id: settlement.orderId },
    select: {
      id: true,
      orderCode: true,
      status: true,
      listingTitleSnapshot: true,
      requesterUserId: true,
      supplierUserId: true,
      dispute: { select: { id: true } },
      paymentTransactions: {
        where: { status: { in: ["paid", "late_paid"] } },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          paymentId: true,
          paymentSessionId: true,
          paymentRequestId: true,
          providerReferenceId: true,
        },
      },
      supplier: {
        select: {
          supplierProfile: {
            select: {
              verificationStatus: true,
              activeSubmission: {
                select: {
                  status: true,
                  payoutChannel: true,
                  payoutAccountNumber: true,
                  payoutAccountHolder: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (order === null) {
    await prisma.escrowSettlement.update({
      where: { id: settlement.id },
      data: {
        status: "failed",
        lastErrorCode: "ORDER_NOT_FOUND",
        retryCount: { increment: 1 },
      },
    });

    logEvent({
      component: "settlement",
      actorId: "system",
      event: "settlement.order_missing",
      outcome: "error",
      requestId,
      details: { settlementId: settlement.id, orderId: settlement.orderId },
    });

    return {
      settlementId: settlement.id,
      orderId: settlement.orderId,
      orderStatus: "cancelled",
      settlementStatus: "failed",
      providerReferenceId: null,
      errorCode: "ORDER_NOT_FOUND",
    };
  }

  const referenceId =
    settlement.referenceId ??
    buildSettlementReferenceId({
      settlementType: settlement.settlementType,
      orderId: order.id,
    });

  let outcomeStatus: SettlementStatus = "failed";
  let providerReferenceId: string | null = settlement.providerReferenceId;
  let errorCode: string | null = null;

  try {
    if (settlement.providerReferenceId !== null) {
      if (settlement.settlementType === "payout") {
        const statusResult = await gateway.getPayoutStatus({
          payoutId: settlement.providerReferenceId,
          referenceId,
        });

        outcomeStatus = statusResult.status;
        providerReferenceId = statusResult.payoutId;
        errorCode = statusResult.errorCode ?? null;
      } else {
        const statusResult = await gateway.getRefundStatus({
          refundId: settlement.providerReferenceId,
          referenceId,
        });

        outcomeStatus = statusResult.status;
        providerReferenceId = statusResult.refundId;
        errorCode = statusResult.errorCode ?? null;
      }
    } else if (settlement.settlementType === "payout") {
      const payoutResult = await executePayoutWithGateway(
        {
          orderId: order.id,
          orderCode: order.orderCode,
          amount: Number(settlement.amount),
          currency: settlement.currency,
          referenceId,
          idempotencyKey: settlement.idempotencyKey,
          supplierProfile: order.supplier.supplierProfile,
        },
        gateway,
        { payoutEnabled: params.payoutEnabled },
      );

      outcomeStatus = payoutResult.status;
      providerReferenceId = payoutResult.providerReferenceId;
      errorCode = payoutResult.errorCode;
    } else {
      const refundResult = await executeRefundWithGateway(
        {
          orderId: order.id,
          orderCode: order.orderCode,
          amount: Number(settlement.amount),
          currency: settlement.currency,
          referenceId,
          idempotencyKey: settlement.idempotencyKey,
          triggerSource: settlement.triggerSource,
          paymentTransaction: order.paymentTransactions.at(0) ?? null,
        },
        gateway,
      );

      outcomeStatus = refundResult.status;
      providerReferenceId = refundResult.providerReferenceId;
      errorCode = refundResult.errorCode;
    }
  } catch (error) {
    outcomeStatus = "failed";
    errorCode =
      error instanceof Error ? error.name.slice(0, 64) : "PROVIDER_ERROR";
  }

  return await applySettlementOutcome({
    settlement: {
      id: settlement.id,
      orderId: settlement.orderId,
      settlementType: settlement.settlementType,
      triggerSource: settlement.triggerSource,
      retryCount: settlement.retryCount,
    },
    order: {
      id: order.id,
      orderCode: order.orderCode,
      status: order.status,
      listingTitleSnapshot: order.listingTitleSnapshot,
      requesterUserId: order.requesterUserId,
      supplierUserId: order.supplierUserId,
      hasDispute: order.dispute !== null,
    },
    outcomeStatus,
    providerReferenceId,
    referenceId,
    errorCode,
    now: nowFn(),
    logEvent,
    requestId,
  });
};

export const executeSettlementById = async (
  settlementId: string,
  options?: SettlementServiceOptions,
): Promise<ExecuteSettlementResult | null> => {
  const prisma = await loadPrisma();
  const gateway = options?.gateway ?? createPaymentGatewayAdapter();
  const nowFn = options?.now ?? (() => new Date());
  const logEvent = options?.logEvent ?? logSecurityEvent;
  const requestId = options?.requestId ?? "internal";
  const now = nowFn();
  const staleLeaseCutoff = new Date(now.getTime() - CLAIM_LEASE_MS);

  const claimResult = await prisma.$transaction(async (tx) => {
    const existing = await tx.escrowSettlement.findUnique({
      where: { id: settlementId },
      select: {
        id: true,
        orderId: true,
        settlementType: true,
        triggerSource: true,
        amount: true,
        currency: true,
        status: true,
        referenceId: true,
        idempotencyKey: true,
        providerReferenceId: true,
        lastErrorCode: true,
        retryCount: true,
        updatedAt: true,
        order: { select: { status: true } },
      },
    });

    if (existing === null) {
      return null;
    }

    if (
      existing.status === "succeeded" ||
      existing.status === "rejected" ||
      existing.status === "reversed" ||
      existing.status === "manual_review"
    ) {
      return {
        claimed: false as const,
        snapshot: existing,
      };
    }

    if (
      (existing.status === "processing" ||
        existing.status === "pending_compliance") &&
      existing.updatedAt > staleLeaseCutoff
    ) {
      return {
        claimed: false as const,
        snapshot: existing,
      };
    }

    const updated = await tx.escrowSettlement.updateMany({
      where: {
        id: existing.id,
        OR: [
          { status: { in: ["pending", "failed"] } },
          {
            status: { in: ["processing", "pending_compliance"] },
            updatedAt: { lte: staleLeaseCutoff },
          },
        ],
      },
      data: {
        status: "processing",
        updatedAt: now,
      },
    });

    if (updated.count === 0) {
      return {
        claimed: false as const,
        snapshot: existing,
      };
    }

    return {
      claimed: true as const,
      snapshot: existing,
    };
  });

  if (claimResult === null) {
    return null;
  }

  if (!claimResult.claimed) {
    return {
      settlementId: claimResult.snapshot.id,
      orderId: claimResult.snapshot.orderId,
      orderStatus: claimResult.snapshot.order.status,
      settlementStatus: claimResult.snapshot.status,
      providerReferenceId: claimResult.snapshot.providerReferenceId,
      errorCode: claimResult.snapshot.lastErrorCode,
    };
  }

  return await runGatewayAndFinalizeSettlement({
    settlement: {
      id: claimResult.snapshot.id,
      orderId: claimResult.snapshot.orderId,
      settlementType: claimResult.snapshot.settlementType,
      triggerSource: claimResult.snapshot.triggerSource,
      amount: claimResult.snapshot.amount,
      currency: claimResult.snapshot.currency,
      referenceId: claimResult.snapshot.referenceId,
      idempotencyKey: claimResult.snapshot.idempotencyKey,
      providerReferenceId: claimResult.snapshot.providerReferenceId,
      retryCount: claimResult.snapshot.retryCount,
    },
    gateway,
    nowFn,
    logEvent,
    requestId,
    payoutEnabled: options?.payoutEnabled,
  });
};

export const retryPendingSettlements = async (params?: {
  batchSize?: number;
  now?: Date;
  gateway?: PaymentGatewayAdapter;
  logEvent?: (entry: SecurityLogEntry) => void;
  requestId?: string;
  payoutEnabled?: boolean;
}) => {
  const prisma = await loadPrisma();
  const batchSize = params?.batchSize ?? DEFAULT_RETRY_BATCH_SIZE;
  const now = params?.now ?? new Date();
  const gateway = params?.gateway ?? createPaymentGatewayAdapter();
  const logEvent = params?.logEvent ?? logSecurityEvent;
  const requestId = params?.requestId ?? "cron";
  const staleLeaseCutoff = new Date(now.getTime() - CLAIM_LEASE_MS);

  const claimedRows = await prisma.$transaction(async (tx) => {
    const candidates = await tx.$queryRaw<ClaimedSettlementRow[]>`
      SELECT
        id,
        order_id,
        settlement_type,
        trigger_source,
        amount,
        currency,
        status,
        reference_id,
        idempotency_key,
        provider_reference_id,
        retry_count,
        updated_at
      FROM "escrow_settlements"
      WHERE "retry_count" < ${MAX_SETTLEMENT_RETRIES}
        AND (
          "status" = 'pending'
          OR "status" = 'failed'
          OR ("status" = 'processing' AND "updated_at" <= ${staleLeaseCutoff})
        )
      ORDER BY "updated_at" ASC
      LIMIT ${batchSize}
      FOR UPDATE SKIP LOCKED
    `;

    const eligible = candidates.filter((row) =>
      isSettlementEligibleForRetry({
        status: row.status,
        retryCount: Number(row.retry_count),
        updatedAt: new Date(row.updated_at),
        now,
      }),
    );

    if (eligible.length > 0) {
      await tx.escrowSettlement.updateMany({
        where: {
          id: { in: eligible.map((row) => row.id) },
        },
        data: {
          status: "processing",
          updatedAt: now,
        },
      });
    }

    return eligible;
  });

  let processedCount = 0;
  let succeededCount = 0;
  let failedCount = 0;

  for (const row of claimedRows) {
    processedCount += 1;

    try {
      const result = await runGatewayAndFinalizeSettlement({
        settlement: {
          id: row.id,
          orderId: row.order_id,
          settlementType: row.settlement_type,
          triggerSource: row.trigger_source,
          amount: BigInt(row.amount),
          currency: row.currency,
          referenceId: row.reference_id,
          idempotencyKey: row.idempotency_key,
          providerReferenceId: row.provider_reference_id,
          retryCount: Number(row.retry_count),
        },
        gateway,
        nowFn: () => params?.now ?? new Date(),
        logEvent,
        requestId,
        payoutEnabled: params?.payoutEnabled,
      });

      if (result.settlementStatus === "succeeded") {
        succeededCount += 1;
      } else {
        failedCount += 1;
      }
    } catch {
      failedCount += 1;
    }
  }

  return {
    processedCount,
    succeededCount,
    failedCount,
  };
};
