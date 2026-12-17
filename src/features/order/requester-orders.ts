import { headers } from "next/headers";
import { z } from "zod";

import type {
  OrderStatus,
  SettlementStatus,
  SettlementType,
} from "@/generated/prisma/enums";
import { auth } from "@/lib/auth";
import { DomainError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 30;

const WHATSAPP_VISIBLE_STATUSES = new Set<OrderStatus>([
  "paid",
  "completed",
  "disputed",
  "refunded",
]);

export const requesterOrdersQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(DEFAULT_PAGE),
    limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(DEFAULT_LIMIT),
    status: z
      .enum([
        "pending_payment",
        "paid",
        "completed",
        "cancelled",
        "disputed",
        "refunded",
      ])
      .optional(),
  })
  .strict();

export type RequesterOrdersQuery = z.input<typeof requesterOrdersQuerySchema>;

export interface RequesterOrderHistoryItem {
  id: string;
  orderCode: string;
  listingId: string;
  listingTitleSnapshot: string;
  listingUnitSnapshot: string;
  quantity: number;
  unitPriceSnapshot: number;
  totalAmount: number;
  status: OrderStatus;
  supplier: {
    businessName: string;
    whatsappNumber: string | null;
  };
  settlement: {
    settlementType: SettlementType;
    status: SettlementStatus;
    settledAt: string | null;
  } | null;
  createdAt: string;
  paidAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
}

export const getRequesterOrders = async (params: {
  requesterUserId: string;
  role: string | undefined;
  query?: RequesterOrdersQuery;
}) => {
  const { requesterUserId, role } = params;

  if (role !== "peminta") {
    throw new DomainError({
      code: "FORBIDDEN",
      httpStatus: 403,
      safeMessage: "Hanya Peminta yang dapat mengakses riwayat pesanan.",
    });
  }

  const parsed = requesterOrdersQuerySchema.safeParse(params.query ?? {});

  if (!parsed.success) {
    throw new DomainError({
      code: "VALIDATION_ERROR",
      httpStatus: 400,
      safeMessage:
        "Parameter paginasi atau filter riwayat pesanan tidak valid.",
    });
  }

  const { page, limit, status } = parsed.data;
  const skip = (page - 1) * limit;

  const where = {
    requesterUserId,
    ...(status !== undefined ? { status } : {}),
  };

  const total = await prisma.order.count({ where });
  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

  if (total === 0 || page > totalPages) {
    return {
      data: [] satisfies RequesterOrderHistoryItem[],
      meta: {
        page,
        limit,
        total,
        totalPages,
      },
    };
  }

  const orders = await prisma.order.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip,
    take: limit,
    select: {
      id: true,
      orderCode: true,
      listingId: true,
      listingTitleSnapshot: true,
      listingUnitSnapshot: true,
      quantity: true,
      unitPriceSnapshot: true,
      totalAmount: true,
      status: true,
      createdAt: true,
      paidAt: true,
      completedAt: true,
      cancelledAt: true,
      escrowSettlement: {
        select: {
          settlementType: true,
          status: true,
          settledAt: true,
        },
      },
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
    },
  });

  const data: RequesterOrderHistoryItem[] = orders.map((order) => {
    const activeSubmission = order.supplier.supplierProfile?.activeSubmission;
    const canSeeWhatsapp = WHATSAPP_VISIBLE_STATUSES.has(order.status);

    return {
      id: order.id,
      orderCode: order.orderCode,
      listingId: order.listingId,
      listingTitleSnapshot: order.listingTitleSnapshot,
      listingUnitSnapshot: order.listingUnitSnapshot,
      quantity: order.quantity,
      unitPriceSnapshot: Number(order.unitPriceSnapshot),
      totalAmount: Number(order.totalAmount),
      status: order.status,
      supplier: {
        businessName: activeSubmission?.businessName ?? "",
        whatsappNumber: canSeeWhatsapp
          ? (activeSubmission?.whatsappNumber ?? null)
          : null,
      },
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
      createdAt: order.createdAt.toISOString(),
      paidAt: order.paidAt === null ? null : order.paidAt.toISOString(),
      completedAt:
        order.completedAt === null ? null : order.completedAt.toISOString(),
      cancelledAt:
        order.cancelledAt === null ? null : order.cancelledAt.toISOString(),
    };
  });

  return {
    data,
    meta: {
      page,
      limit,
      total,
      totalPages,
    },
  };
};

export const getAuthenticatedRequesterOrders = async (
  query?: RequesterOrdersQuery,
) => {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (session === null) {
    throw new DomainError({
      code: "UNAUTHENTICATED",
      httpStatus: 401,
      safeMessage:
        "Silakan login terlebih dahulu untuk melihat riwayat pesanan.",
    });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true },
  });

  return await getRequesterOrders({
    requesterUserId: session.user.id,
    role: user?.role,
    query,
  });
};
