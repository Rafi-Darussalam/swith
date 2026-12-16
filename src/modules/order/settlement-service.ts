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
  status: SettlementStatus;
  idempotency_key: string;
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
}

const loadPrisma = async () => {
  const { prisma } = await import("@/lib/prisma");

  return prisma;
};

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

const runGatewayAndFinalizeSettlement = async (params: {
  settlement: {
    id: string;
    orderId: string;
    settlementType: SettlementType;
    triggerSource: SettlementTrigger;
    amount: bigint;
    idempotencyKey: string;
    retryCount: number;
  };
  gateway: PaymentGatewayAdapter;
  nowFn: () => Date;
  logEvent: (entry: SecurityLogEntry) => void;
  requestId: string;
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
      paymentTransactions: {
        where: { status: { in: ["paid", "late_paid"] } },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { providerReferenceId: true },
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

  const gatewayInput = {
    orderId: order.id,
    orderCode: order.orderCode,
    amount: Number(settlement.amount),
    idempotencyKey: settlement.idempotencyKey,
    providerPaymentReferenceId:
      order.paymentTransactions.at(0)?.providerReferenceId ?? null,
  };

  let gatewayStatus: "succeeded" | "processing" | "failed" = "failed";
  let providerReferenceId: string | null = null;
  let errorCode: string | null = null;

  try {
    const result =
      settlement.settlementType === "payout"
        ? await gateway.triggerPayout(gatewayInput)
        : await gateway.triggerRefund(gatewayInput);

    gatewayStatus = result.status;
    providerReferenceId = result.providerReferenceId;
    errorCode = result.errorCode ?? null;
  } catch (error) {
    gatewayStatus = "failed";
    errorCode =
      error instanceof Error ? error.name.slice(0, 64) : "PROVIDER_ERROR";
  }

  const settledAt = nowFn();

  if (gatewayStatus === "succeeded") {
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
          providerReferenceId,
          lastErrorCode: null,
          settledAt,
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
            ...(nextOrderStatus === "completed"
              ? { completedAt: settledAt }
              : {}),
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

  const nextRetryCount =
    gatewayStatus === "failed"
      ? settlement.retryCount + 1
      : settlement.retryCount;

  await prisma.escrowSettlement.update({
    where: { id: settlement.id },
    data: {
      status: gatewayStatus,
      ...(providerReferenceId !== null ? { providerReferenceId } : {}),
      lastErrorCode: errorCode,
      ...(gatewayStatus === "failed" ? { retryCount: { increment: 1 } } : {}),
    },
  });

  if (nextRetryCount >= MAX_SETTLEMENT_RETRIES) {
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
      event: `settlement.${settlement.settlementType}_${gatewayStatus}`,
      outcome: gatewayStatus === "failed" ? "error" : "success",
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
    settlementStatus: gatewayStatus,
    providerReferenceId,
    errorCode,
  };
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
        status: true,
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

    if (existing.status === "succeeded") {
      return {
        claimed: false as const,
        snapshot: existing,
      };
    }

    if (
      existing.status === "processing" &&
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
            status: "processing",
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
      idempotencyKey: claimResult.snapshot.idempotencyKey,
      retryCount: claimResult.snapshot.retryCount,
    },
    gateway,
    nowFn,
    logEvent,
    requestId,
  });
};

export const retryPendingSettlements = async (params?: {
  batchSize?: number;
  now?: Date;
  gateway?: PaymentGatewayAdapter;
  logEvent?: (entry: SecurityLogEntry) => void;
  requestId?: string;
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
        status,
        idempotency_key,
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
          idempotencyKey: row.idempotency_key,
          retryCount: Number(row.retry_count),
        },
        gateway,
        nowFn: () => params?.now ?? new Date(),
        logEvent,
        requestId,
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
