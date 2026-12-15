import { z } from "zod";

import type { OrderStatus } from "@/generated/prisma/enums";
import { OrderDomainError } from "@/features/order/order-error";
import { prisma } from "@/lib/prisma";

const DEFAULT_PAGE = 1;
const MAX_PAGE = 1000;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 30;

const WHATSAPP_VISIBLE_STATUSES = new Set<OrderStatus>([
  "paid",
  "completed",
  "disputed",
  "refunded",
]);

export const supplierOrdersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(MAX_PAGE).default(DEFAULT_PAGE),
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
});

export type SupplierOrdersQuery = z.infer<typeof supplierOrdersQuerySchema>;

export interface SupplierOrderItem {
  id: string;
  orderCode: string;
  listingId: string;
  listingTitleSnapshot: string;
  listingUnitSnapshot: string;
  quantity: number;
  unitPriceSnapshot: number;
  totalAmount: number;
  status: OrderStatus;
  requester: {
    name: string;
    type: string;
    regencyName: string;
    districtName: string;
    whatsappNumber: string | null;
  };
  createdAt: string;
  paidAt: string | null;
}

export const getSupplierOrders = async (params: {
  supplierUserId: string;
  role: string | undefined;
  query?: SupplierOrdersQuery;
}) => {
  const { supplierUserId, role } = params;

  if (role !== "pemasok") {
    throw new OrderDomainError(
      "FORBIDDEN",
      403,
      "Hanya Pemasok yang dapat mengakses daftar pesanan masuk.",
    );
  }

  const parsedQuery = supplierOrdersQuerySchema.parse(params.query ?? {});
  const { page, limit, status } = parsedQuery;
  const skip = (page - 1) * limit;

  const where = {
    supplierUserId,
    ...(status !== undefined ? { status } : {}),
  };

  const [orders, total] = await Promise.all([
    prisma.order.findMany({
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
        requesterNameSnapshot: true,
        requesterTypeSnapshot: true,
        requesterRegencyNameSnapshot: true,
        requesterDistrictNameSnapshot: true,
        requesterWhatsappSnapshot: true,
        createdAt: true,
        paidAt: true,
      },
    }),
    prisma.order.count({ where }),
  ]);

  const data: SupplierOrderItem[] = orders.map((order) => ({
    id: order.id,
    orderCode: order.orderCode,
    listingId: order.listingId,
    listingTitleSnapshot: order.listingTitleSnapshot,
    listingUnitSnapshot: order.listingUnitSnapshot,
    quantity: order.quantity,
    unitPriceSnapshot: Number(order.unitPriceSnapshot),
    totalAmount: Number(order.totalAmount),
    status: order.status,
    requester: {
      name: order.requesterNameSnapshot,
      type: order.requesterTypeSnapshot,
      regencyName: order.requesterRegencyNameSnapshot,
      districtName: order.requesterDistrictNameSnapshot,
      whatsappNumber: WHATSAPP_VISIBLE_STATUSES.has(order.status)
        ? order.requesterWhatsappSnapshot
        : null,
    },
    createdAt: order.createdAt.toISOString(),
    paidAt: order.paidAt === null ? null : order.paidAt.toISOString(),
  }));

  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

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
