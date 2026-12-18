import { randomUUID } from "node:crypto";

import { DomainError } from "@/lib/errors";
import { logSecurityEvent } from "@/lib/logger";
import type { SecurityLogEntry } from "@/lib/logger";
import { SETTLEMENT_STALE_THRESHOLD_MS } from "@/modules/order/dispute-service";
import type { AppUserRole } from "@/shared/schemas/auth.schema";
import type { SupplierBusinessType } from "@/shared/schemas/profile";

const HTTP_FORBIDDEN = 403;
const RECENT_ITEMS_LIMIT = 5;

export interface AdminDashboardActor {
  userId: string;
  role: AppUserRole;
}

export interface AdminDashboardCounts {
  pendingVerifications: number;
  verifiedSuppliers: number;
  openDisputes: number;
  settlementsNeedingAction: number;
}

export interface RecentSubmissionItem {
  submissionId: string;
  businessName: string;
  businessType: SupplierBusinessType;
  submissionType: "initial" | "revision";
  submittedAt: string;
}

export interface RecentDisputeItem {
  disputeId: string;
  orderCode: string;
  requesterName: string;
  totalAmount: number;
  reportedAt: string;
}

export interface AdminDashboardSummary {
  counts: AdminDashboardCounts;
  recentSubmissions: RecentSubmissionItem[];
  recentDisputes: RecentDisputeItem[];
}

export interface AdminDashboardDependencies {
  loadCounts: () => Promise<AdminDashboardCounts>;
  loadRecentSubmissions: (limit: number) => Promise<RecentSubmissionItem[]>;
  loadRecentDisputes: (limit: number) => Promise<RecentDisputeItem[]>;
  logSecurityEvent: (entry: SecurityLogEntry) => void;
}

export const buildSettlementsNeedingActionWhere = (
  referenceNow: Date = new Date(),
) => {
  const staleCutoff = new Date(
    referenceNow.getTime() - SETTLEMENT_STALE_THRESHOLD_MS,
  );

  return {
    OR: [
      { status: "failed" as const },
      {
        status: { in: ["pending" as const, "processing" as const] },
        updatedAt: { lte: staleCutoff },
      },
    ],
  };
};

export const createAdminDashboardService = (
  deps: AdminDashboardDependencies,
) => {
  const getSummary = async (
    actor: AdminDashboardActor,
    requestId: string = randomUUID(),
  ): Promise<AdminDashboardSummary> => {
    if (actor.role !== "admin") {
      deps.logSecurityEvent({
        component: "admin-dashboard",
        actorId: actor.userId,
        event: "admin.dashboard.forbidden",
        outcome: "denied",
        requestId,
        details: { role: actor.role },
      });

      throw new DomainError({
        code: "FORBIDDEN",
        httpStatus: HTTP_FORBIDDEN,
        safeMessage: "Dashboard hanya dapat diakses oleh Admin.",
      });
    }

    const [counts, recentSubmissions, recentDisputes] = await Promise.all([
      deps.loadCounts(),
      deps.loadRecentSubmissions(RECENT_ITEMS_LIMIT),
      deps.loadRecentDisputes(RECENT_ITEMS_LIMIT),
    ]);

    return { counts, recentSubmissions, recentDisputes };
  };

  return { getSummary };
};

const loadPrisma = async () => {
  const { prisma } = await import("@/lib/prisma");

  return prisma;
};

export const adminDashboardService = createAdminDashboardService({
  loadCounts: async () => {
    const prisma = await loadPrisma();
    const settlementWhere = buildSettlementsNeedingActionWhere(new Date());

    const [
      pendingVerifications,
      verifiedSuppliers,
      openDisputes,
      settlementsNeedingAction,
    ] = await prisma.$transaction([
      prisma.supplierProfileSubmission.count({ where: { status: "pending" } }),
      prisma.supplierProfile.count({
        where: { verificationStatus: "verified" },
      }),
      prisma.orderDispute.count({ where: { decision: null } }),
      prisma.escrowSettlement.count({ where: settlementWhere }),
    ]);

    return {
      pendingVerifications,
      verifiedSuppliers,
      openDisputes,
      settlementsNeedingAction,
    };
  },

  loadRecentSubmissions: async (limit) => {
    const prisma = await loadPrisma();

    const rows = await prisma.supplierProfileSubmission.findMany({
      where: { status: "pending" },
      orderBy: { createdAt: "desc" },
      take: limit,
      select: {
        id: true,
        businessName: true,
        businessType: true,
        submissionType: true,
        createdAt: true,
      },
    });

    return rows.map((row) => ({
      submissionId: row.id,
      businessName: row.businessName,
      businessType: row.businessType,
      submissionType: row.submissionType,
      submittedAt: row.createdAt.toISOString(),
    }));
  },

  loadRecentDisputes: async (limit) => {
    const prisma = await loadPrisma();

    const rows = await prisma.orderDispute.findMany({
      where: { decision: null },
      orderBy: { createdAt: "desc" },
      take: limit,
      select: {
        id: true,
        createdAt: true,
        order: {
          select: {
            orderCode: true,
            requesterNameSnapshot: true,
            totalAmount: true,
          },
        },
      },
    });

    return rows.map((row) => ({
      disputeId: row.id,
      orderCode: row.order.orderCode,
      requesterName: row.order.requesterNameSnapshot,
      totalAmount: Number(row.order.totalAmount),
      reportedAt: row.createdAt.toISOString(),
    }));
  },

  logSecurityEvent,
});
