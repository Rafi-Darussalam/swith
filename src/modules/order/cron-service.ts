import { timingSafeEqual } from "node:crypto";

import type { OrderStatus, SettlementStatus } from "@/generated/prisma/enums";
import { logSecurityEvent } from "@/lib/logger";
import type { SecurityLogEntry } from "@/lib/logger";

import { expireOverduePendingOrderTx } from "./order-expiry";
import { ORDER_AUTO_CONFIRM_WINDOW_MS } from "./order-schema";
import { createPaymentGatewayAdapter } from "./payment-gateway";
import type { PaymentGatewayAdapter } from "./payment-gateway";
import {
  applySettlementOutcome,
  buildSettlementReferenceId,
  executeSettlementById,
  retryPendingSettlements,
} from "./settlement-service";
import { processPaymentWebhook } from "./webhook-service";

const DEFAULT_BATCH_SIZE = 50;
const RECONCILIATION_STALE_MS = 5 * 60 * 1000;
// Stable PostgreSQL advisory lock key for Swith cron tick orchestrator (ADR-009).
const CRON_TICK_ADVISORY_LOCK_KEY = 406_009_001;

export interface CronTickOptions {
  now?: Date;
  batchSize?: number;
  gateway?: PaymentGatewayAdapter;
  logEvent?: (entry: SecurityLogEntry) => void;
  requestId?: string;
}

export interface CronTickSummary {
  skippedDueToLock: boolean;
  expiredOrders: {
    processedCount: number;
    cancelledCount: number;
  };
  autoConfirmOrders: {
    processedCount: number;
    completedCount: number;
    pendingOrFailedCount: number;
  };
  settlementRetries: {
    processedCount: number;
    succeededCount: number;
    failedCount: number;
  };
  reconciliation: {
    checkedPaymentsCount: number;
    reconciledPaymentsCount: number;
    checkedSettlementsCount: number;
    reconciledSettlementsCount: number;
  };
  expiredFreeRequests: {
    expiredCount: number;
  };
  ephemeralCleanup: {
    deletedSessionsCount: number;
    deletedRateLimitBucketsCount: number;
  };
}

const loadPrisma = async () => {
  const { prisma } = await import("@/lib/prisma");

  return prisma;
};

export const verifyInternalCronSecret = (
  secretHeader: string | null,
  expectedSecret?: string,
) => {
  const secret = expectedSecret ?? process.env.CRON_SECRET;

  if (
    secret === undefined ||
    secret.trim().length === 0 ||
    secretHeader === null ||
    secretHeader.trim().length === 0
  ) {
    return false;
  }

  const expectedBuffer = Buffer.from(secret, "utf8");
  const actualBuffer = Buffer.from(secretHeader, "utf8");

  if (expectedBuffer.length !== actualBuffer.length) {
    return false;
  }

  return timingSafeEqual(expectedBuffer, actualBuffer);
};

export const calculateAutoConfirmDeadline = (paidAt: Date) =>
  new Date(paidAt.getTime() + ORDER_AUTO_CONFIRM_WINDOW_MS);

export const isOrderEligibleForAutoConfirm = (params: {
  status: OrderStatus;
  paidAt: Date | null;
  autoConfirmAt?: Date | null;
  hasDispute: boolean;
  settlementStatus: SettlementStatus | null;
  now: Date;
}) => {
  if (params.status !== "paid") {
    return false;
  }

  if (params.hasDispute) {
    return false;
  }

  // US-406 AC 2 & 3: Do not start auto-confirm if ANY settlement already exists
  // (manual confirm or prior auto-confirm already started payout; pending/failed are handled by Job 3 retry).
  if (params.settlementStatus !== null) {
    return false;
  }

  const deadline =
    params.autoConfirmAt ??
    (params.paidAt !== null
      ? calculateAutoConfirmDeadline(params.paidAt)
      : null);

  if (deadline === null) {
    return false;
  }

  return deadline <= params.now;
};

interface OverdueOrderRow {
  id: string;
  order_code: string;
  listing_id: string;
  supplier_user_id: string;
  requester_user_id: string;
  quantity: number;
  listing_title_snapshot: string;
}

export const runOrderPaymentExpiryJob = async (params?: {
  now?: Date;
  batchSize?: number;
}) => {
  const prisma = await loadPrisma();
  const now = params?.now ?? new Date();
  const batchSize = params?.batchSize ?? DEFAULT_BATCH_SIZE;

  const candidates = await prisma.order.findMany({
    where: {
      status: "pending_payment",
      paymentExpiresAt: { lte: now },
    },
    orderBy: [{ paymentExpiresAt: "asc" }, { id: "asc" }],
    take: batchSize,
    select: { id: true },
  });

  let processedCount = 0;
  let cancelledCount = 0;

  for (const candidate of candidates) {
    processedCount += 1;

    const expired = await prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<OverdueOrderRow[]>`
        SELECT
          id,
          order_code,
          listing_id,
          supplier_user_id,
          requester_user_id,
          quantity,
          listing_title_snapshot
        FROM "orders"
        WHERE id = ${candidate.id}::uuid
          AND status = 'pending_payment'
          AND payment_expires_at <= ${now}
        FOR UPDATE SKIP LOCKED
      `;

      const row = rows.at(0);

      if (row === undefined) {
        return false;
      }

      const result = await expireOverduePendingOrderTx(tx, {
        order: {
          id: row.id,
          orderCode: row.order_code,
          listingId: row.listing_id,
          supplierUserId: row.supplier_user_id,
          requesterUserId: row.requester_user_id,
          quantity: Number(row.quantity),
          listingTitleSnapshot: row.listing_title_snapshot,
        },
        now,
      });

      return result.expired;
    });

    if (expired) {
      cancelledCount += 1;
    }
  }

  return {
    processedCount,
    cancelledCount,
  };
};

export const runAutoConfirmOrdersJob = async (params?: {
  now?: Date;
  batchSize?: number;
  gateway?: PaymentGatewayAdapter;
  logEvent?: (entry: SecurityLogEntry) => void;
  requestId?: string;
}) => {
  const prisma = await loadPrisma();
  const now = params?.now ?? new Date();
  const batchSize = params?.batchSize ?? DEFAULT_BATCH_SIZE;
  const gateway = params?.gateway ?? createPaymentGatewayAdapter();
  const logEvent = params?.logEvent ?? logSecurityEvent;
  const requestId = params?.requestId ?? "cron";
  const cutoffPaidAt = new Date(now.getTime() - ORDER_AUTO_CONFIRM_WINDOW_MS);

  const eligibleOrders = await prisma.order.findMany({
    where: {
      status: "paid",
      dispute: null,
      escrowSettlement: null,
      OR: [
        { autoConfirmAt: { lte: now } },
        { autoConfirmAt: null, paidAt: { lte: cutoffPaidAt } },
      ],
    },
    orderBy: [{ autoConfirmAt: "asc" }, { paidAt: "asc" }, { id: "asc" }],
    take: batchSize,
    select: { id: true },
  });

  let processedCount = 0;
  let completedCount = 0;
  let pendingOrFailedCount = 0;

  for (const candidate of eligibleOrders) {
    const settlementId = await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id
        FROM "orders"
        WHERE id = ${candidate.id}::uuid
          AND status = 'paid'
        FOR UPDATE SKIP LOCKED
      `;

      if (locked.length === 0) {
        return null;
      }

      const order = await tx.order.findUnique({
        where: { id: candidate.id },
        select: {
          id: true,
          status: true,
          paidAt: true,
          autoConfirmAt: true,
          totalAmount: true,
          dispute: { select: { id: true } },
          escrowSettlement: { select: { id: true, status: true } },
        },
      });

      if (
        order === null ||
        !isOrderEligibleForAutoConfirm({
          status: order.status,
          paidAt: order.paidAt,
          autoConfirmAt: order.autoConfirmAt,
          hasDispute: order.dispute !== null,
          settlementStatus: order.escrowSettlement?.status ?? null,
          now,
        })
      ) {
        return null;
      }

      const created = await tx.escrowSettlement.create({
        data: {
          orderId: order.id,
          settlementType: "payout",
          triggerSource: "auto_confirm",
          amount: order.totalAmount,
          currency: "IDR",
          status: "pending",
          referenceId: buildSettlementReferenceId({
            settlementType: "payout",
            orderId: order.id,
          }),
          idempotencyKey: `payout:${order.id}`,
        },
        select: { id: true },
      });

      return created.id;
    });

    if (settlementId === null) {
      continue;
    }

    processedCount += 1;

    const result = await executeSettlementById(settlementId, {
      gateway,
      now: () => now,
      logEvent,
      requestId,
    });

    if (result?.settlementStatus === "succeeded") {
      completedCount += 1;
    } else {
      pendingOrFailedCount += 1;
    }
  }

  return {
    processedCount,
    completedCount,
    pendingOrFailedCount,
  };
};

export const runFreeRequestExpiryJob = async (params?: {
  now?: Date;
  batchSize?: number;
}) => {
  const prisma = await loadPrisma();
  const now = params?.now ?? new Date();
  const batchSize = params?.batchSize ?? DEFAULT_BATCH_SIZE;

  const overdueRequests = await prisma.freeRequest.findMany({
    where: {
      status: "pending",
      expiresAt: { lte: now },
    },
    orderBy: [{ expiresAt: "asc" }, { id: "asc" }],
    take: batchSize,
    select: {
      id: true,
      requesterUserId: true,
      listingTitleSnapshot: true,
    },
  });

  let expiredCount = 0;

  for (const request of overdueRequests) {
    const didExpire = await prisma.$transaction(async (tx) => {
      const updated = await tx.freeRequest.updateMany({
        where: {
          id: request.id,
          status: "pending",
          expiresAt: { lte: now },
        },
        data: {
          status: "expired",
        },
      });

      if (updated.count === 0) {
        return false;
      }

      await tx.freeRequestStatusHistory.create({
        data: {
          freeRequestId: request.id,
          actorType: "system",
          fromStatus: "pending",
          toStatus: "expired",
          systemReason: "expired_14d",
        },
      });

      await tx.notification.createMany({
        data: [
          {
            recipientUserId: request.requesterUserId,
            category: "free_request_expired",
            entityType: "free_request",
            entityId: request.id,
            dedupKey: `free_request:${request.id}:expired:requester`,
            title: "Permintaan Barang Gratis Kedaluwarsa",
            body: `Permintaan untuk "${request.listingTitleSnapshot}" telah kedaluwarsa setelah 14 hari tanpa keputusan Pemasok.`,
          },
        ],
        skipDuplicates: true,
      });

      return true;
    });

    if (didExpire) {
      expiredCount += 1;
    }
  }

  return { expiredCount };
};

export const runEphemeralCleanupJob = async (params?: { now?: Date }) => {
  const prisma = await loadPrisma();
  const now = params?.now ?? new Date();

  const [deletedSessions, deletedBuckets] = await Promise.all([
    prisma.session.deleteMany({
      where: { expiresAt: { lt: now } },
    }),
    prisma.rateLimitBucket.deleteMany({
      where: { windowEndsAt: { lt: now } },
    }),
  ]);

  return {
    deletedSessionsCount: deletedSessions.count,
    deletedRateLimitBucketsCount: deletedBuckets.count,
  };
};

export const runPaymentReconciliationJob = async (params?: {
  now?: Date;
  batchSize?: number;
  gateway?: PaymentGatewayAdapter;
  logEvent?: (entry: SecurityLogEntry) => void;
  requestId?: string;
}) => {
  const prisma = await loadPrisma();
  const now = params?.now ?? new Date();
  const batchSize = params?.batchSize ?? DEFAULT_BATCH_SIZE;
  const gateway = params?.gateway ?? createPaymentGatewayAdapter();
  const logEvent = params?.logEvent ?? logSecurityEvent;
  const requestId = params?.requestId ?? "cron-reconciliation";
  const staleCutoff = new Date(now.getTime() - RECONCILIATION_STALE_MS);

  const stalePayments = await prisma.paymentTransaction.findMany({
    where: {
      status: "initiated",
      provider: gateway.provider,
      createdAt: { lte: staleCutoff },
    },
    orderBy: [{ createdAt: "asc" }],
    take: batchSize,
    select: {
      id: true,
      orderId: true,
      referenceId: true,
      provider: true,
      providerReferenceId: true,
      paymentSessionId: true,
      paymentRequestId: true,
      amount: true,
      currency: true,
      order: {
        select: {
          id: true,
          orderCode: true,
          totalAmount: true,
        },
      },
    },
  });

  let checkedPaymentsCount = 0;
  let reconciledPaymentsCount = 0;

  for (const txRow of stalePayments) {
    checkedPaymentsCount += 1;

    if (
      txRow.paymentSessionId === null &&
      txRow.paymentRequestId === null &&
      txRow.providerReferenceId === null
    ) {
      await prisma.paymentTransaction.update({
        where: { id: txRow.id },
        data: {
          status: "failed",
          failureReason: "RECONCILED_NO_PROVIDER_SESSION",
        },
      });
      reconciledPaymentsCount += 1;
      continue;
    }

    const providerRef =
      txRow.paymentSessionId ??
      txRow.providerReferenceId ??
      txRow.paymentRequestId ??
      "";
    const statusResult = await gateway.getPaymentStatus({
      provider: gateway.provider,
      referenceId: txRow.referenceId,
      paymentSessionId: txRow.paymentSessionId,
      paymentRequestId: txRow.paymentRequestId,
      providerReferenceId: providerRef,
      orderCode: txRow.order.orderCode,
      expectedAmount: Number(txRow.order.totalAmount),
      expectedCurrency: txRow.currency,
    });

    if (
      statusResult.verified &&
      statusResult.status === "paid" &&
      statusResult.amount === Number(txRow.order.totalAmount) &&
      (statusResult.currency ?? txRow.currency).toUpperCase() ===
        txRow.currency.toUpperCase()
    ) {
      const eventId = `reconcile:${gateway.provider}:${txRow.id}:paid`;
      const rawBody = JSON.stringify({
        eventId,
        paymentTransactionId: txRow.id,
        referenceId: txRow.referenceId,
      });

      try {
        await processPaymentWebhook(
          {
            rawBody,
            payload: {
              provider: gateway.provider,
              providerEventId: eventId,
              eventType: "payment.succeeded",
              orderId: txRow.orderId,
              orderCode: txRow.order.orderCode,
              referenceId: txRow.referenceId ?? undefined,
              paymentSessionId:
                statusResult.paymentSessionId ??
                txRow.paymentSessionId ??
                undefined,
              paymentRequestId:
                statusResult.paymentRequestId ??
                txRow.paymentRequestId ??
                undefined,
              paymentId: statusResult.paymentId ?? undefined,
              providerReferenceId: providerRef,
              currency: txRow.currency,
              amount: Number(txRow.order.totalAmount),
            },
          },
          { gateway, now: () => now, logEvent, requestId },
        );
        reconciledPaymentsCount += 1;
      } catch (error) {
        logEvent({
          component: "reconciliation",
          actorId: "system",
          event: "reconciliation.payment_sync_failed",
          outcome: "error",
          requestId,
          details: {
            paymentTransactionId: txRow.id,
            errorName: error instanceof Error ? error.name : "UnknownError",
          },
        });
      }
    } else if (
      statusResult.verified &&
      (statusResult.status === "expired" || statusResult.status === "failed")
    ) {
      await prisma.paymentTransaction.update({
        where: { id: txRow.id },
        data: {
          status: statusResult.status,
          failureReason: statusResult.errorCode ?? null,
        },
      });
      reconciledPaymentsCount += 1;
    }
  }

  const staleSettlements = await prisma.escrowSettlement.findMany({
    where: {
      status: { in: ["processing", "pending_compliance"] },
      providerReferenceId: { not: null },
      updatedAt: { lte: staleCutoff },
    },
    orderBy: [{ updatedAt: "asc" }],
    take: batchSize,
    select: {
      id: true,
      orderId: true,
      settlementType: true,
      triggerSource: true,
      referenceId: true,
      providerReferenceId: true,
      status: true,
      retryCount: true,
      order: {
        select: {
          id: true,
          orderCode: true,
          status: true,
          listingTitleSnapshot: true,
          requesterUserId: true,
          supplierUserId: true,
          dispute: { select: { id: true } },
        },
      },
    },
  });

  let checkedSettlementsCount = 0;
  let reconciledSettlementsCount = 0;

  for (const row of staleSettlements) {
    if (row.providerReferenceId === null) {
      continue;
    }

    checkedSettlementsCount += 1;

    try {
      const outcome =
        row.settlementType === "payout"
          ? await gateway.getPayoutStatus({
              payoutId: row.providerReferenceId,
              referenceId: row.referenceId ?? undefined,
            })
          : await gateway.getRefundStatus({
              refundId: row.providerReferenceId,
              referenceId: row.referenceId ?? undefined,
            });

      if (outcome.status !== row.status) {
        await applySettlementOutcome({
          settlement: {
            id: row.id,
            orderId: row.orderId,
            settlementType: row.settlementType,
            triggerSource: row.triggerSource,
            retryCount: row.retryCount,
          },
          order: {
            id: row.order.id,
            orderCode: row.order.orderCode,
            status: row.order.status,
            listingTitleSnapshot: row.order.listingTitleSnapshot,
            requesterUserId: row.order.requesterUserId,
            supplierUserId: row.order.supplierUserId,
            hasDispute: row.order.dispute !== null,
          },
          outcomeStatus: outcome.status,
          providerReferenceId: row.providerReferenceId,
          referenceId: row.referenceId,
          errorCode: outcome.errorCode ?? null,
          now,
          logEvent,
          requestId,
        });
        reconciledSettlementsCount += 1;
      }
    } catch (error) {
      logEvent({
        component: "reconciliation",
        actorId: "system",
        event: "reconciliation.settlement_sync_failed",
        outcome: "error",
        requestId,
        details: {
          settlementId: row.id,
          errorName: error instanceof Error ? error.name : "UnknownError",
        },
      });
    }
  }

  return {
    checkedPaymentsCount,
    reconciledPaymentsCount,
    checkedSettlementsCount,
    reconciledSettlementsCount,
  };
};

export const runCronTick = async (
  options?: CronTickOptions,
): Promise<CronTickSummary> => {
  const prisma = await loadPrisma();
  const now = options?.now ?? new Date();
  const batchSize = options?.batchSize ?? DEFAULT_BATCH_SIZE;
  const gateway = options?.gateway ?? createPaymentGatewayAdapter();
  const logEvent = options?.logEvent ?? logSecurityEvent;
  const requestId = options?.requestId ?? "cron";

  const lockRows = await prisma.$queryRaw<Array<{ acquired: boolean }>>`
    SELECT pg_try_advisory_lock(${CRON_TICK_ADVISORY_LOCK_KEY}) AS "acquired"
  `;
  const acquired = lockRows.at(0)?.acquired === true;

  if (!acquired) {
    return {
      skippedDueToLock: true,
      expiredOrders: { processedCount: 0, cancelledCount: 0 },
      autoConfirmOrders: {
        processedCount: 0,
        completedCount: 0,
        pendingOrFailedCount: 0,
      },
      settlementRetries: {
        processedCount: 0,
        succeededCount: 0,
        failedCount: 0,
      },
      reconciliation: {
        checkedPaymentsCount: 0,
        reconciledPaymentsCount: 0,
        checkedSettlementsCount: 0,
        reconciledSettlementsCount: 0,
      },
      expiredFreeRequests: { expiredCount: 0 },
      ephemeralCleanup: {
        deletedSessionsCount: 0,
        deletedRateLimitBucketsCount: 0,
      },
    };
  }

  try {
    const expiredOrders = await runOrderPaymentExpiryJob({ now, batchSize });
    const autoConfirmOrders = await runAutoConfirmOrdersJob({
      now,
      batchSize,
      gateway,
      logEvent,
      requestId,
    });
    const settlementRetries = await retryPendingSettlements({
      now,
      batchSize,
      gateway,
      logEvent,
      requestId,
    });
    const reconciliation = await runPaymentReconciliationJob({
      now,
      batchSize,
      gateway,
      logEvent,
      requestId,
    });
    const expiredFreeRequests = await runFreeRequestExpiryJob({
      now,
      batchSize,
    });
    const ephemeralCleanup = await runEphemeralCleanupJob({ now });

    const summary: CronTickSummary = {
      skippedDueToLock: false,
      expiredOrders,
      autoConfirmOrders,
      settlementRetries,
      reconciliation,
      expiredFreeRequests,
      ephemeralCleanup,
    };

    logEvent({
      component: "cron",
      actorId: "system",
      event: "cron_tick.completed",
      outcome: "success",
      requestId,
      details: {
        expiredOrdersCancelled: expiredOrders.cancelledCount,
        autoConfirmedCompleted: autoConfirmOrders.completedCount,
        settlementsRetried: settlementRetries.processedCount,
        settlementsSucceeded: settlementRetries.succeededCount,
        reconciledPayments: reconciliation.reconciledPaymentsCount,
        reconciledSettlements: reconciliation.reconciledSettlementsCount,
        expiredFreeRequests: expiredFreeRequests.expiredCount,
      },
    });

    return summary;
  } finally {
    await prisma.$queryRaw`
      SELECT pg_advisory_unlock(${CRON_TICK_ADVISORY_LOCK_KEY})
    `;
  }
};
