import { randomBytes } from "node:crypto";

import type { Prisma } from "@/generated/prisma/client";
import { DomainError } from "@/lib/errors";
import { logSecurityEvent } from "@/lib/logger";
import type { SecurityLogEntry } from "@/lib/logger";
import { reserveListingStockForOrderTx } from "@/modules/listing/listing-stock";
import type { LockedListingRecord } from "@/modules/listing/listing-stock";
import type { AppUserRole } from "@/shared/schemas/auth.schema";

import { expireOverduePendingOrdersForRequesterTx } from "./order-expiry";
import {
  MAX_PENDING_ORDERS_PER_REQUESTER,
  ORDER_PAYMENT_WINDOW_MS,
} from "./order-schema";
import type { CreateOrderInput, CreateOrderOutput } from "./order-schema";

const HTTP_BAD_REQUEST = 400;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const HTTP_UNPROCESSABLE_ENTITY = 422;
const ORDER_CODE_RANDOM_BYTES = 2;
const MAX_SAFE_BIGINT = BigInt(Number.MAX_SAFE_INTEGER);

export interface OrderActor {
  userId: string;
  role: AppUserRole;
}

export interface RequesterProfileSnapshotSource {
  name: string;
  requesterType: string;
  whatsappNumber: string;
  regencyName: string;
  districtName: string;
}

export interface CreateOrderTransactionOps {
  lockRequesterAccount: (requesterUserId: string) => Promise<boolean>;
  findRequesterProfile: (
    requesterUserId: string,
  ) => Promise<RequesterProfileSnapshotSource | null>;
  expireOverdueOrdersAndLockListings: (params: {
    requesterUserId: string;
    targetListingId: string;
    now: Date;
  }) => Promise<Map<string, LockedListingRecord>>;
  countActivePendingOrders: (requesterUserId: string) => Promise<number>;
  hasActivePendingOrderForListing: (params: {
    requesterUserId: string;
    listingId: string;
  }) => Promise<boolean>;
  reserveListingStock: (params: {
    listing: LockedListingRecord;
    quantity: number;
  }) => Promise<{ remainingStock: number; nextStatus: string }>;
  insertOrderAndNotification: (params: {
    orderCode: string;
    listingId: string;
    supplierUserId: string;
    requesterUserId: string;
    quantity: number;
    unitPriceSnapshot: bigint;
    totalAmount: bigint;
    listingTitleSnapshot: string;
    listingUnitSnapshot: string;
    requesterNameSnapshot: string;
    requesterTypeSnapshot: string;
    requesterRegencyNameSnapshot: string;
    requesterDistrictNameSnapshot: string;
    requesterWhatsappSnapshot: string;
    paymentExpiresAt: Date;
  }) => Promise<{
    id: string;
    orderCode: string;
    quantity: number;
    unitPriceSnapshot: bigint;
    totalAmount: bigint;
    listingTitleSnapshot: string;
    listingUnitSnapshot: string;
    paymentExpiresAt: Date;
    createdAt: Date;
  }>;
}

export interface OrderServiceDependencies {
  runInTransaction: <T>(
    callback: (ops: CreateOrderTransactionOps) => Promise<T>,
  ) => Promise<T>;
  now: () => Date;
  generateOrderCode: (now: Date) => string;
  logSecurityEvent: (entry: SecurityLogEntry) => void;
}

export interface CreateOrderOptions {
  requestId?: string;
  now?: Date;
}

export const generateOrderCode = (now: Date) => {
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  const day = String(now.getUTCDate()).padStart(2, "0");
  const suffix = randomBytes(ORDER_CODE_RANDOM_BYTES)
    .toString("hex")
    .toUpperCase();

  return `SW-${year}${month}${day}-${suffix}`;
};

const isRequesterProfileComplete = (
  profile: RequesterProfileSnapshotSource | null,
): profile is RequesterProfileSnapshotSource => {
  if (profile === null) {
    return false;
  }

  return (
    profile.name.trim().length > 0 &&
    profile.requesterType.trim().length > 0 &&
    profile.whatsappNumber.trim().length > 0 &&
    profile.regencyName.trim().length > 0 &&
    profile.districtName.trim().length > 0
  );
};

const toSafeNumber = (value: bigint, fieldLabel: string) => {
  if (value <= BigInt(0) || value > MAX_SAFE_BIGINT) {
    throw new DomainError({
      code: "VALIDATION_ERROR",
      httpStatus: HTTP_BAD_REQUEST,
      safeMessage: `${fieldLabel} melebihi batas perhitungan yang valid.`,
    });
  }

  return Number(value);
};

const isUniquePendingOrderViolation = (error: unknown) => {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  const code = "code" in error ? error.code : undefined;

  if (code !== "P2002" && code !== "23505") {
    return false;
  }

  const message =
    error instanceof Error ? error.message : JSON.stringify(error);

  return message.includes("uq_order_one_pending_per_requester_listing");
};

const isUniqueOrderCodeViolation = (error: unknown) => {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  const code = "code" in error ? error.code : undefined;

  if (code !== "P2002" && code !== "23505") {
    return false;
  }

  const message =
    error instanceof Error ? error.message : JSON.stringify(error);

  return message.includes("order_code");
};

const MAX_ORDER_CODE_ATTEMPTS = 3;

export const createOrderService = (deps: OrderServiceDependencies) => {
  const createOrder = async (
    actor: OrderActor,
    input: CreateOrderInput,
    options?: CreateOrderOptions,
  ): Promise<CreateOrderOutput> => {
    const requestId = options?.requestId ?? "internal";

    if (actor.role !== "peminta") {
      deps.logSecurityEvent({
        component: "order",
        actorId: actor.userId,
        event: "create_order.forbidden_role",
        outcome: "denied",
        requestId,
        details: { role: actor.role },
      });

      throw new DomainError({
        code: "FORBIDDEN",
        httpStatus: HTTP_FORBIDDEN,
        safeMessage: "Hanya Peminta yang dapat membuat pesanan.",
      });
    }

    const now = options?.now ?? deps.now();

    return await deps.runInTransaction(async (ops) => {
      const accountExists = await ops.lockRequesterAccount(actor.userId);

      if (!accountExists) {
        throw new DomainError({
          code: "UNAUTHENTICATED",
          httpStatus: 401,
          safeMessage: "Sesi tidak valid. Silakan login kembali.",
        });
      }

      const requesterProfile = await ops.findRequesterProfile(actor.userId);

      if (!isRequesterProfileComplete(requesterProfile)) {
        deps.logSecurityEvent({
          component: "order",
          actorId: actor.userId,
          event: "create_order.profile_incomplete",
          outcome: "denied",
          requestId,
        });

        throw new DomainError({
          code: "PROFILE_INCOMPLETE",
          httpStatus: HTTP_FORBIDDEN,
          safeMessage:
            "Lengkapi profil Peminta terlebih dahulu sebelum membuat pesanan.",
        });
      }

      const lockedListings = await ops.expireOverdueOrdersAndLockListings({
        requesterUserId: actor.userId,
        targetListingId: input.listingId,
        now,
      });

      const hasPendingSameListing = await ops.hasActivePendingOrderForListing({
        requesterUserId: actor.userId,
        listingId: input.listingId,
      });

      if (hasPendingSameListing) {
        throw new DomainError({
          code: "QUOTA_EXCEEDED",
          httpStatus: HTTP_UNPROCESSABLE_ENTITY,
          safeMessage:
            "Anda sudah memiliki pesanan aktif yang menunggu pembayaran untuk barang ini.",
        });
      }

      const activePendingCount = await ops.countActivePendingOrders(
        actor.userId,
      );

      if (activePendingCount >= MAX_PENDING_ORDERS_PER_REQUESTER) {
        throw new DomainError({
          code: "QUOTA_EXCEEDED",
          httpStatus: HTTP_UNPROCESSABLE_ENTITY,
          safeMessage:
            "Batas maksimal pesanan menunggu pembayaran (3) telah tercapai.",
        });
      }

      const listing = lockedListings.get(input.listingId);

      if (listing === undefined) {
        throw new DomainError({
          code: "NOT_FOUND",
          httpStatus: HTTP_NOT_FOUND,
          safeMessage: "Barang tidak ditemukan.",
        });
      }

      if (listing.supplierUserId === actor.userId) {
        deps.logSecurityEvent({
          component: "order",
          actorId: actor.userId,
          event: "create_order.self_order_denied",
          outcome: "denied",
          requestId,
          details: { listingId: listing.id },
        });

        throw new DomainError({
          code: "FORBIDDEN",
          httpStatus: HTTP_FORBIDDEN,
          safeMessage: "Anda tidak dapat memesan barang milik sendiri.",
        });
      }

      if (
        listing.listingType !== "paid" ||
        listing.pricePerUnit === null ||
        listing.pricePerUnit <= BigInt(0)
      ) {
        throw new DomainError({
          code: "VALIDATION_ERROR",
          httpStatus: HTTP_BAD_REQUEST,
          safeMessage: "Barang ini bukan barang berbayar.",
        });
      }

      if (listing.status === "closed") {
        throw new DomainError({
          code: "INVALID_STATE_TRANSITION",
          httpStatus: HTTP_CONFLICT,
          safeMessage:
            "Postingan sudah ditutup dan tidak menerima pesanan baru.",
        });
      }

      if (
        listing.status === "out_of_stock" ||
        listing.stockQuantity < input.quantity
      ) {
        throw new DomainError({
          code: "STOCK_INSUFFICIENT",
          httpStatus: HTTP_CONFLICT,
          safeMessage: "Stok barang tidak mencukupi.",
        });
      }

      const currentUnitPrice = toSafeNumber(
        listing.pricePerUnit,
        "Harga satuan",
      );

      if (listing.pricePerUnit !== BigInt(input.expectedUnitPrice)) {
        throw new DomainError({
          code: "PRICE_CHANGED",
          httpStatus: HTTP_CONFLICT,
          safeMessage:
            "Harga barang telah berubah sebelum pesanan dibuat. Silakan periksa harga terbaru.",
          details: {
            currentUnitPrice,
          },
        });
      }

      const totalAmountBigInt = listing.pricePerUnit * BigInt(input.quantity);
      toSafeNumber(totalAmountBigInt, "Total pesanan");

      await ops.reserveListingStock({
        listing,
        quantity: input.quantity,
      });

      const paymentExpiresAt = new Date(
        now.getTime() + ORDER_PAYMENT_WINDOW_MS,
      );

      for (let attempt = 1; attempt <= MAX_ORDER_CODE_ATTEMPTS; attempt += 1) {
        try {
          const order = await ops.insertOrderAndNotification({
            orderCode: deps.generateOrderCode(now),
            listingId: listing.id,
            supplierUserId: listing.supplierUserId,
            requesterUserId: actor.userId,
            quantity: input.quantity,
            unitPriceSnapshot: listing.pricePerUnit,
            totalAmount: totalAmountBigInt,
            listingTitleSnapshot: listing.title,
            listingUnitSnapshot: listing.unit,
            requesterNameSnapshot: requesterProfile.name,
            requesterTypeSnapshot: requesterProfile.requesterType,
            requesterRegencyNameSnapshot: requesterProfile.regencyName,
            requesterDistrictNameSnapshot: requesterProfile.districtName,
            requesterWhatsappSnapshot: requesterProfile.whatsappNumber,
            paymentExpiresAt,
          });

          return {
            id: order.id,
            orderCode: order.orderCode,
            status: "pending_payment",
            quantity: order.quantity,
            unitPriceSnapshot: toSafeNumber(
              order.unitPriceSnapshot,
              "Harga satuan",
            ),
            totalAmount: toSafeNumber(order.totalAmount, "Total pesanan"),
            listingTitleSnapshot: order.listingTitleSnapshot,
            listingUnitSnapshot: order.listingUnitSnapshot,
            paymentExpiresAt: order.paymentExpiresAt.toISOString(),
            createdAt: order.createdAt.toISOString(),
          } satisfies CreateOrderOutput;
        } catch (error) {
          if (isUniquePendingOrderViolation(error)) {
            throw new DomainError({
              code: "QUOTA_EXCEEDED",
              httpStatus: HTTP_UNPROCESSABLE_ENTITY,
              safeMessage:
                "Anda sudah memiliki pesanan aktif yang menunggu pembayaran untuk barang ini.",
            });
          }

          if (
            isUniqueOrderCodeViolation(error) &&
            attempt < MAX_ORDER_CODE_ATTEMPTS
          ) {
            continue;
          }

          throw error;
        }
      }

      throw new DomainError({
        code: "INTERNAL_ERROR",
        httpStatus: 500,
        safeMessage: "Gagal membuat kode pesanan unik. Silakan coba lagi.",
      });
    });
  };

  return {
    createOrder,
  };
};

const createPrismaOrderTransactionOps = (
  tx: Prisma.TransactionClient,
): CreateOrderTransactionOps => ({
  lockRequesterAccount: async (requesterUserId) => {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id
      FROM "user"
      WHERE id = ${requesterUserId}
      FOR UPDATE
    `;

    return rows.length > 0;
  },

  findRequesterProfile: async (requesterUserId) => {
    const profile = await tx.requesterProfile.findUnique({
      where: { userId: requesterUserId },
      select: {
        name: true,
        requesterType: true,
        whatsappNumber: true,
        regency: { select: { name: true } },
        district: { select: { name: true } },
      },
    });

    if (profile === null) {
      return null;
    }

    return {
      name: profile.name,
      requesterType: profile.requesterType,
      whatsappNumber: profile.whatsappNumber,
      regencyName: profile.regency.name,
      districtName: profile.district.name,
    };
  },

  expireOverdueOrdersAndLockListings: async (params) =>
    await expireOverduePendingOrdersForRequesterTx(tx, params),

  countActivePendingOrders: async (requesterUserId) =>
    await tx.order.count({
      where: {
        requesterUserId,
        status: "pending_payment",
      },
    }),

  hasActivePendingOrderForListing: async ({ requesterUserId, listingId }) => {
    const existing = await tx.order.findFirst({
      where: {
        requesterUserId,
        listingId,
        status: "pending_payment",
      },
      select: { id: true },
    });

    return existing !== null;
  },

  reserveListingStock: async (params) =>
    await reserveListingStockForOrderTx(tx, params),

  insertOrderAndNotification: async (params) => {
    const order = await tx.order.create({
      data: {
        orderCode: params.orderCode,
        listingId: params.listingId,
        supplierUserId: params.supplierUserId,
        requesterUserId: params.requesterUserId,
        quantity: params.quantity,
        unitPriceSnapshot: params.unitPriceSnapshot,
        totalAmount: params.totalAmount,
        listingTitleSnapshot: params.listingTitleSnapshot,
        listingUnitSnapshot: params.listingUnitSnapshot,
        requesterNameSnapshot: params.requesterNameSnapshot,
        requesterTypeSnapshot: params.requesterTypeSnapshot,
        requesterRegencyNameSnapshot: params.requesterRegencyNameSnapshot,
        requesterDistrictNameSnapshot: params.requesterDistrictNameSnapshot,
        requesterWhatsappSnapshot: params.requesterWhatsappSnapshot,
        status: "pending_payment",
        paymentExpiresAt: params.paymentExpiresAt,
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
        createdAt: true,
      },
    });

    await tx.notification.createMany({
      data: [
        {
          recipientUserId: params.supplierUserId,
          category: "order_pending_payment",
          entityType: "order",
          entityId: order.id,
          dedupKey: `order:${order.id}:pending_payment:supplier`,
          title: "Pesanan Baru Masuk",
          body: `Pesanan ${order.orderCode} untuk "${order.listingTitleSnapshot}" (${order.quantity} ${order.listingUnitSnapshot}) sedang menunggu pembayaran.`,
        },
      ],
      skipDuplicates: true,
    });

    return order;
  },
});

const loadPrisma = async () => {
  const { prisma } = await import("@/lib/prisma");

  return prisma;
};

export const orderService = createOrderService({
  runInTransaction: async (callback) => {
    const prisma = await loadPrisma();

    return await prisma.$transaction(async (tx) => {
      const ops = createPrismaOrderTransactionOps(tx);

      return await callback(ops);
    });
  },
  now: () => new Date(),
  generateOrderCode,
  logSecurityEvent,
});
