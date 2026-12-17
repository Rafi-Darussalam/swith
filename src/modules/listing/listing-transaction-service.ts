import { randomBytes } from "node:crypto";

import { Prisma } from "@/generated/prisma/client";
import { DomainError } from "@/lib/errors";
import { hashIdentifier } from "@/lib/logger";
import { checkRateLimit } from "@/lib/rate-limit";
import { isRequesterProfileComplete, normalizeWhatsappNumber } from "@/shared/schemas/profile";
import type { AuthenticatedActor } from "@/lib/safe-action";
import type { CreateFreeRequestInput, CreateOrderInput } from "@/shared/schemas/listing-transactions";

const HTTP_BAD_REQUEST = 400;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_SERVICE_UNAVAILABLE = 503;
const ORDER_PAYMENT_WINDOW_MS = 60 * 60 * 1000;
const FREE_REQUEST_EXPIRY_MS = 14 * 24 * 60 * 60 * 1000;
const FREE_REQUEST_COOLDOWN_MS = 10 * 60 * 1000;
const MAX_PENDING_ORDERS_PER_REQUESTER = 3;
const MAX_PENDING_FREE_REQUESTS_PER_REQUESTER = 5;
const MAX_PENDING_FREE_REQUESTS_PER_LISTING = 20;

const throwRequesterProfileIncomplete = (): never => {
  throw new DomainError({
    code: "PROFILE_INCOMPLETE",
    httpStatus: HTTP_FORBIDDEN,
    safeMessage: "Lengkapi profil Peminta sebelum membuat transaksi.",
  });
};

const assertCompleteRequesterProfile = <
  T extends {
    name: string;
    requesterType: "umkm" | "pengrajin" | "pengepul" | "lainnya";
    regencyId: string;
    districtId: string;
    whatsappNumber: string;
  },
>(
  profile: T | null,
): T => {
  if (profile === null || !isRequesterProfileComplete(profile)) {
    return throwRequesterProfileIncomplete();
  }

  return profile;
};

const createOrderCode = (now: Date) => {
  const date = now.toISOString().slice(0, 10).replaceAll("-", "");
  const suffix = randomBytes(4).toString("hex").toUpperCase();
  return ["SW", date, suffix].join("-");
};

const assertVerifiedSupplier = (supplier: {
  supplierProfile: {
    verificationStatus: string;
    activeSubmissionId: string | null;
  } | null;
}) => {
  const supplierProfile = supplier.supplierProfile;
  if (
    supplierProfile === null ||
    supplierProfile.verificationStatus !== "verified" ||
    supplierProfile.activeSubmissionId === null
  ) {
    throw new DomainError({
      code: "FORBIDDEN",
      httpStatus: HTTP_FORBIDDEN,
      safeMessage:
        "Barang dari Pemasok yang belum terverifikasi tidak dapat ditransaksikan.",
    });
  }
};

const lockRequesterProfile = async (
  tx: Prisma.TransactionClient,
  userId: string,
) => {
  const rows = await tx.$queryRaw<{ id: string }[]>(Prisma.sql`
    SELECT "id"
    FROM "requester_profiles"
    WHERE "user_id" = ${userId}
    FOR UPDATE
  `);

  if (rows.length === 0) {
    throwRequesterProfileIncomplete();
  }
};

const lockListing = async (
  tx: Prisma.TransactionClient,
  listingId: string,
) => {
  const rows = await tx.$queryRaw<{ id: string }[]>(Prisma.sql`
    SELECT "id"
    FROM "listings"
    WHERE "id" = ${listingId}::uuid
    FOR UPDATE
  `);

  if (rows.length === 0) {
    throw new DomainError({
      code: "NOT_FOUND",
      httpStatus: HTTP_NOT_FOUND,
      safeMessage: "Barang tidak ditemukan atau sudah tidak tersedia.",
    });
  }
};

const expireRequesterOrders = async (
  tx: Prisma.TransactionClient,
  requesterUserId: string,
  listingId: string,
  now: Date,
) => {
  const expiredListingRows = await tx.$queryRaw<
    { listing_id: string }[]
  >(Prisma.sql`
    SELECT DISTINCT "listing_id"
    FROM "orders"
    WHERE (
        "requester_user_id" = ${requesterUserId}
        OR "listing_id" = ${listingId}::uuid
      )
      AND "status" = 'pending_payment'
      AND "payment_expires_at" <= ${now}
    ORDER BY "listing_id"
  `);

  const listingIds = [
    ...new Set([
      listingId,
      ...expiredListingRows.map((row) => row.listing_id),
    ]),
  ].sort();

  for (const currentListingId of listingIds) {
    await lockListing(tx, currentListingId);
  }

  const expiredOrders = await tx.$queryRaw<
    {
      id: string;
      listing_id: string;
      quantity: number;
      supplier_user_id: string;
      order_code: string;
    }[]
  >(Prisma.sql`
    SELECT
      "id",
      "listing_id",
      "quantity",
      "supplier_user_id",
      "order_code"
    FROM "orders"
    WHERE (
        "requester_user_id" = ${requesterUserId}
        OR "listing_id" = ${listingId}::uuid
      )
      AND "status" = 'pending_payment'
      AND "payment_expires_at" <= ${now}
    ORDER BY "listing_id", "id"
    FOR UPDATE SKIP LOCKED
  `);

  for (const expiredOrder of expiredOrders) {
    const updated = await tx.order.updateMany({
      where: {
        id: expiredOrder.id,
        status: "pending_payment",
        paymentExpiresAt: { lte: now },
      },
      data: {
        status: "cancelled",
        cancelledAt: now,
        cancelReason: "payment_expired",
      },
    });

    if (updated.count === 0) {
      continue;
    }

    const listing = await tx.listing.findUnique({
      where: { id: expiredOrder.listing_id },
      select: { status: true },
    });

    if (listing !== null) {
      await tx.listing.update({
        where: { id: expiredOrder.listing_id },
        data: {
          stockQuantity: { increment: expiredOrder.quantity },
          status: listing.status === "out_of_stock" ? "active" : listing.status,
          version: { increment: 1 },
        },
      });
    }

    await tx.notification.createMany({
      data: [
        {
          recipientUserId: requesterUserId,
          category: "order_cancelled",
          entityType: "order",
          entityId: expiredOrder.id,
          dedupKey: "order:" + expiredOrder.id + ":expired:requester",
          title: "Pesanan Kedaluwarsa",
          body:
            "Pesanan " +
            expiredOrder.order_code +
            " dibatalkan karena batas waktu pembayaran berakhir.",
        },
        {
          recipientUserId: expiredOrder.supplier_user_id,
          category: "order_cancelled",
          entityType: "order",
          entityId: expiredOrder.id,
          dedupKey: "order:" + expiredOrder.id + ":expired:supplier",
          title: "Pesanan Kedaluwarsa",
          body:
            "Pesanan " +
            expiredOrder.order_code +
            " dibatalkan karena batas waktu pembayaran berakhir.",
        },
      ],
      skipDuplicates: true,
    });
  }
};

export const listingTransactionService = {
  createOrder: async (
    actor: AuthenticatedActor,
    input: CreateOrderInput,
  ) => {
    const { prisma } = await import("@/lib/prisma");
    const now = new Date();

    return await prisma.$transaction(async (tx) => {
      await lockRequesterProfile(tx, actor.userId);
      await expireRequesterOrders(tx, actor.userId, input.listingId, now);

      const requester = assertCompleteRequesterProfile(
        await tx.requesterProfile.findUnique({
          where: { userId: actor.userId },
          select: {
            name: true,
            requesterType: true,
            regencyId: true,
            districtId: true,
            whatsappNumber: true,
            regency: { select: { name: true } },
            district: { select: { name: true } },
          },
        }),
      );

      await lockListing(tx, input.listingId);

      const listing = await tx.listing.findUnique({
        where: { id: input.listingId },
        select: {
          id: true,
          supplierUserId: true,
          title: true,
          listingType: true,
          status: true,
          stockQuantity: true,
          unit: true,
          pricePerUnit: true,
          supplier: {
            select: {
              supplierProfile: {
                select: {
                  verificationStatus: true,
                  activeSubmissionId: true,
                },
              },
            },
          },
        },
      });

      if (listing === null || listing.status === "closed") {
        throw new DomainError({
          code: "NOT_FOUND",
          httpStatus: HTTP_NOT_FOUND,
          safeMessage: "Barang tidak ditemukan atau sudah tidak tersedia.",
        });
      }

      if (listing.listingType !== "paid") {
        throw new DomainError({
          code: "VALIDATION_ERROR",
          httpStatus: HTTP_BAD_REQUEST,
          safeMessage: "Pesanan hanya dapat dibuat untuk barang berbayar.",
        });
      }

      assertVerifiedSupplier(listing.supplier);

      const currentUnitPrice =
        listing.pricePerUnit === null ? null : Number(listing.pricePerUnit);

      if (
        listing.pricePerUnit === null ||
        listing.pricePerUnit !== BigInt(input.expectedUnitPrice)
      ) {
        throw new DomainError({
          code: "PRICE_CHANGED",
          httpStatus: HTTP_CONFLICT,
          safeMessage:
            "Harga barang telah berubah. Periksa harga terbaru sebelum memesan.",
          details: { currentUnitPrice },
        });
      }

      if (listing.status !== "active" || input.quantity > listing.stockQuantity) {
        throw new DomainError({
          code: "STOCK_INSUFFICIENT",
          httpStatus: HTTP_CONFLICT,
          safeMessage:
            "Stok barang tidak mencukupi. Muat ulang data dan sesuaikan jumlah.",
          details: { currentStockQuantity: listing.stockQuantity },
        });
      }

      const pendingOrderCount = await tx.order.count({
        where: {
          requesterUserId: actor.userId,
          status: "pending_payment",
          paymentExpiresAt: { gt: now },
        },
      });

      if (pendingOrderCount >= MAX_PENDING_ORDERS_PER_REQUESTER) {
        throw new DomainError({
          code: "QUOTA_EXCEEDED",
          httpStatus: HTTP_TOO_MANY_REQUESTS,
          safeMessage:
            "Batas maksimal 3 pesanan yang menunggu pembayaran telah tercapai.",
        });
      }

      const pendingOrderForListing = await tx.order.findFirst({
        where: {
          requesterUserId: actor.userId,
          listingId: listing.id,
          status: "pending_payment",
          paymentExpiresAt: { gt: now },
        },
        select: { id: true },
      });

      if (pendingOrderForListing !== null) {
        throw new DomainError({
          code: "QUOTA_EXCEEDED",
          httpStatus: HTTP_CONFLICT,
          safeMessage:
            "Kamu sudah memiliki pesanan yang menunggu pembayaran untuk barang ini.",
        });
      }

      const nextStock = listing.stockQuantity - input.quantity;
      await tx.listing.update({
        where: { id: listing.id },
        data: {
          stockQuantity: nextStock,
          status: nextStock === 0 ? "out_of_stock" : "active",
          version: { increment: 1 },
        },
      });

      const unitPrice = listing.pricePerUnit;
      const totalAmount = unitPrice * BigInt(input.quantity);
      const order = await tx.order.create({
        data: {
          orderCode: createOrderCode(now),
          listingId: listing.id,
          supplierUserId: listing.supplierUserId,
          requesterUserId: actor.userId,
          quantity: input.quantity,
          unitPriceSnapshot: unitPrice,
          totalAmount,
          listingTitleSnapshot: listing.title,
          listingUnitSnapshot: listing.unit,
          requesterNameSnapshot: requester.name,
          requesterTypeSnapshot: requester.requesterType,
          requesterRegencyNameSnapshot: requester.regency.name,
          requesterDistrictNameSnapshot: requester.district.name,
          requesterWhatsappSnapshot: normalizeWhatsappNumber(
            requester.whatsappNumber,
          ),
          status: "pending_payment",
          paymentExpiresAt: new Date(now.getTime() + ORDER_PAYMENT_WINDOW_MS),
        },
        select: {
          id: true,
          orderCode: true,
          quantity: true,
          unitPriceSnapshot: true,
          totalAmount: true,
          status: true,
          paymentExpiresAt: true,
        },
      });

      await tx.notification.create({
        data: {
          recipientUserId: listing.supplierUserId,
          category: "order_created",
          entityType: "order",
          entityId: order.id,
          dedupKey: ["order", order.id, "pending_payment"].join(":"),
          title: "Pesanan Baru",
          body:
            "Ada pesanan baru untuk " +
            listing.title +
            " yang menunggu pembayaran.",
        },
      });

      return {
        id: order.id,
        orderCode: order.orderCode,
        status: order.status,
        quantity: order.quantity,
        unitPrice: Number(order.unitPriceSnapshot),
        totalAmount: order.totalAmount.toString(),
        remainingStock: nextStock,
        paymentExpiresAt: order.paymentExpiresAt.toISOString(),
      };
    });
  },

  createFreeRequest: async (
    actor: AuthenticatedActor,
    input: CreateFreeRequestInput,
    requestId: string,
  ) => {
    const actorHash = hashIdentifier(actor.userId);
    const rateLimit = await checkRateLimit({
      key: "free-request:user:" + actorHash,
      limit: 10,
      windowSeconds: 600,
      requestId,
      actorId: "user:" + actorHash,
    });

    if (!rateLimit.allowed) {
      throw new DomainError({
        code: "RATE_LIMITED",
        httpStatus: rateLimit.unavailable
          ? HTTP_SERVICE_UNAVAILABLE
          : HTTP_TOO_MANY_REQUESTS,
        safeMessage: rateLimit.unavailable
          ? "Layanan pembatasan permintaan sedang tidak tersedia. Coba lagi nanti."
          : "Terlalu banyak pengajuan. Coba lagi setelah beberapa saat.",
        retryAfterSeconds: rateLimit.retryAfterSeconds,
      });
    }

    const { prisma } = await import("@/lib/prisma");
    const now = new Date();

    return await prisma.$transaction(async (tx) => {
      await lockRequesterProfile(tx, actor.userId);

      const requester = assertCompleteRequesterProfile(
        await tx.requesterProfile.findUnique({
          where: { userId: actor.userId },
          select: {
            name: true,
            requesterType: true,
            regencyId: true,
            districtId: true,
            whatsappNumber: true,
            regency: { select: { name: true } },
            district: { select: { name: true } },
          },
        }),
      );

      await lockListing(tx, input.listingId);

      const listing = await tx.listing.findUnique({
        where: { id: input.listingId },
        select: {
          id: true,
          supplierUserId: true,
          title: true,
          listingType: true,
          status: true,
          stockQuantity: true,
          unit: true,
          supplier: {
            select: {
              supplierProfile: {
                select: {
                  verificationStatus: true,
                  activeSubmissionId: true,
                },
              },
            },
          },
        },
      });

      if (listing === null || listing.status === "closed") {
        throw new DomainError({
          code: "NOT_FOUND",
          httpStatus: HTTP_NOT_FOUND,
          safeMessage: "Barang tidak ditemukan atau sudah tidak tersedia.",
        });
      }

      if (listing.listingType !== "free") {
        throw new DomainError({
          code: "VALIDATION_ERROR",
          httpStatus: HTTP_BAD_REQUEST,
          safeMessage: "Permintaan hanya dapat dibuat untuk barang gratis.",
        });
      }

      assertVerifiedSupplier(listing.supplier);

      if (listing.status !== "active" || input.quantity > listing.stockQuantity) {
        throw new DomainError({
          code: "STOCK_INSUFFICIENT",
          httpStatus: HTTP_CONFLICT,
          safeMessage:
            "Stok barang tidak mencukupi. Muat ulang data dan sesuaikan jumlah.",
          details: { currentStockQuantity: listing.stockQuantity },
        });
      }

      const expiredRows = await tx.$queryRaw<
        {
          id: string;
          requester_user_id: string;
          listing_title_snapshot: string;
        }[]
      >(Prisma.sql`
        SELECT "id", "requester_user_id", "listing_title_snapshot"
        FROM "free_requests"
        WHERE "status" = 'pending'
          AND "expires_at" <= ${now}
          AND "requester_user_id" = ${actor.userId}
          AND "listing_id" = ${listing.id}::uuid
        ORDER BY "id"
        FOR UPDATE
      `);

      if (expiredRows.length > 0) {
        const expiredIds = expiredRows.map((row) => row.id);
        await tx.freeRequest.updateMany({
          where: { id: { in: expiredIds }, status: "pending" },
          data: { status: "expired", decidedAt: now },
        });
        await tx.freeRequestStatusHistory.createMany({
          data: expiredIds.map((id) => ({
            freeRequestId: id,
            actorType: "system" as const,
            actorUserId: null,
            fromStatus: "pending" as const,
            toStatus: "expired" as const,
            systemReason: "request_expired",
          })),
        });
        await tx.notification.createMany({
          data: expiredRows.map((row) => ({
            recipientUserId: row.requester_user_id,
            category: "free_request_expired",
            entityType: "free_request",
            entityId: row.id,
            dedupKey: "free_request:" + row.id + ":expired",
            title: "Permintaan Kedaluwarsa",
            body:
              "Permintaan untuk " +
              row.listing_title_snapshot +
              " kedaluwarsa setelah 14 hari.",
          })),
          skipDuplicates: true,
        });
      }

      const cooldownStart = new Date(now.getTime() - FREE_REQUEST_COOLDOWN_MS);
      const cancelledRequest = await tx.freeRequest.findFirst({
        where: {
          listingId: listing.id,
          requesterUserId: actor.userId,
          status: "cancelled",
          cancelledAt: { gt: cooldownStart },
        },
        orderBy: { cancelledAt: "desc" },
        select: { cancelledAt: true },
      });

      if (
        cancelledRequest?.cancelledAt !== null &&
        cancelledRequest?.cancelledAt !== undefined
      ) {
        const cooldownEndsAt = new Date(
          cancelledRequest.cancelledAt.getTime() + FREE_REQUEST_COOLDOWN_MS,
        );

        if (cooldownEndsAt > now) {
          throw new DomainError({
            code: "COOLDOWN_ACTIVE",
            httpStatus: HTTP_CONFLICT,
            safeMessage:
              "Kamu harus menunggu sebelum mengajukan kembali permintaan untuk barang ini.",
            details: { cooldownEndsAt: cooldownEndsAt.toISOString() },
          });
        }
      }

      const [requesterPendingCount, listingPendingCount, existingForListing] =
        await Promise.all([
          tx.freeRequest.count({
            where: {
              requesterUserId: actor.userId,
              status: "pending",
              expiresAt: { gt: now },
            },
          }),
          tx.freeRequest.count({
            where: {
              listingId: listing.id,
              status: "pending",
              expiresAt: { gt: now },
            },
          }),
          tx.freeRequest.findFirst({
            where: {
              listingId: listing.id,
              requesterUserId: actor.userId,
              status: "pending",
              expiresAt: { gt: now },
            },
            select: { id: true },
          }),
        ]);

      if (
        existingForListing !== null ||
        requesterPendingCount >= MAX_PENDING_FREE_REQUESTS_PER_REQUESTER ||
        listingPendingCount >= MAX_PENDING_FREE_REQUESTS_PER_LISTING
      ) {
        throw new DomainError({
          code: "QUOTA_EXCEEDED",
          httpStatus: HTTP_TOO_MANY_REQUESTS,
          safeMessage:
            "Batas permintaan aktif tercapai. Selesaikan atau batalkan permintaan lain sebelum mencoba lagi.",
        });
      }

      const freeRequest = await tx.freeRequest.create({
        data: {
          listingId: listing.id,
          supplierUserId: listing.supplierUserId,
          requesterUserId: actor.userId,
          quantity: input.quantity,
          note: input.note && input.note.length > 0 ? input.note : null,
          listingTitleSnapshot: listing.title,
          listingUnitSnapshot: listing.unit,
          requesterNameSnapshot: requester.name,
          requesterTypeSnapshot: requester.requesterType,
          requesterRegencyNameSnapshot: requester.regency.name,
          requesterDistrictNameSnapshot: requester.district.name,
          requesterWhatsappSnapshot: normalizeWhatsappNumber(
            requester.whatsappNumber,
          ),
          status: "pending",
          expiresAt: new Date(now.getTime() + FREE_REQUEST_EXPIRY_MS),
          history: {
            create: {
              actorType: "requester",
              actorUserId: actor.userId,
              fromStatus: null,
              toStatus: "pending",
            },
          },
        },
        select: {
          id: true,
          quantity: true,
          status: true,
          expiresAt: true,
        },
      });

      const notificationKey = [
        "free_request",
        listing.supplierUserId,
        listing.id,
        "pending",
      ].join(":");

      await tx.notification.upsert({
        where: { dedupKey: notificationKey },
        create: {
          recipientUserId: listing.supplierUserId,
          category: "free_request_created",
          entityType: "free_request",
          entityId: freeRequest.id,
          dedupKey: notificationKey,
          title: "Permintaan Barang Gratis",
          body: "Ada permintaan baru untuk " + listing.title + ".",
          aggregatedCount: 1,
        },
        update: {
          aggregatedCount: { increment: 1 },
          entityId: freeRequest.id,
          body: "Ada permintaan baru untuk " + listing.title + ".",
          isRead: false,
          readAt: null,
        },
      });

      return {
        id: freeRequest.id,
        status: freeRequest.status,
        quantity: freeRequest.quantity,
        expiresAt: freeRequest.expiresAt.toISOString(),
      };
    });
  },
};
