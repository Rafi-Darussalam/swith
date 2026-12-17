import { DomainError } from "@/lib/errors";
import { logSecurityEvent } from "@/lib/logger";
import type { SecurityLogEntry } from "@/lib/logger";
import type { AppUserRole } from "@/shared/schemas/auth.schema";

import { listAdminDisputesQuerySchema } from "./order-schema";
import type {
  CreateOrderDisputeInput,
  CreateOrderDisputeOutput,
  DecideOrderDisputeInput,
  DecideOrderDisputeOutput,
  ListAdminDisputesQueryInput,
} from "./order-schema";
import { createPaymentGatewayAdapter } from "./payment-gateway";
import type { PaymentGatewayAdapter } from "./payment-gateway";
import {
  buildSettlementReferenceId,
  executeSettlementById,
} from "./settlement-service";

const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;

export interface DisputeActor {
  userId: string;
  role: AppUserRole;
}

export interface DisputeServiceOptions {
  gateway?: PaymentGatewayAdapter;
  now?: () => Date;
  logEvent?: (entry: SecurityLogEntry) => void;
  requestId?: string;
}

const loadPrisma = async () => {
  const { prisma } = await import("@/lib/prisma");

  return prisma;
};

export const createOrderDispute = async (
  actor: DisputeActor,
  input: CreateOrderDisputeInput,
  options?: DisputeServiceOptions,
): Promise<CreateOrderDisputeOutput> => {
  const logEvent = options?.logEvent ?? logSecurityEvent;
  const requestId = options?.requestId ?? "internal";

  if (actor.role !== "peminta") {
    logEvent({
      component: "dispute",
      actorId: actor.userId,
      event: "create_dispute.forbidden_role",
      outcome: "denied",
      requestId,
      details: { role: actor.role, orderId: input.orderId },
    });

    throw new DomainError({
      code: "FORBIDDEN",
      httpStatus: HTTP_FORBIDDEN,
      safeMessage: "Hanya Peminta yang dapat melaporkan masalah pesanan.",
    });
  }

  const prisma = await loadPrisma();

  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM "orders" WHERE id = ${input.orderId}::uuid FOR UPDATE
    `;

    const order = await tx.order.findUnique({
      where: { id: input.orderId },
      select: {
        id: true,
        orderCode: true,
        listingTitleSnapshot: true,
        requesterUserId: true,
        supplierUserId: true,
        status: true,
        dispute: { select: { id: true } },
        escrowSettlement: { select: { id: true, status: true } },
      },
    });

    if (order === null || order.requesterUserId !== actor.userId) {
      logEvent({
        component: "dispute",
        actorId: actor.userId,
        event: "create_dispute.not_found_or_not_owner",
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

    if (order.status !== "paid") {
      throw new DomainError({
        code: "INVALID_STATE_TRANSITION",
        httpStatus: HTTP_CONFLICT,
        safeMessage:
          "Laporan masalah hanya dapat diajukan untuk pesanan berstatus dibayar.",
      });
    }

    if (order.escrowSettlement !== null || order.dispute !== null) {
      throw new DomainError({
        code: "INVALID_STATE_TRANSITION",
        httpStatus: HTTP_CONFLICT,
        safeMessage:
          "Pesanan sudah memiliki laporan masalah atau proses pelepasan dana yang berjalan.",
      });
    }

    const dispute = await tx.orderDispute.create({
      data: {
        orderId: order.id,
        requesterUserId: actor.userId,
        reason: input.reason,
      },
      select: {
        id: true,
        orderId: true,
        reason: true,
        createdAt: true,
      },
    });

    await tx.order.update({
      where: { id: order.id },
      data: {
        status: "disputed",
        autoConfirmAt: null,
      },
    });

    await tx.notification.createMany({
      data: [
        {
          recipientUserId: order.supplierUserId,
          category: "order_disputed",
          entityType: "order",
          entityId: order.id,
          dedupKey: `order:${order.id}:disputed:supplier`,
          title: "Pesanan Dilaporkan Bermasalah",
          body: `Peminta melaporkan masalah pada pesanan ${order.orderCode} ("${order.listingTitleSnapshot}"). Pelepasan dana ditahan hingga Admin mengambil keputusan.`,
        },
        {
          recipientUserId: order.requesterUserId,
          category: "order_disputed",
          entityType: "order",
          entityId: order.id,
          dedupKey: `order:${order.id}:disputed:requester`,
          title: "Laporan Masalah Diterima",
          body: `Laporan masalah untuk pesanan ${order.orderCode} telah tercatat dan menunggu peninjauan Admin.`,
        },
      ],
      skipDuplicates: true,
    });

    return {
      id: dispute.id,
      orderId: dispute.orderId,
      status: "disputed" as const,
      reason: dispute.reason,
      createdAt: dispute.createdAt.toISOString(),
    };
  });

  logEvent({
    component: "dispute",
    actorId: actor.userId,
    event: "create_dispute.submitted",
    outcome: "success",
    requestId,
    details: { orderId: result.orderId, disputeId: result.id },
  });

  return result;
};

export const getOrderDispute = async (
  actor: DisputeActor,
  orderId: string,
  options?: DisputeServiceOptions,
) => {
  const logEvent = options?.logEvent ?? logSecurityEvent;
  const requestId = options?.requestId ?? "internal";
  const prisma = await loadPrisma();

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      orderCode: true,
      status: true,
      requesterUserId: true,
      supplierUserId: true,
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

  const isParticipant =
    order !== null &&
    (actor.role === "admin" ||
      order.requesterUserId === actor.userId ||
      order.supplierUserId === actor.userId);

  if (!isParticipant || order.dispute === null) {
    logEvent({
      component: "dispute",
      actorId: actor.userId,
      event: "get_dispute.not_found_or_denied",
      outcome: "denied",
      requestId,
      details: { orderId },
    });

    throw new DomainError({
      code: "NOT_FOUND",
      httpStatus: HTTP_NOT_FOUND,
      safeMessage: "Laporan masalah tidak ditemukan.",
    });
  }

  return {
    id: order.dispute.id,
    orderId: order.id,
    orderCode: order.orderCode,
    orderStatus: order.status,
    reason: order.dispute.reason,
    decision: order.dispute.decision,
    decisionNote: order.dispute.decisionNote,
    decidedAt:
      order.dispute.decidedAt === null
        ? null
        : order.dispute.decidedAt.toISOString(),
    createdAt: order.dispute.createdAt.toISOString(),
  };
};

export const listAdminDisputes = async (
  actor: DisputeActor,
  query?: ListAdminDisputesQueryInput,
  options?: DisputeServiceOptions,
) => {
  const logEvent = options?.logEvent ?? logSecurityEvent;
  const requestId = options?.requestId ?? "internal";

  if (actor.role !== "admin") {
    logEvent({
      component: "dispute",
      actorId: actor.userId,
      event: "list_admin_disputes.forbidden",
      outcome: "denied",
      requestId,
      details: { role: actor.role },
    });

    throw new DomainError({
      code: "FORBIDDEN",
      httpStatus: HTTP_FORBIDDEN,
      safeMessage: "Hanya Admin yang dapat mengakses daftar sengketa.",
    });
  }

  const parsed = listAdminDisputesQuerySchema.parse(query ?? {});
  const skip = (parsed.page - 1) * parsed.limit;
  const where = parsed.pendingOnly ? { decision: null } : {};
  const prisma = await loadPrisma();

  const [disputes, total] = await Promise.all([
    prisma.orderDispute.findMany({
      where,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      skip,
      take: parsed.limit,
      select: {
        id: true,
        orderId: true,
        reason: true,
        decision: true,
        decisionNote: true,
        decidedAt: true,
        createdAt: true,
        order: {
          select: {
            orderCode: true,
            status: true,
            totalAmount: true,
            quantity: true,
            listingTitleSnapshot: true,
            listingUnitSnapshot: true,
            requesterNameSnapshot: true,
            escrowSettlement: {
              select: {
                status: true,
                settlementType: true,
              },
            },
          },
        },
      },
    }),
    prisma.orderDispute.count({ where }),
  ]);

  const totalPages = total === 0 ? 0 : Math.ceil(total / parsed.limit);

  return {
    data: disputes.map((item) => ({
      id: item.id,
      orderId: item.orderId,
      orderCode: item.order.orderCode,
      orderStatus: item.order.status,
      totalAmount: Number(item.order.totalAmount),
      quantity: item.order.quantity,
      listingTitle: item.order.listingTitleSnapshot,
      listingUnit: item.order.listingUnitSnapshot,
      requesterName: item.order.requesterNameSnapshot,
      reason: item.reason,
      decision: item.decision,
      decisionNote: item.decisionNote,
      decidedAt: item.decidedAt === null ? null : item.decidedAt.toISOString(),
      createdAt: item.createdAt.toISOString(),
      settlementStatus: item.order.escrowSettlement?.status ?? null,
    })),
    meta: {
      page: parsed.page,
      limit: parsed.limit,
      total,
      totalPages,
    },
  };
};

export const decideOrderDispute = async (
  actor: DisputeActor,
  input: DecideOrderDisputeInput,
  options?: DisputeServiceOptions,
): Promise<DecideOrderDisputeOutput> => {
  const logEvent = options?.logEvent ?? logSecurityEvent;
  const requestId = options?.requestId ?? "internal";
  const nowFn = options?.now ?? (() => new Date());
  const gateway = options?.gateway ?? createPaymentGatewayAdapter();

  if (actor.role !== "admin") {
    logEvent({
      component: "dispute",
      actorId: actor.userId,
      event: "decide_dispute.forbidden",
      outcome: "denied",
      requestId,
      details: { role: actor.role, orderId: input.orderId },
    });

    throw new DomainError({
      code: "FORBIDDEN",
      httpStatus: HTTP_FORBIDDEN,
      safeMessage: "Hanya Admin yang dapat memutuskan sengketa pesanan.",
    });
  }

  const prisma = await loadPrisma();
  const now = nowFn();
  const trimmedNote =
    input.decisionNote !== undefined && input.decisionNote.trim().length > 0
      ? input.decisionNote.trim()
      : null;

  const created = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM "orders" WHERE id = ${input.orderId}::uuid FOR UPDATE
    `;

    const order = await tx.order.findUnique({
      where: { id: input.orderId },
      select: {
        id: true,
        orderCode: true,
        listingTitleSnapshot: true,
        requesterUserId: true,
        supplierUserId: true,
        status: true,
        totalAmount: true,
        dispute: {
          select: {
            id: true,
            decision: true,
          },
        },
        escrowSettlement: {
          select: {
            id: true,
          },
        },
      },
    });

    if (order === null || order.dispute === null) {
      throw new DomainError({
        code: "NOT_FOUND",
        httpStatus: HTTP_NOT_FOUND,
        safeMessage: "Sengketa pesanan tidak ditemukan.",
      });
    }

    // SR-405-02: Admin dispute decision is strictly one-time and final.
    if (order.dispute.decision !== null || order.escrowSettlement !== null) {
      logEvent({
        component: "dispute",
        actorId: actor.userId,
        event: "decide_dispute.already_decided",
        outcome: "denied",
        requestId,
        details: { orderId: order.id, disputeId: order.dispute.id },
      });

      throw new DomainError({
        code: "ALREADY_DECIDED",
        httpStatus: HTTP_CONFLICT,
        safeMessage: "Sengketa pesanan sudah diputuskan sebelumnya.",
      });
    }

    if (order.status !== "disputed") {
      throw new DomainError({
        code: "INVALID_STATE_TRANSITION",
        httpStatus: HTTP_CONFLICT,
        safeMessage: "Pesanan tidak dalam status sengketa.",
      });
    }

    const updatedDispute = await tx.orderDispute.updateMany({
      where: {
        id: order.dispute.id,
        decision: null,
      },
      data: {
        decision: input.decision,
        decisionNote: trimmedNote,
        decidedByAdminId: actor.userId,
        decidedAt: now,
      },
    });

    if (updatedDispute.count === 0) {
      throw new DomainError({
        code: "ALREADY_DECIDED",
        httpStatus: HTTP_CONFLICT,
        safeMessage: "Sengketa pesanan sudah diputuskan sebelumnya.",
      });
    }

    const isRelease = input.decision === "release_to_supplier";
    const settlementType = isRelease ? "payout" : "refund";
    const idempotencyKey = `dispute:${order.id}:${settlementType}`;

    const settlement = await tx.escrowSettlement.create({
      data: {
        orderId: order.id,
        settlementType,
        triggerSource: isRelease
          ? "admin_dispute_release"
          : "admin_dispute_refund",
        amount: order.totalAmount,
        currency: "IDR",
        status: "pending",
        referenceId: buildSettlementReferenceId({
          settlementType,
          orderId: order.id,
        }),
        idempotencyKey,
      },
      select: { id: true },
    });

    const decisionSummary = isRelease
      ? "dana dilepas ke Pemasok"
      : "dana dikembalikan ke Peminta";

    await tx.notification.createMany({
      data: [
        {
          recipientUserId: order.requesterUserId,
          category: "dispute_decided",
          entityType: "order",
          entityId: order.id,
          dedupKey: `order:${order.id}:dispute_decided:requester`,
          title: "Keputusan Sengketa Pesanan",
          body: `Admin telah memutuskan sengketa pesanan ${order.orderCode} ("${order.listingTitleSnapshot}"): ${decisionSummary}.`,
        },
        {
          recipientUserId: order.supplierUserId,
          category: "dispute_decided",
          entityType: "order",
          entityId: order.id,
          dedupKey: `order:${order.id}:dispute_decided:supplier`,
          title: "Keputusan Sengketa Pesanan",
          body: `Admin telah memutuskan sengketa pesanan ${order.orderCode} ("${order.listingTitleSnapshot}"): ${decisionSummary}.`,
        },
      ],
      skipDuplicates: true,
    });

    return {
      orderId: order.id,
      settlementId: settlement.id,
    };
  });

  logEvent({
    component: "dispute",
    actorId: actor.userId,
    event: "decide_dispute.decided",
    outcome: "success",
    requestId,
    details: {
      orderId: created.orderId,
      decision: input.decision,
      settlementId: created.settlementId,
    },
  });

  // Execute financial settlement OUTSIDE the DB transaction (SR-402-05).
  // Note: Refund never restores listing stock (SR-405-02).
  const settlementResult = await executeSettlementById(created.settlementId, {
    gateway,
    now: nowFn,
    logEvent,
    requestId,
  });

  const finalStatus = settlementResult?.orderStatus ?? "disputed";
  const orderStatus: "completed" | "refunded" | "disputed" =
    finalStatus === "completed" || finalStatus === "refunded"
      ? finalStatus
      : "disputed";

  return {
    orderId: created.orderId,
    decision: input.decision,
    orderStatus,
    settlementStatus: settlementResult?.settlementStatus ?? "pending",
  };
};
