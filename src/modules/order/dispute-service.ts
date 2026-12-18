import { randomUUID } from "node:crypto";

import { DomainError } from "@/lib/errors";
import { logSecurityEvent } from "@/lib/logger";
import type { SecurityLogEntry } from "@/lib/logger";
import type { AppUserRole } from "@/shared/schemas/auth.schema";
import type {
  DecideOrderDisputeInput,
  DisputeDecisionType,
} from "@/shared/schemas/dispute";

import { createSandboxPaymentGatewayAdapter } from "./payment-gateway";
import type {
  ExecuteSettlementOutput,
  GatewaySettlementStatus,
  PaymentGatewayAdapter,
} from "./payment-gateway";

const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;

export interface DisputeActor {
  userId: string;
  role: AppUserRole;
}

export type OrderStatusValue =
  | "pending_payment"
  | "paid"
  | "completed"
  | "cancelled"
  | "disputed"
  | "refunded";

export type PaymentStatusValue =
  "initiated" | "paid" | "failed" | "expired" | "late_paid";

export type SettlementTypeValue = "payout" | "refund";

export type SettlementStatusValue =
  "pending" | "processing" | "failed" | "succeeded";

export interface OrderDisputeListItem {
  disputeId: string;
  orderId: string;
  orderCode: string;
  requesterName: string;
  supplierName: string;
  totalAmount: number;
  reason: string;
  reportedAt: string;
  decision: DisputeDecisionType | null;
  orderStatus: OrderStatusValue;
  settlementStatus: SettlementStatusValue | null;
}

export interface OrderDisputeDetail {
  disputeId: string;
  orderId: string;
  orderCode: string;
  orderStatus: OrderStatusValue;
  listingTitle: string;
  listingUnit: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  requesterName: string;
  supplierName: string;
  reason: string;
  reportedAt: string;
  decision: DisputeDecisionType | null;
  decisionNote: string | null;
  decidedAt: string | null;
  decidedByAdminName: string | null;
  paymentStatus: PaymentStatusValue | null;
  paymentPaidAt: string | null;
  settlementType: SettlementTypeValue | null;
  settlementStatus: SettlementStatusValue | null;
  settlementProviderReferenceId: string | null;
  settlementSettledAt: string | null;
  settlementRetryCount: number;
  settlementLastErrorCode: string | null;
}

export interface DisputeDecisionOutput {
  disputeId: string;
  orderId: string;
  decision: DisputeDecisionType;
  orderStatus: OrderStatusValue;
  settlementStatus: SettlementStatusValue;
  decidedAt: string;
}

export interface RecordedDisputeDecision {
  disputeId: string;
  orderId: string;
  orderCode: string;
  settlementId: string;
  settlementType: SettlementTypeValue;
  amount: number;
  idempotencyKey: string;
  decidedAt: Date;
}

export interface FinalizedSettlementRecord {
  orderStatus: OrderStatusValue;
  settlementStatus: SettlementStatusValue;
}

export interface DisputeServiceDependencies {
  listDisputes: () => Promise<OrderDisputeListItem[]>;
  findDisputeDetail: (disputeId: string) => Promise<OrderDisputeDetail | null>;
  recordDecisionAndCreateSettlement: (params: {
    disputeId: string;
    adminUserId: string;
    decision: DisputeDecisionType;
    decisionNote: string | null;
    decidedAt: Date;
  }) => Promise<RecordedDisputeDecision>;
  finalizeSettlement: (params: {
    settlementId: string;
    orderId: string;
    settlementType: SettlementTypeValue;
    outcome: ExecuteSettlementOutput;
    settledAt: Date;
  }) => Promise<FinalizedSettlementRecord>;
  gateway: PaymentGatewayAdapter;
  logSecurityEvent: (entry: SecurityLogEntry) => void;
  now?: () => Date;
}

export const buildDisputeIdempotencyKey = (
  orderId: string,
  settlementType: SettlementTypeValue,
) => `dispute:${orderId}:${settlementType}`;

export const createDisputeService = (deps: DisputeServiceDependencies) => {
  const now = deps.now ?? (() => new Date());

  const assertAdmin = (
    actor: DisputeActor,
    event: string,
    requestId: string,
  ) => {
    if (actor.role === "admin") {
      return;
    }

    deps.logSecurityEvent({
      component: "dispute",
      actorId: actor.userId,
      event,
      outcome: "denied",
      requestId,
      details: { role: actor.role },
    });

    throw new DomainError({
      code: "FORBIDDEN",
      httpStatus: HTTP_FORBIDDEN,
      safeMessage: "Akses sengketa pesanan hanya diperuntukkan bagi Admin.",
    });
  };

  const listOrderDisputes = async (
    actor: DisputeActor,
    requestId: string = randomUUID(),
  ) => {
    assertAdmin(actor, "dispute.queue.forbidden", requestId);

    return await deps.listDisputes();
  };

  const getOrderDisputeDetail = async (
    actor: DisputeActor,
    disputeId: string,
    requestId: string = randomUUID(),
  ) => {
    assertAdmin(actor, "dispute.detail.forbidden", requestId);

    const detail = await deps.findDisputeDetail(disputeId);

    if (detail === null) {
      throw new DomainError({
        code: "NOT_FOUND",
        httpStatus: HTTP_NOT_FOUND,
        safeMessage: "Laporan sengketa tidak ditemukan.",
      });
    }

    return detail;
  };

  const decideOrderDispute = async (
    actor: DisputeActor,
    input: DecideOrderDisputeInput,
    requestId: string = randomUUID(),
  ): Promise<DisputeDecisionOutput> => {
    assertAdmin(actor, "dispute.decide.forbidden", requestId);

    const decidedAt = now();
    const trimmedNote =
      input.decisionNote !== undefined && input.decisionNote.trim().length > 0
        ? input.decisionNote.trim()
        : null;

    const recorded = await deps.recordDecisionAndCreateSettlement({
      disputeId: input.disputeId,
      adminUserId: actor.userId,
      decision: input.decision,
      decisionNote: trimmedNote,
      decidedAt,
    });

    let gatewayOutcome: ExecuteSettlementOutput;

    try {
      const settlementInput = {
        orderId: recorded.orderId,
        orderCode: recorded.orderCode,
        amount: recorded.amount,
        idempotencyKey: recorded.idempotencyKey,
      };

      gatewayOutcome =
        recorded.settlementType === "payout"
          ? await deps.gateway.executePayout(settlementInput)
          : await deps.gateway.executeRefund(settlementInput);
    } catch {
      gatewayOutcome = {
        status: "failed",
        providerReferenceId: null,
        errorCode: "GATEWAY_UNAVAILABLE",
      };
    }

    const finalized = await deps.finalizeSettlement({
      settlementId: recorded.settlementId,
      orderId: recorded.orderId,
      settlementType: recorded.settlementType,
      outcome: gatewayOutcome,
      settledAt: now(),
    });

    deps.logSecurityEvent({
      component: "dispute",
      actorId: actor.userId,
      event: `dispute.decide.${input.decision}`,
      outcome: "success",
      requestId,
      details: {
        disputeId: recorded.disputeId,
        orderId: recorded.orderId,
        settlementId: recorded.settlementId,
        settlementStatus: finalized.settlementStatus,
        orderStatus: finalized.orderStatus,
        providerReferenceId: gatewayOutcome.providerReferenceId,
      },
    });

    return {
      disputeId: recorded.disputeId,
      orderId: recorded.orderId,
      decision: input.decision,
      orderStatus: finalized.orderStatus,
      settlementStatus: finalized.settlementStatus,
      decidedAt: recorded.decidedAt.toISOString(),
    };
  };

  return {
    listOrderDisputes,
    getOrderDisputeDetail,
    decideOrderDispute,
  };
};

interface LockedDisputeRow {
  id: string;
  order_id: string;
  decision: DisputeDecisionType | null;
}

const loadPrisma = async () => {
  const { prisma } = await import("@/lib/prisma");

  return prisma;
};

const resolveSupplierName = (supplier: {
  name: string;
  supplierProfile: { activeSubmission: { businessName: string } | null } | null;
}) => supplier.supplierProfile?.activeSubmission?.businessName ?? supplier.name;

const resolveFinalOrderStatus = (
  settlementType: SettlementTypeValue,
  status: GatewaySettlementStatus,
): OrderStatusValue => {
  if (status !== "succeeded") {
    return "disputed";
  }

  return settlementType === "payout" ? "completed" : "refunded";
};

export const disputeService = createDisputeService({
  listDisputes: async () => {
    const prisma = await loadPrisma();

    const rows = await prisma.orderDispute.findMany({
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        orderId: true,
        reason: true,
        decision: true,
        createdAt: true,
        order: {
          select: {
            orderCode: true,
            status: true,
            totalAmount: true,
            requesterNameSnapshot: true,
            supplier: {
              select: {
                name: true,
                supplierProfile: {
                  select: {
                    activeSubmission: { select: { businessName: true } },
                  },
                },
              },
            },
            escrowSettlement: { select: { status: true } },
          },
        },
      },
    });

    return rows.map((row) => ({
      disputeId: row.id,
      orderId: row.orderId,
      orderCode: row.order.orderCode,
      requesterName: row.order.requesterNameSnapshot,
      supplierName: resolveSupplierName(row.order.supplier),
      totalAmount: Number(row.order.totalAmount),
      reason: row.reason,
      reportedAt: row.createdAt.toISOString(),
      decision: row.decision,
      orderStatus: row.order.status,
      settlementStatus: row.order.escrowSettlement?.status ?? null,
    }));
  },

  findDisputeDetail: async (disputeId) => {
    const prisma = await loadPrisma();

    const row = await prisma.orderDispute.findUnique({
      where: { id: disputeId },
      select: {
        id: true,
        orderId: true,
        reason: true,
        decision: true,
        decisionNote: true,
        decidedAt: true,
        createdAt: true,
        decidedByAdmin: { select: { name: true } },
        order: {
          select: {
            orderCode: true,
            status: true,
            listingTitleSnapshot: true,
            listingUnitSnapshot: true,
            quantity: true,
            unitPriceSnapshot: true,
            totalAmount: true,
            requesterNameSnapshot: true,
            supplier: {
              select: {
                name: true,
                supplierProfile: {
                  select: {
                    activeSubmission: { select: { businessName: true } },
                  },
                },
              },
            },
            paymentTransactions: {
              orderBy: { createdAt: "desc" },
              take: 1,
              select: { status: true, paidAt: true },
            },
            escrowSettlement: {
              select: {
                settlementType: true,
                status: true,
                providerReferenceId: true,
                settledAt: true,
                retryCount: true,
                lastErrorCode: true,
              },
            },
          },
        },
      },
    });

    if (row === null) {
      return null;
    }

    const latestPayment = row.order.paymentTransactions.at(0) ?? null;
    const settlement = row.order.escrowSettlement;

    return {
      disputeId: row.id,
      orderId: row.orderId,
      orderCode: row.order.orderCode,
      orderStatus: row.order.status,
      listingTitle: row.order.listingTitleSnapshot,
      listingUnit: row.order.listingUnitSnapshot,
      quantity: row.order.quantity,
      unitPrice: Number(row.order.unitPriceSnapshot),
      totalAmount: Number(row.order.totalAmount),
      requesterName: row.order.requesterNameSnapshot,
      supplierName: resolveSupplierName(row.order.supplier),
      reason: row.reason,
      reportedAt: row.createdAt.toISOString(),
      decision: row.decision,
      decisionNote: row.decisionNote,
      decidedAt: row.decidedAt === null ? null : row.decidedAt.toISOString(),
      decidedByAdminName: row.decidedByAdmin?.name ?? null,
      paymentStatus: latestPayment?.status ?? null,
      paymentPaidAt:
        latestPayment?.paidAt === null || latestPayment?.paidAt === undefined
          ? null
          : latestPayment.paidAt.toISOString(),
      settlementType: settlement?.settlementType ?? null,
      settlementStatus: settlement?.status ?? null,
      settlementProviderReferenceId: settlement?.providerReferenceId ?? null,
      settlementSettledAt:
        settlement?.settledAt === null || settlement?.settledAt === undefined
          ? null
          : settlement.settledAt.toISOString(),
      settlementRetryCount: settlement?.retryCount ?? 0,
      settlementLastErrorCode: settlement?.lastErrorCode ?? null,
    };
  },

  recordDecisionAndCreateSettlement: async ({
    disputeId,
    adminUserId,
    decision,
    decisionNote,
    decidedAt,
  }) => {
    const prisma = await loadPrisma();

    return await prisma.$transaction(async (tx) => {
      const lockedDisputes = await tx.$queryRaw<LockedDisputeRow[]>`
        SELECT "id", "order_id", "decision"
        FROM "order_disputes"
        WHERE "id" = ${disputeId}::uuid
        FOR UPDATE
      `;

      const lockedDispute = lockedDisputes.at(0);

      if (lockedDispute === undefined) {
        throw new DomainError({
          code: "NOT_FOUND",
          httpStatus: HTTP_NOT_FOUND,
          safeMessage: "Laporan sengketa tidak ditemukan.",
        });
      }

      if (lockedDispute.decision !== null) {
        throw new DomainError({
          code: "ALREADY_DECIDED",
          httpStatus: HTTP_CONFLICT,
          safeMessage: "Sengketa pesanan ini sudah diputuskan sebelumnya.",
        });
      }

      await tx.$queryRaw`
        SELECT "id" FROM "orders" WHERE "id" = ${lockedDispute.order_id}::uuid FOR UPDATE
      `;

      const order = await tx.order.findUnique({
        where: { id: lockedDispute.order_id },
        select: {
          id: true,
          orderCode: true,
          listingTitleSnapshot: true,
          requesterUserId: true,
          supplierUserId: true,
          status: true,
          totalAmount: true,
          escrowSettlement: { select: { id: true } },
        },
      });

      if (order === null) {
        throw new DomainError({
          code: "NOT_FOUND",
          httpStatus: HTTP_NOT_FOUND,
          safeMessage: "Pesanan terkait sengketa tidak ditemukan.",
        });
      }

      if (order.escrowSettlement !== null) {
        throw new DomainError({
          code: "ALREADY_DECIDED",
          httpStatus: HTTP_CONFLICT,
          safeMessage: "Penyelesaian dana untuk pesanan ini sudah dimulai.",
        });
      }

      if (order.status !== "disputed") {
        throw new DomainError({
          code: "INVALID_STATE_TRANSITION",
          httpStatus: HTTP_CONFLICT,
          safeMessage: "Pesanan tidak dalam status sengketa.",
        });
      }

      const updated = await tx.orderDispute.updateMany({
        where: { id: disputeId, decision: null },
        data: {
          decision,
          decisionNote,
          decidedByAdminId: adminUserId,
          decidedAt,
        },
      });

      if (updated.count === 0) {
        throw new DomainError({
          code: "ALREADY_DECIDED",
          httpStatus: HTTP_CONFLICT,
          safeMessage: "Sengketa pesanan ini sudah diputuskan sebelumnya.",
        });
      }

      const isRelease = decision === "release_to_supplier";
      const settlementType: SettlementTypeValue = isRelease
        ? "payout"
        : "refund";
      const idempotencyKey = buildDisputeIdempotencyKey(
        order.id,
        settlementType,
      );

      const settlement = await tx.escrowSettlement.create({
        data: {
          orderId: order.id,
          settlementType,
          triggerSource: isRelease
            ? "admin_dispute_release"
            : "admin_dispute_refund",
          amount: order.totalAmount,
          status: "pending",
          idempotencyKey,
        },
        select: { id: true },
      });

      const decisionLabel = isRelease
        ? "dana dilepas ke Pemasok"
        : "dana dikembalikan ke Peminta";

      await tx.notification.createMany({
        data: [
          {
            recipientUserId: order.requesterUserId,
            category: "order_dispute_decided",
            entityType: "order",
            entityId: order.id,
            dedupKey: `dispute-decided:${order.id}:requester`,
            title: `Keputusan sengketa ${order.orderCode}`,
            body: `Admin telah menetapkan keputusan untuk pesanan ${order.listingTitleSnapshot}: ${decisionLabel}.`,
          },
          {
            recipientUserId: order.supplierUserId,
            category: "order_dispute_decided",
            entityType: "order",
            entityId: order.id,
            dedupKey: `dispute-decided:${order.id}:supplier`,
            title: `Keputusan sengketa ${order.orderCode}`,
            body: `Admin telah menetapkan keputusan untuk pesanan ${order.listingTitleSnapshot}: ${decisionLabel}.`,
          },
        ],
        skipDuplicates: true,
      });

      return {
        disputeId,
        orderId: order.id,
        orderCode: order.orderCode,
        settlementId: settlement.id,
        settlementType,
        amount: Number(order.totalAmount),
        idempotencyKey,
        decidedAt,
      };
    });
  },

  finalizeSettlement: async ({
    settlementId,
    orderId,
    settlementType,
    outcome,
    settledAt,
  }) => {
    const prisma = await loadPrisma();
    const orderStatus = resolveFinalOrderStatus(settlementType, outcome.status);

    await prisma.$transaction(async (tx) => {
      await tx.escrowSettlement.update({
        where: { id: settlementId },
        data: {
          status: outcome.status,
          providerReferenceId: outcome.providerReferenceId,
          settledAt: outcome.status === "succeeded" ? settledAt : null,
          retryCount:
            outcome.status === "failed" ? { increment: 1 } : undefined,
          lastErrorCode:
            outcome.status === "failed"
              ? (outcome.errorCode ?? "SETTLEMENT_FAILED")
              : null,
        },
      });

      if (outcome.status === "succeeded") {
        // SR-405-02: Refunded disputed orders never restore listing stock.
        await tx.order.update({
          where: { id: orderId },
          data: {
            status: orderStatus,
            completedAt: orderStatus === "completed" ? settledAt : undefined,
          },
        });
      }
    });

    return {
      orderStatus,
      settlementStatus: outcome.status,
    };
  },

  gateway: createSandboxPaymentGatewayAdapter(),
  logSecurityEvent,
});
