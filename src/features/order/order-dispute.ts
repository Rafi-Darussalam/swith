import { z } from "zod";

import { OrderDomainError } from "@/features/order/create-order";
import {
  triggerSandboxPayout,
  triggerSandboxRefund,
} from "@/features/order/payment-gateway";
import { prisma } from "@/lib/prisma";

const MIN_DISPUTE_REASON_LENGTH = 10;
const MAX_DISPUTE_REASON_LENGTH = 500;
const MAX_DECISION_NOTE_LENGTH = 500;
const DEFAULT_PAGE = 1;
const MAX_PAGE = 1000;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 30;

export const createOrderDisputeInputSchema = z
  .object({
    orderId: z.uuid(),
    reason: z
      .string()
      .trim()
      .min(MIN_DISPUTE_REASON_LENGTH)
      .max(MAX_DISPUTE_REASON_LENGTH),
  })
  .strict();

export const decideOrderDisputeInputSchema = z
  .object({
    orderId: z.uuid(),
    decision: z.enum(["release_to_supplier", "refund_to_requester"]),
    decisionNote: z.string().trim().max(MAX_DECISION_NOTE_LENGTH).optional(),
  })
  .strict();

export const listAdminDisputesQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(MAX_PAGE).default(DEFAULT_PAGE),
    limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(DEFAULT_LIMIT),
    pendingOnly: z.boolean().default(false),
  })
  .strict();

export const createOrderDispute = async (params: {
  requesterUserId: string;
  orderId: string;
  reason: string;
}) => {
  const { requesterUserId, orderId, reason } = params;

  return await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;

    const order = await tx.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        requesterUserId: true,
        status: true,
        dispute: { select: { id: true } },
        escrowSettlement: { select: { id: true } },
      },
    });

    if (order === null || order.requesterUserId !== requesterUserId) {
      throw new OrderDomainError("NOT_FOUND", 404, "Pesanan tidak ditemukan.");
    }

    if (order.status !== "paid") {
      throw new OrderDomainError(
        "INVALID_STATE_TRANSITION",
        409,
        "Laporan masalah hanya dapat diajukan untuk pesanan berstatus dibayar.",
      );
    }

    if (order.escrowSettlement !== null || order.dispute !== null) {
      throw new OrderDomainError(
        "INVALID_STATE_TRANSITION",
        409,
        "Pesanan sudah memiliki laporan masalah atau proses pelepasan dana.",
      );
    }

    const dispute = await tx.orderDispute.create({
      data: {
        orderId: order.id,
        requesterUserId,
        reason,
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

    return {
      id: dispute.id,
      orderId: dispute.orderId,
      status: "disputed" as const,
      reason: dispute.reason,
      createdAt: dispute.createdAt.toISOString(),
    };
  });
};

export const getOrderDispute = async (params: {
  userId: string;
  role: string | undefined;
  orderId: string;
}) => {
  const { userId, role, orderId } = params;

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
    (role === "admin" ||
      order.requesterUserId === userId ||
      order.supplierUserId === userId);

  if (!isParticipant || order.dispute === null) {
    throw new OrderDomainError(
      "NOT_FOUND",
      404,
      "Laporan masalah tidak ditemukan.",
    );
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

export const listAdminDisputes = async (params: {
  role: string | undefined;
  query?: z.input<typeof listAdminDisputesQuerySchema>;
}) => {
  if (params.role !== "admin") {
    throw new OrderDomainError(
      "FORBIDDEN",
      403,
      "Hanya Admin yang dapat mengakses daftar sengketa.",
    );
  }

  const parsed = listAdminDisputesQuerySchema.parse(params.query ?? {});
  const skip = (parsed.page - 1) * parsed.limit;
  const where = parsed.pendingOnly ? { decision: null } : {};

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
            listingTitleSnapshot: true,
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
      listingTitle: item.order.listingTitleSnapshot,
      reason: item.reason,
      decision: item.decision,
      decisionNote: item.decisionNote,
      decidedAt: item.decidedAt === null ? null : item.decidedAt.toISOString(),
      createdAt: item.createdAt.toISOString(),
    })),
    meta: {
      page: parsed.page,
      limit: parsed.limit,
      total,
      totalPages,
    },
  };
};

export const decideOrderDispute = async (params: {
  adminUserId: string;
  role: string | undefined;
  orderId: string;
  decision: "release_to_supplier" | "refund_to_requester";
  decisionNote?: string;
}) => {
  const { adminUserId, role, orderId, decision, decisionNote } = params;

  if (role !== "admin") {
    throw new OrderDomainError(
      "FORBIDDEN",
      403,
      "Hanya Admin yang dapat memutuskan sengketa pesanan.",
    );
  }

  const now = new Date();

  const settlement = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;

    const order = await tx.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        orderCode: true,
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
            status: true,
            idempotencyKey: true,
          },
        },
      },
    });

    if (order === null || order.dispute === null) {
      throw new OrderDomainError(
        "NOT_FOUND",
        404,
        "Sengketa pesanan tidak ditemukan.",
      );
    }

    if (order.status !== "disputed") {
      throw new OrderDomainError(
        "INVALID_STATE_TRANSITION",
        409,
        "Pesanan tidak dalam status sengketa.",
      );
    }

    if (order.dispute.decision !== null) {
      const existingSettlement = order.escrowSettlement;
      const canRetrySettlement =
        existingSettlement !== null &&
        existingSettlement.status !== "succeeded" &&
        order.dispute.decision === decision;

      if (!canRetrySettlement) {
        throw new OrderDomainError(
          "ALREADY_DECIDED",
          409,
          "Sengketa pesanan sudah diputuskan sebelumnya.",
        );
      }

      return {
        orderId: order.id,
        orderCode: order.orderCode,
        amount: Number(order.totalAmount),
        settlementId: existingSettlement.id,
        idempotencyKey: existingSettlement.idempotencyKey,
      };
    }

    if (order.escrowSettlement !== null) {
      throw new OrderDomainError(
        "ALREADY_DECIDED",
        409,
        "Proses settlement untuk pesanan ini sudah ada.",
      );
    }

    await tx.orderDispute.update({
      where: { id: order.dispute.id },
      data: {
        decision,
        decisionNote: decisionNote ?? null,
        decidedByAdminId: adminUserId,
        decidedAt: now,
      },
    });

    const isRelease = decision === "release_to_supplier";
    const idempotencyKey = `dispute:${order.id}`;

    const createdSettlement = await tx.escrowSettlement.create({
      data: {
        orderId: order.id,
        settlementType: isRelease ? "payout" : "refund",
        triggerSource: isRelease
          ? "admin_dispute_release"
          : "admin_dispute_refund",
        amount: order.totalAmount,
        status: "pending",
        idempotencyKey,
      },
      select: {
        id: true,
        idempotencyKey: true,
      },
    });

    return {
      orderId: order.id,
      orderCode: order.orderCode,
      amount: Number(order.totalAmount),
      settlementId: createdSettlement.id,
      idempotencyKey: createdSettlement.idempotencyKey,
    };
  });

  const isRelease = decision === "release_to_supplier";
  const gatewayResult = isRelease
    ? triggerSandboxPayout({
        orderId: settlement.orderId,
        orderCode: settlement.orderCode,
        amount: settlement.amount,
        idempotencyKey: settlement.idempotencyKey,
      })
    : triggerSandboxRefund({
        orderId: settlement.orderId,
        orderCode: settlement.orderCode,
        amount: settlement.amount,
        idempotencyKey: settlement.idempotencyKey,
      });

  const settledAt = new Date();

  if (gatewayResult.status === "succeeded") {
    const finalOrderStatus = isRelease ? "completed" : "refunded";

    await prisma.$transaction([
      prisma.escrowSettlement.update({
        where: { id: settlement.settlementId },
        data: {
          status: "succeeded",
          providerReferenceId: gatewayResult.providerReferenceId,
          settledAt,
        },
      }),
      prisma.order.update({
        where: { id: settlement.orderId },
        data: {
          status: finalOrderStatus,
          ...(isRelease ? { completedAt: settledAt } : {}),
        },
      }),
    ]);

    return {
      orderId: settlement.orderId,
      decision,
      orderStatus: finalOrderStatus,
      settlementStatus: "succeeded" as const,
    };
  }

  await prisma.escrowSettlement.update({
    where: { id: settlement.settlementId },
    data: {
      status: gatewayResult.status,
      providerReferenceId: gatewayResult.providerReferenceId,
      lastErrorCode: gatewayResult.errorCode ?? null,
      retryCount: { increment: 1 },
    },
  });

  return {
    orderId: settlement.orderId,
    decision,
    orderStatus: "disputed" as const,
    settlementStatus: gatewayResult.status,
  };
};
