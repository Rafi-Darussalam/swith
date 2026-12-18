import type { OrderStatus } from "@/generated/prisma/enums";
import { DomainError } from "@/lib/errors";
import { logSecurityEvent } from "@/lib/logger";
import type { SecurityLogEntry } from "@/lib/logger";
import { lockListingsByIdsTx } from "@/modules/listing/listing-stock";
import type { AppUserRole } from "@/shared/schemas/auth.schema";

import {
  cancelPendingOrderTx,
  expireOverduePendingOrderTx,
  ORDER_MANUAL_CANCEL_DEFAULT_REASON,
} from "./order-expiry";
import {
  listOrdersQuerySchema,
  listRequesterOrdersQuerySchema,
} from "./order-schema";
import type {
  CancelOrderInput,
  CancelOrderOutput,
  ConfirmOrderReceiptInput,
  ConfirmOrderReceiptOutput,
  InitiateOrderPaymentInput,
  InitiateOrderPaymentOutput,
  ListOrdersQueryInput,
  ListRequesterOrdersQueryInput,
  OrderDetailOutput,
  PaginatedResult,
  RequesterOrderListItem,
  SupplierOrderListItem,
} from "./order-schema";
import {
  createPaymentGatewayAdapter,
  resolveAppBaseUrl,
} from "./payment-gateway";
import type { PaymentGatewayAdapter } from "./payment-gateway";
import {
  buildSettlementReferenceId,
  executeSettlementById,
} from "./settlement-service";

const HTTP_BAD_REQUEST = 400;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;

const WHATSAPP_VISIBLE_STATUSES = new Set<OrderStatus>([
  "paid",
  "completed",
  "disputed",
  "refunded",
]);

export interface OrderLifecycleActor {
  userId: string;
  role: AppUserRole;
}

export interface OrderLifecycleOptions {
  gateway?: PaymentGatewayAdapter;
  now?: () => Date;
  logEvent?: (entry: SecurityLogEntry) => void;
  requestId?: string;
}

const loadPrisma = async () => {
  const { prisma } = await import("@/lib/prisma");

  return prisma;
};

export const buildCounterpartyWhatsappUrl = (params: {
  orderStatus: OrderStatus;
  phoneNumber: string | null | undefined;
  orderCode: string;
  listingTitle: string;
}): string | null => {
  if (!WHATSAPP_VISIBLE_STATUSES.has(params.orderStatus)) {
    return null;
  }

  if (
    params.phoneNumber === null ||
    params.phoneNumber === undefined ||
    params.phoneNumber.trim().length === 0
  ) {
    return null;
  }

  const digits = params.phoneNumber.replace(/\D/gu, "");

  if (digits.length < 10) {
    return null;
  }

  const text = `Halo, saya ingin berkoordinasi mengenai pesanan ${params.orderCode} (${params.listingTitle}) di Swith.`;

  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
};

export const initiateOrderPayment = async (
  actor: OrderLifecycleActor,
  input: InitiateOrderPaymentInput,
  options?: OrderLifecycleOptions,
): Promise<InitiateOrderPaymentOutput> => {
  const logEvent = options?.logEvent ?? logSecurityEvent;
  const requestId = options?.requestId ?? "internal";
  const nowFn = options?.now ?? (() => new Date());
  const gateway = options?.gateway ?? createPaymentGatewayAdapter();

  if (actor.role !== "peminta") {
    logEvent({
      component: "order",
      actorId: actor.userId,
      event: "initiate_payment.forbidden_role",
      outcome: "denied",
      requestId,
      details: { role: actor.role, orderId: input.orderId },
    });

    throw new DomainError({
      code: "FORBIDDEN",
      httpStatus: HTTP_FORBIDDEN,
      safeMessage: "Hanya Peminta yang dapat memulai pembayaran pesanan.",
    });
  }

  const prisma = await loadPrisma();
  const now = nowFn();

  const prepared = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM "orders" WHERE id = ${input.orderId}::uuid FOR UPDATE
    `;

    const order = await tx.order.findUnique({
      where: { id: input.orderId },
      select: {
        id: true,
        orderCode: true,
        listingId: true,
        supplierUserId: true,
        requesterUserId: true,
        quantity: true,
        listingTitleSnapshot: true,
        requesterNameSnapshot: true,
        requesterWhatsappSnapshot: true,
        status: true,
        totalAmount: true,
        paymentExpiresAt: true,
        requester: {
          select: { email: true },
        },
        paymentTransactions: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            status: true,
            providerReferenceId: true,
            paymentSessionId: true,
            checkoutUrl: true,
            paymentLinkUrl: true,
          },
        },
      },
    });

    if (order === null || order.requesterUserId !== actor.userId) {
      logEvent({
        component: "order",
        actorId: actor.userId,
        event: "initiate_payment.not_found_or_not_owner",
        outcome: "denied",
        requestId,
        details: { orderId: input.orderId },
      });

      throw new DomainError({
        code: "NOT_FOUND",
        httpStatus: HTTP_NOT_FOUND,
        safeMessage: "Pesanan tidak ditemukan.",
      });
    }

    if (order.status === "pending_payment" && order.paymentExpiresAt <= now) {
      await lockListingsByIdsTx(tx, [order.listingId]);
      await expireOverduePendingOrderTx(tx, { order, now });

      throw new DomainError({
        code: "INVALID_STATE_TRANSITION",
        httpStatus: HTTP_CONFLICT,
        safeMessage:
          "Batas waktu pembayaran telah berakhir dan pesanan dibatalkan otomatis.",
      });
    }

    if (order.status !== "pending_payment") {
      throw new DomainError({
        code: "INVALID_STATE_TRANSITION",
        httpStatus: HTTP_CONFLICT,
        safeMessage: "Pesanan tidak dalam status menunggu pembayaran.",
      });
    }

    const activeInitiated = order.paymentTransactions.find(
      (txRow) =>
        txRow.status === "initiated" &&
        (txRow.paymentLinkUrl !== null || txRow.checkoutUrl !== null) &&
        (txRow.paymentSessionId !== null || txRow.providerReferenceId !== null),
    );

    if (activeInitiated !== undefined) {
      return {
        reused: true as const,
        orderId: order.id,
        paymentTransactionId: activeInitiated.id,
        providerReferenceId:
          activeInitiated.paymentSessionId ??
          activeInitiated.providerReferenceId ??
          "",
        checkoutUrl:
          activeInitiated.paymentLinkUrl ?? activeInitiated.checkoutUrl ?? "",
      };
    }

    const inflightInitiated = order.paymentTransactions.find(
      (txRow) => txRow.status === "initiated",
    );

    if (inflightInitiated !== undefined) {
      throw new DomainError({
        code: "INVALID_STATE_TRANSITION",
        httpStatus: HTTP_CONFLICT,
        safeMessage:
          "Permintaan pembayaran sebelumnya sedang diproses atau menunggu rekonsiliasi. Silakan muat ulang dalam beberapa saat.",
      });
    }

    const attemptNumber = order.paymentTransactions.length + 1;
    const referenceId = `${order.orderCode}-ATT-${attemptNumber}`;
    const idempotencyKey = `pay:${order.id}:${attemptNumber}`;

    const attemptRecord = await tx.paymentTransaction.create({
      data: {
        orderId: order.id,
        referenceId,
        provider: gateway.provider,
        idempotencyKey,
        amount: order.totalAmount,
        currency: "IDR",
        status: "initiated",
      },
      select: { id: true },
    });

    return {
      reused: false as const,
      paymentTransactionId: attemptRecord.id,
      orderId: order.id,
      orderCode: order.orderCode,
      referenceId,
      listingTitle: order.listingTitleSnapshot,
      amount: order.totalAmount,
      idempotencyKey,
      customer: {
        referenceId: order.requesterUserId,
        name: order.requesterNameSnapshot,
        email: order.requester.email,
        phoneNumber: order.requesterWhatsappSnapshot.startsWith("+")
          ? order.requesterWhatsappSnapshot
          : `+${order.requesterWhatsappSnapshot}`,
      },
    };
  });

  if (prepared.reused) {
    return {
      orderId: prepared.orderId,
      paymentTransactionId: prepared.paymentTransactionId,
      providerReferenceId: prepared.providerReferenceId,
      checkoutUrl: prepared.checkoutUrl,
    };
  }

  const appBaseUrl = resolveAppBaseUrl();
  let session: Awaited<
    ReturnType<PaymentGatewayAdapter["createCheckoutSession"]>
  >;

  try {
    session = await gateway.createCheckoutSession({
      orderId: prepared.orderId,
      orderCode: prepared.orderCode,
      referenceId: prepared.referenceId,
      listingTitle: prepared.listingTitle,
      amount: Number(prepared.amount),
      currency: "IDR",
      idempotencyKey: prepared.idempotencyKey,
      successReturnUrl: `${appBaseUrl}/orders/${prepared.orderId}?payment=return`,
      cancelReturnUrl: `${appBaseUrl}/orders/${prepared.orderId}?payment=cancelled`,
      customer: prepared.customer,
    });
  } catch (error) {
    const safeReason =
      error instanceof Error
        ? error.name.slice(0, 64)
        : "CHECKOUT_SESSION_FAILED";

    try {
      await prisma.paymentTransaction.update({
        where: { id: prepared.paymentTransactionId },
        data: {
          status: "failed",
          failureReason: safeReason,
        },
      });
    } catch {
      // Preserve original provider error if updating attempt status also fails.
    }

    logEvent({
      component: "order",
      actorId: actor.userId,
      event: "initiate_payment.gateway_failed",
      outcome: "error",
      requestId,
      details: {
        orderId: prepared.orderId,
        paymentTransactionId: prepared.paymentTransactionId,
        referenceId: prepared.referenceId,
        errorCode: safeReason,
      },
    });

    throw new DomainError({
      code: "INTERNAL_ERROR",
      httpStatus: 502,
      safeMessage:
        "Gagal membuat sesi pembayaran pada penyedia pembayaran. Silakan coba lagi.",
    });
  }

  try {
    const updatedTx = await prisma.paymentTransaction.update({
      where: { id: prepared.paymentTransactionId },
      data: {
        provider: session.provider,
        providerReferenceId: session.providerReferenceId,
        paymentSessionId: session.paymentSessionId,
        paymentRequestId: session.paymentRequestId,
        paymentId: session.paymentId,
        paymentLinkUrl: session.paymentLinkUrl,
        checkoutUrl: session.checkoutUrl,
      },
      select: {
        id: true,
        providerReferenceId: true,
        checkoutUrl: true,
      },
    });

    logEvent({
      component: "order",
      actorId: actor.userId,
      event: "initiate_payment.created",
      outcome: "success",
      requestId,
      details: {
        orderId: prepared.orderId,
        provider: session.provider,
        paymentTransactionId: updatedTx.id,
        referenceId: prepared.referenceId,
      },
    });

    return {
      orderId: prepared.orderId,
      paymentTransactionId: updatedTx.id,
      providerReferenceId:
        updatedTx.providerReferenceId ?? session.providerReferenceId,
      checkoutUrl: updatedTx.checkoutUrl ?? session.checkoutUrl,
    };
  } catch (error) {
    logEvent({
      component: "order",
      actorId: actor.userId,
      event: "initiate_payment.persist_response_failed",
      outcome: "error",
      requestId,
      details: {
        orderId: prepared.orderId,
        paymentTransactionId: prepared.paymentTransactionId,
        referenceId: prepared.referenceId,
        paymentSessionId: session.paymentSessionId,
        errorName: error instanceof Error ? error.name : "UnknownError",
      },
    });

    throw new DomainError({
      code: "INTERNAL_ERROR",
      httpStatus: 500,
      safeMessage:
        "Sesi pembayaran dibuat, namun gagal menyimpan respons. Sistem akan melakukan rekonsiliasi.",
    });
  }
};

export const cancelOrder = async (
  actor: OrderLifecycleActor,
  input: CancelOrderInput,
  options?: OrderLifecycleOptions,
): Promise<CancelOrderOutput> => {
  const logEvent = options?.logEvent ?? logSecurityEvent;
  const requestId = options?.requestId ?? "internal";
  const nowFn = options?.now ?? (() => new Date());

  if (actor.role !== "peminta") {
    logEvent({
      component: "order",
      actorId: actor.userId,
      event: "cancel_order.forbidden_role",
      outcome: "denied",
      requestId,
      details: { role: actor.role, orderId: input.orderId },
    });

    throw new DomainError({
      code: "FORBIDDEN",
      httpStatus: HTTP_FORBIDDEN,
      safeMessage: "Hanya Peminta yang dapat membatalkan pesanan.",
    });
  }

  const prisma = await loadPrisma();
  const now = nowFn();
  const reason =
    input.reason !== undefined && input.reason.trim().length > 0
      ? input.reason.trim()
      : ORDER_MANUAL_CANCEL_DEFAULT_REASON;

  const cancelled = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM "orders" WHERE id = ${input.orderId}::uuid FOR UPDATE
    `;

    const order = await tx.order.findUnique({
      where: { id: input.orderId },
      select: {
        id: true,
        orderCode: true,
        listingId: true,
        supplierUserId: true,
        requesterUserId: true,
        quantity: true,
        listingTitleSnapshot: true,
        status: true,
      },
    });

    if (order === null || order.requesterUserId !== actor.userId) {
      logEvent({
        component: "order",
        actorId: actor.userId,
        event: "cancel_order.not_found_or_not_owner",
        outcome: "denied",
        requestId,
        details: { orderId: input.orderId },
      });

      throw new DomainError({
        code: "NOT_FOUND",
        httpStatus: HTTP_NOT_FOUND,
        safeMessage: "Pesanan tidak ditemukan.",
      });
    }

    if (order.status !== "pending_payment") {
      throw new DomainError({
        code: "INVALID_STATE_TRANSITION",
        httpStatus: HTTP_CONFLICT,
        safeMessage:
          "Pesanan hanya dapat dibatalkan saat masih menunggu pembayaran.",
      });
    }

    await lockListingsByIdsTx(tx, [order.listingId]);

    const result = await cancelPendingOrderTx(tx, {
      order,
      now,
      cancelReason: reason,
      paymentTxNextStatus: "expired",
    });

    if (!result.cancelled) {
      throw new DomainError({
        code: "INVALID_STATE_TRANSITION",
        httpStatus: HTTP_CONFLICT,
        safeMessage:
          "Pesanan hanya dapat dibatalkan saat masih menunggu pembayaran.",
      });
    }

    return {
      orderId: order.id,
      status: "cancelled" as const,
      cancelledAt: now.toISOString(),
    };
  });

  logEvent({
    component: "order",
    actorId: actor.userId,
    event: "cancel_order.cancelled",
    outcome: "success",
    requestId,
    details: { orderId: cancelled.orderId },
  });

  return cancelled;
};

export const confirmOrderReceipt = async (
  actor: OrderLifecycleActor,
  input: ConfirmOrderReceiptInput,
  options?: OrderLifecycleOptions,
): Promise<ConfirmOrderReceiptOutput> => {
  const logEvent = options?.logEvent ?? logSecurityEvent;
  const requestId = options?.requestId ?? "internal";
  const nowFn = options?.now ?? (() => new Date());
  const gateway = options?.gateway ?? createPaymentGatewayAdapter();

  if (actor.role !== "peminta") {
    logEvent({
      component: "order",
      actorId: actor.userId,
      event: "confirm_receipt.forbidden_role",
      outcome: "denied",
      requestId,
      details: { role: actor.role, orderId: input.orderId },
    });

    throw new DomainError({
      code: "FORBIDDEN",
      httpStatus: HTTP_FORBIDDEN,
      safeMessage: "Hanya Peminta yang dapat mengonfirmasi penerimaan barang.",
    });
  }

  const prisma = await loadPrisma();

  const settlementRef = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM "orders" WHERE id = ${input.orderId}::uuid FOR UPDATE
    `;

    const order = await tx.order.findUnique({
      where: { id: input.orderId },
      select: {
        id: true,
        requesterUserId: true,
        status: true,
        totalAmount: true,
        dispute: { select: { id: true } },
        escrowSettlement: {
          select: {
            id: true,
            settlementType: true,
            status: true,
          },
        },
      },
    });

    if (order === null || order.requesterUserId !== actor.userId) {
      logEvent({
        component: "order",
        actorId: actor.userId,
        event: "confirm_receipt.not_found_or_not_owner",
        outcome: "denied",
        requestId,
        details: { orderId: input.orderId },
      });

      throw new DomainError({
        code: "NOT_FOUND",
        httpStatus: HTTP_NOT_FOUND,
        safeMessage: "Pesanan tidak ditemukan.",
      });
    }

    if (order.status === "completed") {
      return {
        alreadyCompleted: true as const,
        orderId: order.id,
        settlementId: order.escrowSettlement?.id ?? null,
      };
    }

    if (order.status !== "paid") {
      throw new DomainError({
        code: "INVALID_STATE_TRANSITION",
        httpStatus: HTTP_CONFLICT,
        safeMessage:
          "Konfirmasi penerimaan hanya dapat dilakukan untuk pesanan berstatus dibayar.",
      });
    }

    if (order.dispute !== null) {
      throw new DomainError({
        code: "INVALID_STATE_TRANSITION",
        httpStatus: HTTP_CONFLICT,
        safeMessage:
          "Pesanan sedang dalam sengketa dan tidak dapat dikonfirmasi.",
      });
    }

    if (order.escrowSettlement !== null) {
      if (order.escrowSettlement.settlementType !== "payout") {
        throw new DomainError({
          code: "INVALID_STATE_TRANSITION",
          httpStatus: HTTP_CONFLICT,
          safeMessage:
            "Pesanan memiliki proses refund dan tidak dapat dikonfirmasi untuk payout.",
        });
      }

      return {
        alreadyCompleted: false as const,
        orderId: order.id,
        settlementId: order.escrowSettlement.id,
      };
    }

    const created = await tx.escrowSettlement.create({
      data: {
        orderId: order.id,
        settlementType: "payout",
        triggerSource: "manual_confirm",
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

    return {
      alreadyCompleted: false as const,
      orderId: order.id,
      settlementId: created.id,
    };
  });

  if (settlementRef.alreadyCompleted) {
    return {
      orderId: settlementRef.orderId,
      status: "completed",
      settlementStatus: "succeeded",
    };
  }

  // Call payment gateway OUTSIDE DB transaction (003-data-integrity-and-constraints.md Rule 4).
  const result = await executeSettlementById(settlementRef.settlementId, {
    gateway,
    now: nowFn,
    logEvent,
    requestId,
  });

  const finalOrderStatus =
    result?.orderStatus === "completed" ? "completed" : "paid";

  logEvent({
    component: "order",
    actorId: actor.userId,
    event: "confirm_receipt.processed",
    outcome: "success",
    requestId,
    details: {
      orderId: settlementRef.orderId,
      orderStatus: finalOrderStatus,
      settlementStatus: result?.settlementStatus ?? "pending",
    },
  });

  return {
    orderId: settlementRef.orderId,
    status: finalOrderStatus,
    settlementStatus: result?.settlementStatus ?? "pending",
  };
};

export const getOrderDetail = async (
  actor: OrderLifecycleActor,
  orderId: string,
  options?: OrderLifecycleOptions,
): Promise<OrderDetailOutput> => {
  const logEvent = options?.logEvent ?? logSecurityEvent;
  const requestId = options?.requestId ?? "internal";
  const prisma = await loadPrisma();

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      orderCode: true,
      listingId: true,
      supplierUserId: true,
      requesterUserId: true,
      status: true,
      quantity: true,
      unitPriceSnapshot: true,
      totalAmount: true,
      listingTitleSnapshot: true,
      listingUnitSnapshot: true,
      requesterNameSnapshot: true,
      requesterTypeSnapshot: true,
      requesterRegencyNameSnapshot: true,
      requesterDistrictNameSnapshot: true,
      requesterWhatsappSnapshot: true,
      paymentExpiresAt: true,
      paidAt: true,
      autoConfirmAt: true,
      completedAt: true,
      cancelledAt: true,
      cancelReason: true,
      createdAt: true,
      supplier: {
        select: {
          supplierProfile: {
            select: {
              activeSubmission: {
                select: {
                  businessName: true,
                  whatsappNumber: true,
                },
              },
            },
          },
        },
      },
      escrowSettlement: {
        select: {
          settlementType: true,
          triggerSource: true,
          status: true,
          retryCount: true,
          settledAt: true,
        },
      },
      dispute: {
        select: {
          id: true,
          reason: true,
          decision: true,
          decisionNote: true,
          decidedAt: true,
          createdAt: true,
        },
      },
    },
  });

  const isAllowed =
    order !== null &&
    (actor.role === "admin" ||
      order.requesterUserId === actor.userId ||
      order.supplierUserId === actor.userId);

  if (!isAllowed) {
    logEvent({
      component: "order",
      actorId: actor.userId,
      event: "get_order_detail.not_found_or_denied",
      outcome: "denied",
      requestId,
      details: { orderId },
    });

    throw new DomainError({
      code: "NOT_FOUND",
      httpStatus: HTTP_NOT_FOUND,
      safeMessage: "Pesanan tidak ditemukan.",
    });
  }

  let counterpartyWhatsappUrl: string | null = null;

  if (actor.userId === order.requesterUserId) {
    // SR-040: Supplier WhatsApp always read from activeSubmission, never pending revision.
    counterpartyWhatsappUrl = buildCounterpartyWhatsappUrl({
      orderStatus: order.status,
      phoneNumber:
        order.supplier.supplierProfile?.activeSubmission?.whatsappNumber,
      orderCode: order.orderCode,
      listingTitle: order.listingTitleSnapshot,
    });
  } else if (actor.userId === order.supplierUserId) {
    // SR-045: Requester WhatsApp always read from immutable order snapshot.
    counterpartyWhatsappUrl = buildCounterpartyWhatsappUrl({
      orderStatus: order.status,
      phoneNumber: order.requesterWhatsappSnapshot,
      orderCode: order.orderCode,
      listingTitle: order.listingTitleSnapshot,
    });
  }

  return {
    id: order.id,
    orderCode: order.orderCode,
    listingId: order.listingId,
    status: order.status,
    quantity: order.quantity,
    unitPriceSnapshot: Number(order.unitPriceSnapshot),
    totalAmount: Number(order.totalAmount),
    listingTitleSnapshot: order.listingTitleSnapshot,
    listingUnitSnapshot: order.listingUnitSnapshot,
    requesterNameSnapshot: order.requesterNameSnapshot,
    requesterTypeSnapshot: order.requesterTypeSnapshot,
    requesterRegencyNameSnapshot: order.requesterRegencyNameSnapshot,
    requesterDistrictNameSnapshot: order.requesterDistrictNameSnapshot,
    supplierBusinessName:
      order.supplier.supplierProfile?.activeSubmission?.businessName ?? null,
    paymentExpiresAt: order.paymentExpiresAt.toISOString(),
    paidAt: order.paidAt === null ? null : order.paidAt.toISOString(),
    autoConfirmAt:
      order.autoConfirmAt === null ? null : order.autoConfirmAt.toISOString(),
    completedAt:
      order.completedAt === null ? null : order.completedAt.toISOString(),
    cancelledAt:
      order.cancelledAt === null ? null : order.cancelledAt.toISOString(),
    cancelReason: order.cancelReason,
    createdAt: order.createdAt.toISOString(),
    counterpartyWhatsappUrl,
    settlement:
      order.escrowSettlement === null
        ? null
        : {
            settlementType: order.escrowSettlement.settlementType,
            triggerSource: order.escrowSettlement.triggerSource,
            status: order.escrowSettlement.status,
            retryCount: order.escrowSettlement.retryCount,
            settledAt:
              order.escrowSettlement.settledAt === null
                ? null
                : order.escrowSettlement.settledAt.toISOString(),
          },
    dispute:
      order.dispute === null
        ? null
        : {
            id: order.dispute.id,
            reason: order.dispute.reason,
            decision: order.dispute.decision,
            decisionNote: order.dispute.decisionNote,
            decidedAt:
              order.dispute.decidedAt === null
                ? null
                : order.dispute.decidedAt.toISOString(),
            createdAt: order.dispute.createdAt.toISOString(),
          },
  };
};

export const listSupplierIncomingOrders = async (
  actor: OrderLifecycleActor,
  query?: ListOrdersQueryInput,
  options?: OrderLifecycleOptions,
): Promise<PaginatedResult<SupplierOrderListItem>> => {
  const logEvent = options?.logEvent ?? logSecurityEvent;
  const requestId = options?.requestId ?? "internal";

  if (actor.role !== "pemasok") {
    logEvent({
      component: "order",
      actorId: actor.userId,
      event: "list_supplier_orders.forbidden_role",
      outcome: "denied",
      requestId,
      details: { role: actor.role },
    });

    throw new DomainError({
      code: "FORBIDDEN",
      httpStatus: HTTP_FORBIDDEN,
      safeMessage: "Hanya Pemasok yang dapat mengakses daftar pesanan masuk.",
    });
  }

  const parsed = listOrdersQuerySchema.parse(query ?? {});
  const skip = (parsed.page - 1) * parsed.limit;
  const prisma = await loadPrisma();

  const supplierProfile = await prisma.supplierProfile.findUnique({
    where: { userId: actor.userId },
    select: { activeSubmissionId: true },
  });

  if (supplierProfile === null || supplierProfile.activeSubmissionId === null) {
    throw new DomainError({
      code: "SUPPLIER_UNVERIFIED",
      httpStatus: HTTP_FORBIDDEN,
      safeMessage:
        "Akun Pemasok belum terverifikasi. Selesaikan verifikasi terlebih dahulu.",
    });
  }

  const where = {
    supplierUserId: actor.userId,
    ...(parsed.status !== undefined ? { status: parsed.status } : {}),
  };

  const [orders, total] = await Promise.all([
    prisma.order.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip,
      take: parsed.limit,
      select: {
        id: true,
        orderCode: true,
        listingId: true,
        status: true,
        quantity: true,
        unitPriceSnapshot: true,
        totalAmount: true,
        listingTitleSnapshot: true,
        listingUnitSnapshot: true,
        requesterNameSnapshot: true,
        requesterTypeSnapshot: true,
        requesterRegencyNameSnapshot: true,
        requesterDistrictNameSnapshot: true,
        requesterWhatsappSnapshot: true,
        paymentExpiresAt: true,
        paidAt: true,
        autoConfirmAt: true,
        completedAt: true,
        cancelledAt: true,
        createdAt: true,
        escrowSettlement: { select: { status: true } },
        dispute: { select: { decision: true, decisionNote: true } },
      },
    }),
    prisma.order.count({ where }),
  ]);

  const totalPages = total === 0 ? 0 : Math.ceil(total / parsed.limit);

  return {
    data: orders.map((order) => ({
      id: order.id,
      orderCode: order.orderCode,
      listingId: order.listingId,
      status: order.status,
      quantity: order.quantity,
      unitPriceSnapshot: Number(order.unitPriceSnapshot),
      totalAmount: Number(order.totalAmount),
      listingTitleSnapshot: order.listingTitleSnapshot,
      listingUnitSnapshot: order.listingUnitSnapshot,
      requesterNameSnapshot: order.requesterNameSnapshot,
      requesterTypeSnapshot: order.requesterTypeSnapshot,
      requesterRegencyNameSnapshot: order.requesterRegencyNameSnapshot,
      requesterDistrictNameSnapshot: order.requesterDistrictNameSnapshot,
      paymentExpiresAt: order.paymentExpiresAt.toISOString(),
      paidAt: order.paidAt === null ? null : order.paidAt.toISOString(),
      autoConfirmAt:
        order.autoConfirmAt === null ? null : order.autoConfirmAt.toISOString(),
      completedAt:
        order.completedAt === null ? null : order.completedAt.toISOString(),
      cancelledAt:
        order.cancelledAt === null ? null : order.cancelledAt.toISOString(),
      createdAt: order.createdAt.toISOString(),
      counterpartyWhatsappUrl: buildCounterpartyWhatsappUrl({
        orderStatus: order.status,
        phoneNumber: order.requesterWhatsappSnapshot,
        orderCode: order.orderCode,
        listingTitle: order.listingTitleSnapshot,
      }),
      settlementStatus: order.escrowSettlement?.status ?? null,
      disputeDecision: order.dispute?.decision ?? null,
      disputeDecisionNote: order.dispute?.decisionNote ?? null,
    })),
    meta: {
      page: parsed.page,
      limit: parsed.limit,
      total,
      totalPages,
    },
  };
};

export const listRequesterOrders = async (
  actor: OrderLifecycleActor,
  query?: ListRequesterOrdersQueryInput,
  options?: OrderLifecycleOptions,
): Promise<PaginatedResult<RequesterOrderListItem>> => {
  const logEvent = options?.logEvent ?? logSecurityEvent;
  const requestId = options?.requestId ?? "internal";

  if (actor.role !== "peminta") {
    logEvent({
      component: "order",
      actorId: actor.userId,
      event: "list_requester_orders.forbidden_role",
      outcome: "denied",
      requestId,
      details: { role: actor.role },
    });

    throw new DomainError({
      code: "FORBIDDEN",
      httpStatus: HTTP_FORBIDDEN,
      safeMessage: "Hanya Peminta yang dapat mengakses riwayat pesanan.",
    });
  }

  const parsedResult = listRequesterOrdersQuerySchema.safeParse(query ?? {});

  if (!parsedResult.success) {
    throw new DomainError({
      code: "VALIDATION_ERROR",
      httpStatus: HTTP_BAD_REQUEST,
      safeMessage:
        "Parameter paginasi atau filter riwayat pesanan tidak valid.",
    });
  }

  const parsed = parsedResult.data;
  const skip = (parsed.page - 1) * parsed.limit;
  const prisma = await loadPrisma();

  const where = {
    requesterUserId: actor.userId,
    ...(parsed.status !== undefined ? { status: parsed.status } : {}),
  };

  const total = await prisma.order.count({ where });
  const totalPages = total === 0 ? 0 : Math.ceil(total / parsed.limit);

  if (total === 0 || parsed.page > totalPages) {
    return {
      data: [],
      meta: {
        page: parsed.page,
        limit: parsed.limit,
        total,
        totalPages,
      },
    };
  }

  const orders = await prisma.order.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip,
    take: parsed.limit,
    select: {
      id: true,
      orderCode: true,
      listingId: true,
      status: true,
      quantity: true,
      unitPriceSnapshot: true,
      totalAmount: true,
      listingTitleSnapshot: true,
      listingUnitSnapshot: true,
      paymentExpiresAt: true,
      paidAt: true,
      autoConfirmAt: true,
      completedAt: true,
      cancelledAt: true,
      createdAt: true,
      supplier: {
        select: {
          supplierProfile: {
            select: {
              verificationStatus: true,
              activeSubmission: {
                select: {
                  whatsappNumber: true,
                  businessName: true,
                  regency: { select: { name: true } },
                  district: { select: { name: true } },
                },
              },
            },
          },
        },
      },
      escrowSettlement: {
        select: {
          settlementType: true,
          status: true,
          settledAt: true,
        },
      },
      dispute: { select: { decision: true } },
    },
  });

  return {
    data: orders.map((order) => {
      const activeSubmission =
        order.supplier.supplierProfile?.activeSubmission ?? null;
      const verificationStatus =
        order.supplier.supplierProfile?.verificationStatus ?? "unsubmitted";

      return {
        id: order.id,
        orderCode: order.orderCode,
        listingId: order.listingId,
        status: order.status,
        quantity: order.quantity,
        unitPriceSnapshot: Number(order.unitPriceSnapshot),
        totalAmount: Number(order.totalAmount),
        listingTitleSnapshot: order.listingTitleSnapshot,
        listingUnitSnapshot: order.listingUnitSnapshot,
        supplierBusinessName: activeSubmission?.businessName ?? null,
        supplierRegencyName: activeSubmission?.regency.name ?? null,
        supplierDistrictName: activeSubmission?.district.name ?? null,
        supplierVerified: verificationStatus === "verified",
        paymentExpiresAt: order.paymentExpiresAt.toISOString(),
        paidAt: order.paidAt === null ? null : order.paidAt.toISOString(),
        autoConfirmAt:
          order.autoConfirmAt === null
            ? null
            : order.autoConfirmAt.toISOString(),
        completedAt:
          order.completedAt === null ? null : order.completedAt.toISOString(),
        cancelledAt:
          order.cancelledAt === null ? null : order.cancelledAt.toISOString(),
        createdAt: order.createdAt.toISOString(),
        counterpartyWhatsappUrl: buildCounterpartyWhatsappUrl({
          orderStatus: order.status,
          phoneNumber: activeSubmission?.whatsappNumber,
          orderCode: order.orderCode,
          listingTitle: order.listingTitleSnapshot,
        }),
        settlementStatus: order.escrowSettlement?.status ?? null,
        settlement:
          order.escrowSettlement === null
            ? null
            : {
                settlementType: order.escrowSettlement.settlementType,
                status: order.escrowSettlement.status,
                settledAt:
                  order.escrowSettlement.settledAt === null
                    ? null
                    : order.escrowSettlement.settledAt.toISOString(),
              },
        disputeDecision: order.dispute?.decision ?? null,
      };
    }),
    meta: {
      page: parsed.page,
      limit: parsed.limit,
      total,
      totalPages,
    },
  };
};
