import { randomUUID } from "node:crypto";

import { DomainError } from "@/lib/errors";
import { logSecurityEvent } from "@/lib/logger";
import type { SecurityLogEntry } from "@/lib/logger";
import type { AppUserRole } from "@/shared/schemas/auth.schema";
import type {
  DecideOrderDisputeInput,
  DisputeDecisionType,
  RetryDisputeSettlementInput,
} from "@/shared/schemas/dispute";

import { createLazyEnvPaymentGatewayAdapter } from "./admin-settlement-gateway";
import type {
  ExecuteSettlementOutput,
  GatewaySettlementStatus,
  PaymentGatewayAdapter,
  SettlementExecutionModeValue,
} from "./admin-settlement-gateway";

const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;

const SECONDS_PER_MINUTE = 60;
const MS_PER_SECOND = 1000;

export const SETTLEMENT_STALE_MINUTES = 15;
export const SETTLEMENT_STALE_THRESHOLD_MS =
  SETTLEMENT_STALE_MINUTES * SECONDS_PER_MINUTE * MS_PER_SECOND;
export const SETTLEMENT_IN_FLIGHT_LOCK_MS = 15 * MS_PER_SECOND;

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
  | "pending"
  | "processing"
  | "pending_compliance"
  | "failed"
  | "rejected"
  | "reversed"
  | "manual_review"
  | "succeeded";

export type SettlementActionMode = "dispatch" | "reconcile";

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
  settlementType: SettlementTypeValue | null;
  settlementStatus: SettlementStatusValue | null;
  settlementExecutionMode: SettlementExecutionModeValue | null;
  settlementUpdatedAt: string | null;
  settlementNeedsAction: boolean;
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
  settlementExecutionMode: SettlementExecutionModeValue | null;
  settlementProviderReferenceId: string | null;
  settlementSettledAt: string | null;
  settlementUpdatedAt: string | null;
  settlementRetryCount: number;
  settlementLastErrorCode: string | null;
  settlementCanRetry: boolean;
}

export interface DisputeDecisionOutput {
  disputeId: string;
  orderId: string;
  decision: DisputeDecisionType;
  orderStatus: OrderStatusValue;
  settlementStatus: SettlementStatusValue;
  executionMode: SettlementExecutionModeValue;
  decidedAt: string;
}

export interface RetrySettlementOutput {
  disputeId: string;
  orderId: string;
  settlementId: string;
  settlementType: SettlementTypeValue;
  orderStatus: OrderStatusValue;
  settlementStatus: SettlementStatusValue;
  executionMode: SettlementExecutionModeValue;
  mode: SettlementActionMode;
  retryCount: number;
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

export interface ClaimedSettlementExecution {
  disputeId: string;
  orderId: string;
  orderCode: string;
  settlementId: string;
  settlementType: SettlementTypeValue;
  amount: number;
  idempotencyKey: string;
  providerReferenceId: string | null;
  mode: SettlementActionMode;
  retryCount: number;
}

export interface FinalizedSettlementRecord {
  orderStatus: OrderStatusValue;
  settlementStatus: SettlementStatusValue;
  executionMode: SettlementExecutionModeValue;
  retryCount: number;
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
  claimSettlementExecution: (params: {
    disputeId: string;
    isRetry: boolean;
    claimedAt: Date;
  }) => Promise<ClaimedSettlementExecution>;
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

export const isSettlementNeedingAction = (
  status: SettlementStatusValue | null,
  updatedAt: Date | null,
  referenceNow: Date = new Date(),
): boolean => {
  if (status === null) {
    return false;
  }

  if (status === "failed") {
    return true;
  }

  if (
    (status === "pending" || status === "processing") &&
    updatedAt !== null &&
    referenceNow.getTime() - updatedAt.getTime() >=
      SETTLEMENT_STALE_THRESHOLD_MS
  ) {
    return true;
  }

  return false;
};

export const canRetryDisputeSettlement = (
  decision: DisputeDecisionType | null,
  status: SettlementStatusValue | null,
): boolean => {
  if (decision === null || status === null) {
    return false;
  }

  return status === "failed" || status === "pending" || status === "processing";
};

const isTimeoutError = (error: unknown) =>
  error instanceof Error &&
  (error.name === "TimeoutError" ||
    error.name === "AbortError" ||
    error.message.toLowerCase().includes("timeout"));

const expectedSettlementTypeForDecision = (
  decision: DisputeDecisionType,
): SettlementTypeValue =>
  decision === "release_to_supplier" ? "payout" : "refund";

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

  const executeGatewayStep = async (
    claimed: ClaimedSettlementExecution,
  ): Promise<ExecuteSettlementOutput> => {
    try {
      if (claimed.mode === "reconcile") {
        return await deps.gateway.checkSettlementStatus({
          orderId: claimed.orderId,
          orderCode: claimed.orderCode,
          settlementType: claimed.settlementType,
          idempotencyKey: claimed.idempotencyKey,
          providerReferenceId: claimed.providerReferenceId,
        });
      }

      const settlementInput = {
        orderId: claimed.orderId,
        orderCode: claimed.orderCode,
        amount: claimed.amount,
        idempotencyKey: claimed.idempotencyKey,
      };

      return claimed.settlementType === "payout"
        ? await deps.gateway.executePayout(settlementInput)
        : await deps.gateway.executeRefund(settlementInput);
    } catch (error) {
      return {
        status: "processing",
        providerReferenceId: claimed.providerReferenceId,
        executionMode: deps.gateway.executionMode,
        errorCode: isTimeoutError(error)
          ? "GATEWAY_TIMEOUT"
          : "GATEWAY_UNCERTAIN",
      };
    }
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

    const claimed = await deps.claimSettlementExecution({
      disputeId: recorded.disputeId,
      isRetry: false,
      claimedAt: now(),
    });

    const gatewayOutcome = await executeGatewayStep(claimed);

    const finalized = await deps.finalizeSettlement({
      settlementId: claimed.settlementId,
      orderId: claimed.orderId,
      settlementType: claimed.settlementType,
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
        settlementId: claimed.settlementId,
        settlementStatus: finalized.settlementStatus,
        executionMode: finalized.executionMode,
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
      executionMode: finalized.executionMode,
      decidedAt: recorded.decidedAt.toISOString(),
    };
  };

  const retryDisputeSettlement = async (
    actor: DisputeActor,
    input: RetryDisputeSettlementInput,
    requestId: string = randomUUID(),
  ): Promise<RetrySettlementOutput> => {
    assertAdmin(actor, "dispute.settlement.retry.forbidden", requestId);

    const claimed = await deps.claimSettlementExecution({
      disputeId: input.disputeId,
      isRetry: true,
      claimedAt: now(),
    });

    const gatewayOutcome = await executeGatewayStep(claimed);

    const finalized = await deps.finalizeSettlement({
      settlementId: claimed.settlementId,
      orderId: claimed.orderId,
      settlementType: claimed.settlementType,
      outcome: gatewayOutcome,
      settledAt: now(),
    });

    deps.logSecurityEvent({
      component: "dispute",
      actorId: actor.userId,
      event: "dispute.settlement.retry",
      outcome: finalized.settlementStatus === "failed" ? "error" : "success",
      requestId,
      details: {
        disputeId: claimed.disputeId,
        orderId: claimed.orderId,
        settlementId: claimed.settlementId,
        settlementType: claimed.settlementType,
        mode: claimed.mode,
        settlementStatus: finalized.settlementStatus,
        executionMode: finalized.executionMode,
        orderStatus: finalized.orderStatus,
        retryCount: finalized.retryCount,
        providerReferenceId: gatewayOutcome.providerReferenceId,
      },
    });

    return {
      disputeId: claimed.disputeId,
      orderId: claimed.orderId,
      settlementId: claimed.settlementId,
      settlementType: claimed.settlementType,
      orderStatus: finalized.orderStatus,
      settlementStatus: finalized.settlementStatus,
      executionMode: finalized.executionMode,
      mode: claimed.mode,
      retryCount: finalized.retryCount,
    };
  };

  return {
    listOrderDisputes,
    getOrderDisputeDetail,
    decideOrderDispute,
    retryDisputeSettlement,
  };
};

interface LockedDisputeRow {
  id: string;
  order_id: string;
  decision: DisputeDecisionType | null;
}

interface LockedSettlementRow {
  id: string;
  order_id: string;
  settlement_type: SettlementTypeValue;
  amount: bigint;
  status: SettlementStatusValue;
  execution_mode: SettlementExecutionModeValue;
  idempotency_key: string;
  provider_reference_id: string | null;
  retry_count: number;
  updated_at: Date;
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

export const createPrismaDisputeService = (
  overrides: {
    gateway?: PaymentGatewayAdapter;
    now?: () => Date;
    logSecurityEvent?: (entry: SecurityLogEntry) => void;
  } = {},
) =>
  createDisputeService({
    listDisputes: async () => {
      const prisma = await loadPrisma();
      const referenceNow = overrides.now ? overrides.now() : new Date();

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
              escrowSettlement: {
                select: {
                  settlementType: true,
                  status: true,
                  executionMode: true,
                  updatedAt: true,
                },
              },
            },
          },
        },
      });

      return rows.map((row) => {
        const settlement = row.order.escrowSettlement;
        const settlementStatus = settlement?.status ?? null;

        return {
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
          settlementType: settlement?.settlementType ?? null,
          settlementStatus,
          settlementExecutionMode: settlement?.executionMode ?? null,
          settlementUpdatedAt:
            settlement === null ? null : settlement.updatedAt.toISOString(),
          settlementNeedsAction: isSettlementNeedingAction(
            settlementStatus,
            settlement?.updatedAt ?? null,
            referenceNow,
          ),
        };
      });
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
                  executionMode: true,
                  providerReferenceId: true,
                  settledAt: true,
                  updatedAt: true,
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
      const settlementStatus = settlement?.status ?? null;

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
        settlementStatus,
        settlementExecutionMode: settlement?.executionMode ?? null,
        settlementProviderReferenceId: settlement?.providerReferenceId ?? null,
        settlementSettledAt:
          settlement?.settledAt === null || settlement?.settledAt === undefined
            ? null
            : settlement.settledAt.toISOString(),
        settlementUpdatedAt:
          settlement === null ? null : settlement.updatedAt.toISOString(),
        settlementRetryCount: settlement?.retryCount ?? 0,
        settlementLastErrorCode: settlement?.lastErrorCode ?? null,
        settlementCanRetry: canRetryDisputeSettlement(
          row.decision,
          settlementStatus,
        ),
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

        const decisionSummary = isRelease
          ? "pelepasan dana ke Pemasok disetujui dan sedang diproses"
          : "pengembalian dana ke Peminta disetujui dan sedang diproses";

        await tx.notification.createMany({
          data: [
            {
              recipientUserId: order.requesterUserId,
              category: "order_dispute_decided",
              entityType: "order",
              entityId: order.id,
              dedupKey: `dispute-decided:${order.id}:requester`,
              title: `Keputusan sengketa ${order.orderCode} dicatat`,
              body: `Admin telah mencatat keputusan untuk pesanan ${order.listingTitleSnapshot}: ${decisionSummary}.`,
            },
            {
              recipientUserId: order.supplierUserId,
              category: "order_dispute_decided",
              entityType: "order",
              entityId: order.id,
              dedupKey: `dispute-decided:${order.id}:supplier`,
              title: `Keputusan sengketa ${order.orderCode} dicatat`,
              body: `Admin telah mencatat keputusan untuk pesanan ${order.listingTitleSnapshot}: ${decisionSummary}.`,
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

    claimSettlementExecution: async ({ disputeId, isRetry, claimedAt }) => {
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

        if (lockedDispute.decision === null) {
          throw new DomainError({
            code: "INVALID_STATE_TRANSITION",
            httpStatus: HTTP_CONFLICT,
            safeMessage: "Sengketa belum memiliki keputusan Admin.",
          });
        }

        const lockedSettlements = await tx.$queryRaw<LockedSettlementRow[]>`
          SELECT
            "id",
            "order_id",
            "settlement_type",
            "amount",
            "status",
            "execution_mode",
            "idempotency_key",
            "provider_reference_id",
            "retry_count",
            "updated_at"
          FROM "escrow_settlements"
          WHERE "order_id" = ${lockedDispute.order_id}::uuid
          FOR UPDATE
        `;

        const settlement = lockedSettlements.at(0);

        if (settlement === undefined) {
          throw new DomainError({
            code: "NOT_FOUND",
            httpStatus: HTTP_NOT_FOUND,
            safeMessage: "Data settlement untuk sengketa ini belum tersedia.",
          });
        }

        const expectedType = expectedSettlementTypeForDecision(
          lockedDispute.decision,
        );

        if (settlement.settlement_type !== expectedType) {
          throw new DomainError({
            code: "INVALID_STATE_TRANSITION",
            httpStatus: HTTP_CONFLICT,
            safeMessage:
              "Jenis settlement tidak sesuai dengan keputusan Admin.",
          });
        }

        if (settlement.status === "succeeded") {
          throw new DomainError({
            code: "INVALID_STATE_TRANSITION",
            httpStatus: HTTP_CONFLICT,
            safeMessage:
              "Settlement sudah berhasil diselesaikan dan tidak dapat diproses ulang.",
          });
        }

        const order = await tx.order.findUnique({
          where: { id: settlement.order_id },
          select: { orderCode: true },
        });

        if (order === null) {
          throw new DomainError({
            code: "NOT_FOUND",
            httpStatus: HTTP_NOT_FOUND,
            safeMessage: "Pesanan terkait settlement tidak ditemukan.",
          });
        }

        if (settlement.status === "processing") {
          const elapsedMs =
            claimedAt.getTime() - settlement.updated_at.getTime();

          if (!isRetry || elapsedMs < SETTLEMENT_IN_FLIGHT_LOCK_MS) {
            throw new DomainError({
              code: "INVALID_STATE_TRANSITION",
              httpStatus: HTTP_CONFLICT,
              safeMessage:
                "Settlement sedang diproses. Mohon tunggu sebelum melakukan rekonsiliasi.",
            });
          }

          const nextRetryCount = settlement.retry_count + 1;

          await tx.escrowSettlement.update({
            where: { id: settlement.id },
            data: {
              retryCount: nextRetryCount,
              updatedAt: claimedAt,
            },
          });

          return {
            disputeId,
            orderId: settlement.order_id,
            orderCode: order.orderCode,
            settlementId: settlement.id,
            settlementType: settlement.settlement_type,
            amount: Number(settlement.amount),
            idempotencyKey: settlement.idempotency_key,
            providerReferenceId: settlement.provider_reference_id,
            mode: "reconcile",
            retryCount: nextRetryCount,
          };
        }

        const nextRetryCount = isRetry
          ? settlement.retry_count + 1
          : settlement.retry_count;

        await tx.escrowSettlement.update({
          where: { id: settlement.id },
          data: {
            status: "processing",
            retryCount: nextRetryCount,
            updatedAt: claimedAt,
          },
        });

        return {
          disputeId,
          orderId: settlement.order_id,
          orderCode: order.orderCode,
          settlementId: settlement.id,
          settlementType: settlement.settlement_type,
          amount: Number(settlement.amount),
          idempotencyKey: settlement.idempotency_key,
          providerReferenceId: settlement.provider_reference_id,
          mode: "dispatch",
          retryCount: nextRetryCount,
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

      return await prisma.$transaction(async (tx) => {
        const lockedSettlements = await tx.$queryRaw<LockedSettlementRow[]>`
          SELECT
            "id",
            "order_id",
            "settlement_type",
            "amount",
            "status",
            "execution_mode",
            "idempotency_key",
            "provider_reference_id",
            "retry_count",
            "updated_at"
          FROM "escrow_settlements"
          WHERE "id" = ${settlementId}::uuid
          FOR UPDATE
        `;

        const current = lockedSettlements.at(0);

        if (current === undefined) {
          throw new DomainError({
            code: "NOT_FOUND",
            httpStatus: HTTP_NOT_FOUND,
            safeMessage: "Data settlement tidak ditemukan.",
          });
        }

        if (current.status === "succeeded") {
          return {
            orderStatus: resolveFinalOrderStatus(settlementType, "succeeded"),
            settlementStatus: "succeeded",
            executionMode: current.execution_mode,
            retryCount: current.retry_count,
          };
        }

        const orderStatus = resolveFinalOrderStatus(
          settlementType,
          outcome.status,
        );
        const resolvedRef =
          outcome.providerReferenceId ?? current.provider_reference_id;
        const nextErrorCode =
          outcome.status === "succeeded"
            ? null
            : (outcome.errorCode ?? "SETTLEMENT_FAILED");

        await tx.escrowSettlement.update({
          where: { id: settlementId },
          data: {
            status: outcome.status,
            executionMode: outcome.executionMode,
            providerReferenceId: resolvedRef,
            settledAt: outcome.status === "succeeded" ? settledAt : null,
            lastErrorCode: nextErrorCode,
            updatedAt: settledAt,
          },
        });

        const order = await tx.order.findUnique({
          where: { id: orderId },
          select: {
            id: true,
            orderCode: true,
            listingTitleSnapshot: true,
            requesterUserId: true,
            supplierUserId: true,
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

          if (order !== null) {
            const modeNote =
              outcome.executionMode === "simulation"
                ? " (mode simulasi sandbox)"
                : "";
            const outcomeLabel =
              settlementType === "payout"
                ? `pencairan dana ke Pemasok telah berhasil${modeNote}`
                : `pengembalian dana ke Peminta telah berhasil${modeNote}`;

            await tx.notification.createMany({
              data: [
                {
                  recipientUserId: order.requesterUserId,
                  category: "order_settlement_succeeded",
                  entityType: "order",
                  entityId: order.id,
                  dedupKey: `settlement-succeeded:${order.id}:requester`,
                  title: `Penyelesaian dana ${order.orderCode} berhasil`,
                  body: `Untuk pesanan ${order.listingTitleSnapshot}, ${outcomeLabel}.`,
                },
                {
                  recipientUserId: order.supplierUserId,
                  category: "order_settlement_succeeded",
                  entityType: "order",
                  entityId: order.id,
                  dedupKey: `settlement-succeeded:${order.id}:supplier`,
                  title: `Penyelesaian dana ${order.orderCode} berhasil`,
                  body: `Untuk pesanan ${order.listingTitleSnapshot}, ${outcomeLabel}.`,
                },
              ],
              skipDuplicates: true,
            });
          }
        } else if (outcome.status === "failed" && order !== null) {
          const actionLabel =
            settlementType === "payout"
              ? "pencairan dana ke Pemasok"
              : "pengembalian dana ke Peminta";

          await tx.notification.createMany({
            data: [
              {
                recipientUserId: order.requesterUserId,
                category: "order_settlement_failed",
                entityType: "order",
                entityId: order.id,
                dedupKey: `settlement-failed:${order.id}:attempt-${current.retry_count}:requester`,
                title: `Penyelesaian dana ${order.orderCode} perlu tindak lanjut`,
                body: `Proses ${actionLabel} untuk pesanan ${order.listingTitleSnapshot} gagal diproses dan sedang ditindaklanjuti oleh Admin.`,
              },
              {
                recipientUserId: order.supplierUserId,
                category: "order_settlement_failed",
                entityType: "order",
                entityId: order.id,
                dedupKey: `settlement-failed:${order.id}:attempt-${current.retry_count}:supplier`,
                title: `Penyelesaian dana ${order.orderCode} perlu tindak lanjut`,
                body: `Proses ${actionLabel} untuk pesanan ${order.listingTitleSnapshot} gagal diproses dan sedang ditindaklanjuti oleh Admin.`,
              },
            ],
            skipDuplicates: true,
          });
        }

        return {
          orderStatus,
          settlementStatus: outcome.status,
          executionMode: outcome.executionMode,
          retryCount: current.retry_count,
        };
      });
    },

    gateway: overrides.gateway ?? createLazyEnvPaymentGatewayAdapter(),
    logSecurityEvent: overrides.logSecurityEvent ?? logSecurityEvent,
    now: overrides.now,
  });

export const disputeService = createPrismaDisputeService();
