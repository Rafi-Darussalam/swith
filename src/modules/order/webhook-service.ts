import { createHash } from "node:crypto";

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
import type { NormalizedPaymentWebhook } from "./order-schema";
import { createPaymentGatewayAdapter } from "./payment-gateway";
import type { PaymentGatewayAdapter } from "./payment-gateway";
import { executeSettlementById } from "./settlement-service";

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

export interface ProcessPaymentWebhookResult {
  ok: true;
  idempotent: boolean;
}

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

  const payloadSha256 = createHash("sha256")
    .update(rawBody, "utf8")
    .digest("hex");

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

  const orderLookup = await prisma.order.findFirst({
    where:
      payload.orderId !== undefined
        ? { id: payload.orderId }
        : { orderCode: payload.orderCode },
    select: {
      id: true,
      orderCode: true,
      totalAmount: true,
    },
  });

  if (orderLookup === null) {
    throw new DomainError({
      code: "NOT_FOUND",
      httpStatus: HTTP_NOT_FOUND,
      safeMessage: "Pesanan tidak ditemukan.",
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

  // ADR-004 & SR-402-03/05: Fail-closed server-to-server verification before mutating order to paid.
  if (payload.eventType === "payment.succeeded") {
    const verification = await gateway.verifyPaymentStatus({
      provider: payload.provider,
      providerReferenceId: payload.providerReferenceId,
      orderCode: orderLookup.orderCode,
      expectedAmount: Number(orderLookup.totalAmount),
    });

    if (!verification.verified || verification.status !== "paid") {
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

    const matchingTx = await tx.paymentTransaction.findFirst({
      where: {
        orderId: order.id,
        providerReferenceId: payload.providerReferenceId,
      },
      select: { id: true },
    });

    if (matchingTx === null) {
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
          data: { status: "paid", paidAt: now },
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
          data: { status: "late_paid", paidAt: now },
        });

        const refundSettlement = await tx.escrowSettlement.upsert({
          where: { orderId: order.id },
          create: {
            orderId: order.id,
            settlementType: "refund",
            triggerSource: "late_payment_refund",
            amount: order.totalAmount,
            status: "pending",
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
