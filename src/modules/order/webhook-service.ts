import { createHash } from "node:crypto";

import type { SettlementStatus } from "@/generated/prisma/enums";
import { DomainError } from "@/lib/errors";
import { logSecurityEvent } from "@/lib/logger";
import type { SecurityLogEntry } from "@/lib/logger";

import {
  cancelPendingOrderTx,
  expireOverduePendingOrderTx,
  ORDER_PAYMENT_EXPIRED_CANCEL_REASON,
  ORDER_PAYMENT_FAILED_CANCEL_REASON,
} from "./order-expiry";
import { ORDER_AUTO_CONFIRM_WINDOW_MS } from "./order-schema";
import type {
  NormalizedPaymentWebhook,
  NormalizedPayoutWebhook,
  NormalizedRefundWebhook,
} from "./order-schema";
import { createPaymentGatewayAdapter } from "./payment-gateway";
import type { PaymentGatewayAdapter } from "./payment-gateway";
import {
  applySettlementOutcome,
  buildSettlementReferenceId,
  executeSettlementById,
} from "./settlement-service";

const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;

const isUniqueWebhookViolation = (error: unknown) => {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  const code = "code" in error ? error.code : undefined;

  return code === "P2002" || code === "23505";
};

export interface ProcessWebhookResult {
  ok: true;
  idempotent: boolean;
}

export type ProcessPaymentWebhookResult = ProcessWebhookResult;

export interface ProcessPaymentWebhookOptions {
  gateway?: PaymentGatewayAdapter;
  now?: () => Date;
  logEvent?: (entry: SecurityLogEntry) => void;
  requestId?: string;
}

const loadPrisma = async () => {
  const { prisma } = await import("@/lib/prisma");

  return prisma;
};

const computePayloadSha256 = (rawBody: string) =>
  createHash("sha256").update(rawBody, "utf8").digest("hex");

const resolveMatchingPaymentTransaction = async (
  payload: NormalizedPaymentWebhook,
) => {
  const prisma = await loadPrisma();

  if (payload.orderId !== undefined) {
    const order = await prisma.order.findUnique({
      where: { id: payload.orderId },
      select: {
        id: true,
        orderCode: true,
        totalAmount: true,
      },
    });

    if (order === null) {
      return null;
    }

    const tx = await prisma.paymentTransaction.findFirst({
      where: {
        orderId: order.id,
        OR: [
          { providerReferenceId: payload.providerReferenceId },
          ...(payload.paymentSessionId !== undefined
            ? [{ paymentSessionId: payload.paymentSessionId }]
            : []),
          ...(payload.referenceId !== undefined
            ? [{ referenceId: payload.referenceId }]
            : []),
        ],
      },
      select: {
        id: true,
        referenceId: true,
        currency: true,
        providerReferenceId: true,
        paymentSessionId: true,
        paymentRequestId: true,
        paymentId: true,
      },
    });

    return tx === null ? null : { order, tx };
  }

  const orConditions: Array<Record<string, string>> = [];

  if (payload.paymentSessionId !== undefined) {
    orConditions.push({ paymentSessionId: payload.paymentSessionId });
  }
  if (payload.paymentRequestId !== undefined) {
    orConditions.push({ paymentRequestId: payload.paymentRequestId });
  }
  if (payload.referenceId !== undefined) {
    orConditions.push({ referenceId: payload.referenceId });
  }
  if (payload.providerReferenceId.length > 0) {
    orConditions.push({ providerReferenceId: payload.providerReferenceId });
  }

  if (orConditions.length === 0) {
    return null;
  }

  const tx = await prisma.paymentTransaction.findFirst({
    where: { OR: orConditions },
    select: {
      id: true,
      referenceId: true,
      currency: true,
      providerReferenceId: true,
      paymentSessionId: true,
      paymentRequestId: true,
      paymentId: true,
      order: {
        select: {
          id: true,
          orderCode: true,
          totalAmount: true,
        },
      },
    },
  });

  if (tx === null) {
    return null;
  }

  return {
    order: tx.order,
    tx: {
      id: tx.id,
      referenceId: tx.referenceId,
      currency: tx.currency,
      providerReferenceId: tx.providerReferenceId,
      paymentSessionId: tx.paymentSessionId,
      paymentRequestId: tx.paymentRequestId,
      paymentId: tx.paymentId,
    },
  };
};

export const processPaymentWebhook = async (
  params: {
    rawBody: string;
    payload: NormalizedPaymentWebhook;
  },
  options?: ProcessPaymentWebhookOptions,
): Promise<ProcessPaymentWebhookResult> => {
  const prisma = await loadPrisma();
  const gateway = options?.gateway ?? createPaymentGatewayAdapter();
  const nowFn = options?.now ?? (() => new Date());
  const logEvent = options?.logEvent ?? logSecurityEvent;
  const requestId = options?.requestId ?? "webhook";
  const { rawBody, payload } = params;
  const payloadSha256 = computePayloadSha256(rawBody);

  const alreadyProcessed = await prisma.webhookEvent.findUnique({
    where: {
      provider_providerEventId: {
        provider: payload.provider,
        providerEventId: payload.providerEventId,
      },
    },
    select: { id: true },
  });

  if (alreadyProcessed !== null) {
    return { ok: true, idempotent: true };
  }

  const matched = await resolveMatchingPaymentTransaction(payload);

  if (matched === null) {
    throw new DomainError({
      code: "NOT_FOUND",
      httpStatus: HTTP_NOT_FOUND,
      safeMessage: "Transaksi pembayaran pesanan tidak ditemukan.",
    });
  }

  const { order: orderLookup, tx: txLookup } = matched;

  if (payload.currency.toUpperCase() !== txLookup.currency.toUpperCase()) {
    logEvent({
      component: "webhook",
      actorId: `provider:${payload.provider}`,
      event: "payment_webhook.currency_mismatch",
      outcome: "denied",
      requestId,
      details: {
        orderId: orderLookup.id,
        providerEventId: payload.providerEventId,
      },
    });

    throw new DomainError({
      code: "VALIDATION_ERROR",
      httpStatus: HTTP_BAD_REQUEST,
      safeMessage: "Mata uang pembayaran tidak sesuai.",
    });
  }

  if (BigInt(payload.amount) !== orderLookup.totalAmount) {
    logEvent({
      component: "webhook",
      actorId: `provider:${payload.provider}`,
      event: "payment_webhook.amount_mismatch",
      outcome: "denied",
      requestId,
      details: {
        orderId: orderLookup.id,
        providerEventId: payload.providerEventId,
      },
    });

    throw new DomainError({
      code: "VALIDATION_ERROR",
      httpStatus: HTTP_BAD_REQUEST,
      safeMessage: "Nominal pembayaran tidak sesuai dengan total pesanan.",
    });
  }

  let verifiedPaymentId = payload.paymentId ?? txLookup.paymentId ?? null;
  let verifiedPaymentRequestId =
    payload.paymentRequestId ?? txLookup.paymentRequestId ?? null;
  let verifiedPaymentSessionId =
    payload.paymentSessionId ?? txLookup.paymentSessionId ?? null;

  // ADR-004 & SR-402-03/05: Fail-closed server-to-server verification before mutating order to paid.
  if (payload.eventType === "payment.succeeded") {
    const verification = await gateway.getPaymentStatus({
      provider: payload.provider,
      referenceId: txLookup.referenceId ?? payload.referenceId ?? null,
      paymentSessionId: verifiedPaymentSessionId,
      paymentRequestId: verifiedPaymentRequestId,
      providerReferenceId:
        txLookup.providerReferenceId ?? payload.providerReferenceId,
      orderCode: orderLookup.orderCode,
      expectedAmount: Number(orderLookup.totalAmount),
      expectedCurrency: txLookup.currency,
    });

    const hasRequestMismatch =
      txLookup.paymentRequestId !== null &&
      verification.paymentRequestId !== null &&
      verification.paymentRequestId !== undefined &&
      verification.paymentRequestId !== txLookup.paymentRequestId;

    const hasPaymentIdMismatch =
      payload.paymentId !== undefined &&
      verification.paymentId !== null &&
      verification.paymentId !== undefined &&
      verification.paymentId !== payload.paymentId;

    if (
      !verification.verified ||
      verification.status !== "paid" ||
      hasRequestMismatch ||
      hasPaymentIdMismatch
    ) {
      logEvent({
        component: "webhook",
        actorId: `provider:${payload.provider}`,
        event: "payment_webhook.provider_verification_failed",
        outcome: "denied",
        requestId,
        details: {
          orderId: orderLookup.id,
          providerEventId: payload.providerEventId,
          providerStatus: verification.status,
          errorCode: verification.errorCode ?? null,
        },
      });

      throw new DomainError({
        code: "INVALID_STATE_TRANSITION",
        httpStatus: HTTP_CONFLICT,
        safeMessage:
          "Verifikasi status pembayaran ke penyedia pembayaran gagal.",
      });
    }

    verifiedPaymentId = verification.paymentId ?? verifiedPaymentId;
    verifiedPaymentRequestId =
      verification.paymentRequestId ?? verifiedPaymentRequestId;
    verifiedPaymentSessionId =
      verification.paymentSessionId ?? verifiedPaymentSessionId;
  }

  const now = nowFn();

  const txOutcome = await prisma.$transaction(async (tx) => {
    try {
      await tx.webhookEvent.create({
        data: {
          provider: payload.provider,
          providerEventId: payload.providerEventId,
          eventType: payload.eventType,
          payloadSha256,
        },
      });
    } catch (error) {
      if (isUniqueWebhookViolation(error)) {
        return { idempotent: true as const, lateRefundSettlementId: null };
      }

      throw error;
    }

    await tx.$queryRaw`
      SELECT id FROM "orders" WHERE id = ${orderLookup.id}::uuid FOR UPDATE
    `;

    const order = await tx.order.findUnique({
      where: { id: orderLookup.id },
      select: {
        id: true,
        orderCode: true,
        listingId: true,
        supplierUserId: true,
        requesterUserId: true,
        quantity: true,
        listingTitleSnapshot: true,
        totalAmount: true,
        status: true,
        paymentExpiresAt: true,
      },
    });

    if (order === null) {
      throw new DomainError({
        code: "NOT_FOUND",
        httpStatus: HTTP_NOT_FOUND,
        safeMessage: "Pesanan tidak ditemukan.",
      });
    }

    if (BigInt(payload.amount) !== order.totalAmount) {
      throw new DomainError({
        code: "VALIDATION_ERROR",
        httpStatus: HTTP_BAD_REQUEST,
        safeMessage: "Nominal pembayaran tidak sesuai dengan total pesanan.",
      });
    }

    const matchingTx = await tx.paymentTransaction.findUnique({
      where: { id: txLookup.id },
      select: { id: true, orderId: true },
    });

    if (matchingTx === null || matchingTx.orderId !== order.id) {
      throw new DomainError({
        code: "VALIDATION_ERROR",
        httpStatus: HTTP_BAD_REQUEST,
        safeMessage: "Referensi transaksi provider tidak cocok dengan pesanan.",
      });
    }

    if (payload.eventType === "payment.succeeded") {
      const isPendingAndNotExpired =
        order.status === "pending_payment" && order.paymentExpiresAt > now;

      if (isPendingAndNotExpired) {
        const autoConfirmAt = new Date(
          now.getTime() + ORDER_AUTO_CONFIRM_WINDOW_MS,
        );

        await tx.order.update({
          where: { id: order.id },
          data: {
            status: "paid",
            paidAt: now,
            autoConfirmAt,
          },
        });

        await tx.paymentTransaction.update({
          where: { id: matchingTx.id },
          data: {
            status: "paid",
            paidAt: now,
            ...(verifiedPaymentId !== null
              ? { paymentId: verifiedPaymentId }
              : {}),
            ...(verifiedPaymentRequestId !== null
              ? { paymentRequestId: verifiedPaymentRequestId }
              : {}),
            ...(verifiedPaymentSessionId !== null
              ? { paymentSessionId: verifiedPaymentSessionId }
              : {}),
          },
        });

        await tx.notification.createMany({
          data: [
            {
              recipientUserId: order.requesterUserId,
              category: "order_paid",
              entityType: "order",
              entityId: order.id,
              dedupKey: `order:${order.id}:paid:requester`,
              title: "Pembayaran Berhasil",
              body: `Pembayaran untuk pesanan ${order.orderCode} ("${order.listingTitleSnapshot}") berhasil diterima. Dana ditahan di escrow sampai barang diterima.`,
            },
            {
              recipientUserId: order.supplierUserId,
              category: "order_paid",
              entityType: "order",
              entityId: order.id,
              dedupKey: `order:${order.id}:paid:supplier`,
              title: "Pesanan Telah Dibayar",
              body: `Pesanan ${order.orderCode} ("${order.listingTitleSnapshot}") telah dibayar. Anda dapat berkoordinasi dengan Peminta untuk pengambilan barang.`,
            },
          ],
          skipDuplicates: true,
        });

        return { idempotent: false as const, lateRefundSettlementId: null };
      }

      const isLatePayment =
        order.status === "cancelled" ||
        (order.status === "pending_payment" && order.paymentExpiresAt <= now);

      if (isLatePayment) {
        if (order.status === "pending_payment") {
          await expireOverduePendingOrderTx(tx, { order, now });
        }

        await tx.paymentTransaction.update({
          where: { id: matchingTx.id },
          data: {
            status: "late_paid",
            paidAt: now,
            ...(verifiedPaymentId !== null
              ? { paymentId: verifiedPaymentId }
              : {}),
            ...(verifiedPaymentRequestId !== null
              ? { paymentRequestId: verifiedPaymentRequestId }
              : {}),
            ...(verifiedPaymentSessionId !== null
              ? { paymentSessionId: verifiedPaymentSessionId }
              : {}),
          },
        });

        const refundSettlement = await tx.escrowSettlement.upsert({
          where: { orderId: order.id },
          create: {
            orderId: order.id,
            settlementType: "refund",
            triggerSource: "late_payment_refund",
            amount: order.totalAmount,
            currency: "IDR",
            status: "pending",
            referenceId: buildSettlementReferenceId({
              settlementType: "refund",
              orderId: order.id,
            }),
            idempotencyKey: `late-refund:${order.id}`,
          },
          update: {},
          select: { id: true },
        });

        await tx.notification.createMany({
          data: [
            {
              recipientUserId: order.requesterUserId,
              category: "order_late_payment_refund",
              entityType: "order",
              entityId: order.id,
              dedupKey: `order:${order.id}:late_paid:requester`,
              title: "Pembayaran Terlambat — Proses Pengembalian Dana",
              body: `Pembayaran untuk pesanan ${order.orderCode} diterima setelah pesanan dibatalkan. Proses pengembalian dana otomatis telah dibuat.`,
            },
          ],
          skipDuplicates: true,
        });

        return {
          idempotent: false as const,
          lateRefundSettlementId: refundSettlement.id,
        };
      }

      return { idempotent: false as const, lateRefundSettlementId: null };
    }

    const nextTxStatus =
      payload.eventType === "payment.failed" ? "failed" : "expired";

    if (order.status === "pending_payment") {
      await cancelPendingOrderTx(tx, {
        order,
        now,
        cancelReason:
          payload.eventType === "payment.failed"
            ? ORDER_PAYMENT_FAILED_CANCEL_REASON
            : ORDER_PAYMENT_EXPIRED_CANCEL_REASON,
        paymentTxNextStatus: nextTxStatus,
      });
    } else {
      await tx.paymentTransaction.update({
        where: { id: matchingTx.id },
        data: { status: nextTxStatus },
      });
    }

    return { idempotent: false as const, lateRefundSettlementId: null };
  });

  if (txOutcome.idempotent) {
    return { ok: true, idempotent: true };
  }

  logEvent({
    component: "webhook",
    actorId: `provider:${payload.provider}`,
    event: `payment_webhook.${payload.eventType}`,
    outcome: "success",
    requestId,
    details: {
      orderId: orderLookup.id,
      providerEventId: payload.providerEventId,
      lateRefundSettlementId: txOutcome.lateRefundSettlementId,
    },
  });

  if (txOutcome.lateRefundSettlementId !== null) {
    await executeSettlementById(txOutcome.lateRefundSettlementId, {
      gateway,
      now: nowFn,
      logEvent,
      requestId,
    });
  }

  return { ok: true, idempotent: false };
};

export const processRefundWebhook = async (
  params: {
    rawBody: string;
    payload: NormalizedRefundWebhook;
  },
  options?: ProcessPaymentWebhookOptions,
): Promise<ProcessWebhookResult> => {
  const prisma = await loadPrisma();
  const gateway = options?.gateway ?? createPaymentGatewayAdapter();
  const nowFn = options?.now ?? (() => new Date());
  const logEvent = options?.logEvent ?? logSecurityEvent;
  const requestId = options?.requestId ?? "webhook";
  const { rawBody, payload } = params;
  const payloadSha256 = computePayloadSha256(rawBody);

  const alreadyProcessed = await prisma.webhookEvent.findUnique({
    where: {
      provider_providerEventId: {
        provider: payload.provider,
        providerEventId: payload.providerEventId,
      },
    },
    select: { id: true },
  });

  if (alreadyProcessed !== null) {
    return { ok: true, idempotent: true };
  }

  const settlement = await prisma.escrowSettlement.findFirst({
    where: {
      settlementType: "refund",
      OR: [
        { providerReferenceId: payload.refundId },
        { referenceId: payload.referenceId },
      ],
    },
    select: {
      id: true,
      orderId: true,
      settlementType: true,
      triggerSource: true,
      amount: true,
      currency: true,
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

  if (settlement === null) {
    throw new DomainError({
      code: "NOT_FOUND",
      httpStatus: HTTP_NOT_FOUND,
      safeMessage: "Settlement refund tidak ditemukan.",
    });
  }

  if (
    payload.currency.toUpperCase() !== settlement.currency.toUpperCase() ||
    BigInt(payload.amount) !== settlement.amount
  ) {
    logEvent({
      component: "webhook",
      actorId: `provider:${payload.provider}`,
      event: "refund_webhook.amount_or_currency_mismatch",
      outcome: "denied",
      requestId,
      details: {
        settlementId: settlement.id,
        providerEventId: payload.providerEventId,
      },
    });

    throw new DomainError({
      code: "VALIDATION_ERROR",
      httpStatus: HTTP_BAD_REQUEST,
      safeMessage: "Nominal atau mata uang refund tidak sesuai.",
    });
  }

  let verifiedStatus: SettlementStatus =
    payload.eventType === "refund.succeeded" ? "succeeded" : "failed";
  let verifiedErrorCode = payload.failureCode ?? null;

  if (gateway.provider === "xendit") {
    const verification = await gateway.getRefundStatus({
      refundId: payload.refundId,
      referenceId: payload.referenceId,
    });

    if (verification.status !== verifiedStatus) {
      logEvent({
        component: "webhook",
        actorId: `provider:${payload.provider}`,
        event: "refund_webhook.provider_verification_failed",
        outcome: "denied",
        requestId,
        details: {
          settlementId: settlement.id,
          providerEventId: payload.providerEventId,
          providerStatus: verification.status,
        },
      });

      throw new DomainError({
        code: "INVALID_STATE_TRANSITION",
        httpStatus: HTTP_CONFLICT,
        safeMessage: "Verifikasi status refund ke Xendit tidak cocok.",
      });
    }

    verifiedStatus = verification.status;
    verifiedErrorCode = verification.errorCode ?? verifiedErrorCode;
  }

  try {
    await prisma.webhookEvent.create({
      data: {
        provider: payload.provider,
        providerEventId: payload.providerEventId,
        eventType: payload.eventType,
        payloadSha256,
      },
    });
  } catch (error) {
    if (isUniqueWebhookViolation(error)) {
      return { ok: true, idempotent: true };
    }

    throw error;
  }

  if (settlement.status === "succeeded") {
    return { ok: true, idempotent: true };
  }

  await applySettlementOutcome({
    settlement: {
      id: settlement.id,
      orderId: settlement.orderId,
      settlementType: settlement.settlementType,
      triggerSource: settlement.triggerSource,
      retryCount: settlement.retryCount,
    },
    order: {
      id: settlement.order.id,
      orderCode: settlement.order.orderCode,
      status: settlement.order.status,
      listingTitleSnapshot: settlement.order.listingTitleSnapshot,
      requesterUserId: settlement.order.requesterUserId,
      supplierUserId: settlement.order.supplierUserId,
      hasDispute: settlement.order.dispute !== null,
    },
    outcomeStatus: verifiedStatus,
    providerReferenceId: payload.refundId,
    referenceId: payload.referenceId,
    errorCode: verifiedErrorCode,
    now: nowFn(),
    logEvent,
    requestId,
  });

  return { ok: true, idempotent: false };
};

const PAYOUT_EVENT_STATUS_MAP: Record<
  NormalizedPayoutWebhook["eventType"],
  SettlementStatus
> = {
  "v3_payout.succeeded": "succeeded",
  "v3_payout.pending_compliance": "pending_compliance",
  "v3_payout.failed": "failed",
  "v3_payout.rejected": "rejected",
  "v3_payout.reversed": "reversed",
};

export const processPayoutWebhook = async (
  params: {
    rawBody: string;
    payload: NormalizedPayoutWebhook;
  },
  options?: ProcessPaymentWebhookOptions,
): Promise<ProcessWebhookResult> => {
  const prisma = await loadPrisma();
  const gateway = options?.gateway ?? createPaymentGatewayAdapter();
  const nowFn = options?.now ?? (() => new Date());
  const logEvent = options?.logEvent ?? logSecurityEvent;
  const requestId = options?.requestId ?? "webhook";
  const { rawBody, payload } = params;
  const payloadSha256 = computePayloadSha256(rawBody);

  const alreadyProcessed = await prisma.webhookEvent.findUnique({
    where: {
      provider_providerEventId: {
        provider: payload.provider,
        providerEventId: payload.providerEventId,
      },
    },
    select: { id: true },
  });

  if (alreadyProcessed !== null) {
    return { ok: true, idempotent: true };
  }

  const settlement = await prisma.escrowSettlement.findFirst({
    where: {
      settlementType: "payout",
      OR: [
        { providerReferenceId: payload.payoutId },
        { referenceId: payload.referenceId },
      ],
    },
    select: {
      id: true,
      orderId: true,
      settlementType: true,
      triggerSource: true,
      amount: true,
      currency: true,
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

  if (settlement === null) {
    throw new DomainError({
      code: "NOT_FOUND",
      httpStatus: HTTP_NOT_FOUND,
      safeMessage: "Settlement payout tidak ditemukan.",
    });
  }

  if (
    payload.currency !== undefined &&
    payload.currency.toUpperCase() !== settlement.currency.toUpperCase()
  ) {
    throw new DomainError({
      code: "VALIDATION_ERROR",
      httpStatus: HTTP_BAD_REQUEST,
      safeMessage: "Mata uang payout tidak sesuai.",
    });
  }

  if (
    payload.amount !== undefined &&
    BigInt(payload.amount) !== settlement.amount
  ) {
    throw new DomainError({
      code: "VALIDATION_ERROR",
      httpStatus: HTTP_BAD_REQUEST,
      safeMessage: "Nominal payout tidak sesuai.",
    });
  }

  let verifiedStatus = PAYOUT_EVENT_STATUS_MAP[payload.eventType];
  let verifiedErrorCode = payload.failureCode ?? null;

  if (gateway.provider === "xendit") {
    const verification = await gateway.getPayoutStatus({
      payoutId: payload.payoutId,
      referenceId: payload.referenceId,
    });

    if (verification.status !== verifiedStatus) {
      logEvent({
        component: "webhook",
        actorId: `provider:${payload.provider}`,
        event: "payout_webhook.provider_verification_failed",
        outcome: "denied",
        requestId,
        details: {
          settlementId: settlement.id,
          providerEventId: payload.providerEventId,
          providerStatus: verification.status,
        },
      });

      throw new DomainError({
        code: "INVALID_STATE_TRANSITION",
        httpStatus: HTTP_CONFLICT,
        safeMessage: "Verifikasi status payout ke Xendit tidak cocok.",
      });
    }

    verifiedStatus = verification.status;
    verifiedErrorCode = verification.errorCode ?? verifiedErrorCode;
  }

  try {
    await prisma.webhookEvent.create({
      data: {
        provider: payload.provider,
        providerEventId: payload.providerEventId,
        eventType: payload.eventType,
        payloadSha256,
      },
    });
  } catch (error) {
    if (isUniqueWebhookViolation(error)) {
      return { ok: true, idempotent: true };
    }

    throw error;
  }

  if (settlement.status === "succeeded" && verifiedStatus !== "reversed") {
    return { ok: true, idempotent: true };
  }

  await applySettlementOutcome({
    settlement: {
      id: settlement.id,
      orderId: settlement.orderId,
      settlementType: settlement.settlementType,
      triggerSource: settlement.triggerSource,
      retryCount: settlement.retryCount,
    },
    order: {
      id: settlement.order.id,
      orderCode: settlement.order.orderCode,
      status: settlement.order.status,
      listingTitleSnapshot: settlement.order.listingTitleSnapshot,
      requesterUserId: settlement.order.requesterUserId,
      supplierUserId: settlement.order.supplierUserId,
      hasDispute: settlement.order.dispute !== null,
    },
    outcomeStatus: verifiedStatus,
    providerReferenceId: payload.payoutId,
    referenceId: payload.referenceId,
    errorCode: verifiedErrorCode,
    now: nowFn(),
    logEvent,
    requestId,
  });

  return { ok: true, idempotent: false };
};
