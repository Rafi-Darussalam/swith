import type { Prisma } from "@/generated/prisma/client";
import { DomainError } from "@/lib/errors";
import type { ListingStatus, ListingType } from "@/shared/schemas/listing";

import { assertListingAcceptsTransactions } from "./listing-service";

const HTTP_CONFLICT = 409;

export interface LockedListingRecord {
  id: string;
  supplierUserId: string;
  listingType: ListingType;
  title: string;
  unit: string;
  pricePerUnit: bigint | null;
  stockQuantity: number;
  status: ListingStatus;
}

interface RawLockedListingRow {
  id: string;
  supplierUserId: string;
  listingType: ListingType;
  title: string;
  unit: string;
  pricePerUnit: bigint | string | number | null;
  stockQuantity: number | string;
  status: ListingStatus;
}

const normalizeLockedListingRow = (
  row: RawLockedListingRow,
): LockedListingRecord => ({
  id: row.id,
  supplierUserId: row.supplierUserId,
  listingType: row.listingType,
  title: row.title,
  unit: row.unit,
  pricePerUnit: row.pricePerUnit === null ? null : BigInt(row.pricePerUnit),
  stockQuantity: Number(row.stockQuantity),
  status: row.status,
});

export const lockListingsByIdsTx = async (
  tx: Prisma.TransactionClient,
  listingIds: readonly string[],
) => {
  const uniqueSortedIds = [...new Set(listingIds)].sort();
  const lockedMap = new Map<string, LockedListingRecord>();

  if (uniqueSortedIds.length === 0) {
    return lockedMap;
  }

  const rows = await tx.$queryRaw<RawLockedListingRow[]>`
    SELECT
      id,
      supplier_user_id AS "supplierUserId",
      listing_type AS "listingType",
      title,
      unit,
      price_per_unit AS "pricePerUnit",
      stock_quantity AS "stockQuantity",
      status
    FROM "listings"
    WHERE id = ANY(${uniqueSortedIds}::uuid[])
    ORDER BY id ASC
    FOR UPDATE
  `;

  for (const row of rows) {
    const normalized = normalizeLockedListingRow(row);
    lockedMap.set(normalized.id, normalized);
  }

  return lockedMap;
};

export const reserveListingStockForOrderTx = async (
  tx: Prisma.TransactionClient,
  params: {
    listing: LockedListingRecord;
    quantity: number;
  },
) => {
  const { listing, quantity } = params;

  assertListingAcceptsTransactions({
    status: listing.status,
    stockQuantity: listing.stockQuantity,
  });

  if (listing.stockQuantity < quantity) {
    throw new DomainError({
      code: "STOCK_INSUFFICIENT",
      httpStatus: HTTP_CONFLICT,
      safeMessage: "Stok barang tidak mencukupi.",
    });
  }

  const remainingStock = listing.stockQuantity - quantity;
  const nextStatus: ListingStatus =
    remainingStock === 0 ? "out_of_stock" : "active";

  const updated = await tx.listing.updateMany({
    where: {
      id: listing.id,
      status: "active",
      stockQuantity: { gte: quantity },
    },
    data: {
      stockQuantity: { decrement: quantity },
      status: nextStatus,
      version: { increment: 1 },
    },
  });

  if (updated.count === 0) {
    throw new DomainError({
      code: "STOCK_INSUFFICIENT",
      httpStatus: HTTP_CONFLICT,
      safeMessage: "Stok barang tidak mencukupi.",
    });
  }

  return {
    remainingStock,
    nextStatus,
  };
};

export const restoreListingStockTx = async (
  tx: Prisma.TransactionClient,
  params: {
    listingId: string;
    quantity: number;
  },
) => {
  const lockedMap = await lockListingsByIdsTx(tx, [params.listingId]);
  const current = lockedMap.get(params.listingId);

  if (current === undefined) {
    return null;
  }

  const nextStockQuantity = current.stockQuantity + params.quantity;

  let nextStatus: ListingStatus = current.status;

  if (current.status === "out_of_stock" && nextStockQuantity > 0) {
    nextStatus = "active";
  }

  await tx.listing.update({
    where: { id: current.id },
    data: {
      stockQuantity: { increment: params.quantity },
      status: nextStatus,
      version: { increment: 1 },
    },
  });

  return {
    ...current,
    stockQuantity: nextStockQuantity,
    status: nextStatus,
  } satisfies LockedListingRecord;
};
