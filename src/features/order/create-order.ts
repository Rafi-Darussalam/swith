import { randomBytes } from "node:crypto";
import { z } from "zod";

import { prisma } from "@/lib/prisma";

const PAYMENT_WINDOW_MS = 60 * 60 * 1000;
const MAX_PENDING_ORDERS_PER_REQUESTER = 3;
const ORDER_CODE_RANDOM_BYTES = 2;

export const createOrderInputSchema = z.object({
  listingId: z.uuid(),
  quantity: z.number().int().min(1),
  expectedUnitPrice: z.number().int().min(0),
});

export type CreateOrderInput = z.infer<typeof createOrderInputSchema>;

export interface CreateOrderOutput {
  id: string;
  orderCode: string;
  status: "pending_payment";
  quantity: number;
  unitPriceSnapshot: number;
  totalAmount: number;
  listingTitleSnapshot: string;
  listingUnitSnapshot: string;
  paymentExpiresAt: string;
}

export class OrderDomainError extends Error {
  readonly code: string;
  readonly httpStatus: number;
  readonly details?: Record<string, unknown>;

  constructor(
    code: string,
    httpStatus: number,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "OrderDomainError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.details = details;
  }
}

const generateOrderCode = (now: Date) => {
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  const day = String(now.getUTCDate()).padStart(2, "0");
  const suffix = randomBytes(ORDER_CODE_RANDOM_BYTES)
    .toString("hex")
    .toUpperCase();

  return `SW-${year}${month}${day}-${suffix}`;
};

export const createOrder = async (params: {
  requesterUserId: string;
  role: string | undefined;
  input: CreateOrderInput;
}) => {
  const { requesterUserId, role, input } = params;

  if (role !== "peminta") {
    throw new OrderDomainError(
      "FORBIDDEN",
      403,
      "Hanya Peminta yang dapat membuat pesanan.",
    );
  }

  const requesterProfile = await prisma.requesterProfile.findUnique({
    where: { userId: requesterUserId },
    select: {
      name: true,
      requesterType: true,
      whatsappNumber: true,
      regency: { select: { name: true } },
      district: { select: { name: true } },
    },
  });

  if (requesterProfile === null) {
    throw new OrderDomainError(
      "PROFILE_INCOMPLETE",
      403,
      "Lengkapi profil Peminta terlebih dahulu sebelum membuat pesanan.",
    );
  }

  const now = new Date();

  return await prisma.$transaction(async (tx) => {
    const [activePendingCount, existingSameListing] = await Promise.all([
      tx.order.count({
        where: {
          requesterUserId,
          status: "pending_payment",
          paymentExpiresAt: { gt: now },
        },
      }),
      tx.order.findFirst({
        where: {
          requesterUserId,
          listingId: input.listingId,
          status: "pending_payment",
          paymentExpiresAt: { gt: now },
        },
        select: { id: true },
      }),
    ]);

    if (activePendingCount >= MAX_PENDING_ORDERS_PER_REQUESTER) {
      throw new OrderDomainError(
        "QUOTA_EXCEEDED",
        422,
        "Batas maksimal pesanan menunggu pembayaran (3) telah tercapai.",
      );
    }

    if (existingSameListing !== null) {
      throw new OrderDomainError(
        "QUOTA_EXCEEDED",
        422,
        "Anda sudah memiliki pesanan aktif yang menunggu pembayaran untuk barang ini.",
      );
    }

    const listing = await tx.listing.findUnique({
      where: { id: input.listingId },
      select: {
        id: true,
        supplierUserId: true,
        listingType: true,
        title: true,
        unit: true,
        pricePerUnit: true,
        stockQuantity: true,
        status: true,
      },
    });

    if (listing === null || listing.status !== "active") {
      throw new OrderDomainError(
        "NOT_FOUND",
        404,
        "Barang tidak ditemukan atau sudah tidak tersedia.",
      );
    }

    if (listing.supplierUserId === requesterUserId) {
      throw new OrderDomainError(
        "FORBIDDEN",
        403,
        "Anda tidak dapat memesan barang milik sendiri.",
      );
    }

    if (listing.listingType !== "paid" || listing.pricePerUnit === null) {
      throw new OrderDomainError(
        "VALIDATION_ERROR",
        400,
        "Barang ini bukan barang berbayar.",
      );
    }

    const currentUnitPrice = Number(listing.pricePerUnit);

    if (currentUnitPrice !== input.expectedUnitPrice) {
      throw new OrderDomainError(
        "PRICE_CHANGED",
        409,
        "Harga barang telah berubah sebelum pesanan dibuat. Silakan periksa harga terbaru.",
        { currentUnitPrice },
      );
    }

    const updated = await tx.listing.updateMany({
      where: {
        id: listing.id,
        status: "active",
        stockQuantity: { gte: input.quantity },
      },
      data: {
        stockQuantity: { decrement: input.quantity },
      },
    });

    if (updated.count === 0) {
      throw new OrderDomainError(
        "STOCK_INSUFFICIENT",
        409,
        "Stok barang tidak mencukupi.",
      );
    }

    if (listing.stockQuantity - input.quantity === 0) {
      await tx.listing.update({
        where: { id: listing.id },
        data: { status: "out_of_stock" },
      });
    }

    const totalAmountBigInt = listing.pricePerUnit * BigInt(input.quantity);
    const paymentExpiresAt = new Date(now.getTime() + PAYMENT_WINDOW_MS);

    const order = await tx.order.create({
      data: {
        orderCode: generateOrderCode(now),
        listingId: listing.id,
        supplierUserId: listing.supplierUserId,
        requesterUserId,
        quantity: input.quantity,
        unitPriceSnapshot: listing.pricePerUnit,
        totalAmount: totalAmountBigInt,
        listingTitleSnapshot: listing.title,
        listingUnitSnapshot: listing.unit,
        requesterNameSnapshot: requesterProfile.name,
        requesterTypeSnapshot: requesterProfile.requesterType,
        requesterRegencyNameSnapshot: requesterProfile.regency.name,
        requesterDistrictNameSnapshot: requesterProfile.district.name,
        requesterWhatsappSnapshot: requesterProfile.whatsappNumber,
        status: "pending_payment",
        paymentExpiresAt,
      },
      select: {
        id: true,
        orderCode: true,
        quantity: true,
        unitPriceSnapshot: true,
        totalAmount: true,
        listingTitleSnapshot: true,
        listingUnitSnapshot: true,
        paymentExpiresAt: true,
      },
    });

    return {
      id: order.id,
      orderCode: order.orderCode,
      status: "pending_payment",
      quantity: order.quantity,
      unitPriceSnapshot: Number(order.unitPriceSnapshot),
      totalAmount: Number(order.totalAmount),
      listingTitleSnapshot: order.listingTitleSnapshot,
      listingUnitSnapshot: order.listingUnitSnapshot,
      paymentExpiresAt: order.paymentExpiresAt.toISOString(),
    } satisfies CreateOrderOutput;
  });
};
