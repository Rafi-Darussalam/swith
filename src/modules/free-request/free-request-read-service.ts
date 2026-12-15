import { z } from "zod";

import { DomainError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";

import type { FreeRequestActor } from "./free-request-service";

const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;

const REQUEST_NOT_FOUND_MESSAGE = "Permintaan tidak ditemukan.";

export interface SupplierFreeRequestListItem {
  id: string;
  requester: {
    name: string;
    type: string;
    regencyName: string;
    districtName: string;
    verificationLabel: "Peminta belum diverifikasi";
  };
  quantity: number;
  unit: string;
  note: string | null;
  submittedAt: string;
  status:
    | "pending"
    | "approved"
    | "rejected"
    | "cancelled"
    | "expired"
    | "cancelled_by_supplier";
}

const createNotFoundError = () =>
  new DomainError({
    code: "NOT_FOUND",
    httpStatus: HTTP_NOT_FOUND,
    safeMessage: REQUEST_NOT_FOUND_MESSAGE,
  });

/**
 * Server Component read model for a supplier's own free listing requests.
 * Snapshot values are returned; requester account data and WhatsApp are not
 * selected from the database.
 */
export const getSupplierFreeRequestsForListing = async (
  actor: FreeRequestActor,
  listingId: string,
): Promise<SupplierFreeRequestListItem[]> => {
  if (actor.userId.trim().length === 0) {
    throw new DomainError({
      code: "UNAUTHENTICATED",
      httpStatus: HTTP_UNAUTHORIZED,
      safeMessage: "Silakan login terlebih dahulu.",
    });
  }

  if (actor.role !== "pemasok") {
    throw new DomainError({
      code: "FORBIDDEN",
      httpStatus: HTTP_FORBIDDEN,
      safeMessage: "Hanya Pemasok yang dapat melihat permintaan barang gratis.",
    });
  }

  const parsedId = z.uuid().safeParse(listingId);

  if (!parsedId.success) {
    throw createNotFoundError();
  }

  const listing = await prisma.listing.findFirst({
    where: {
      id: parsedId.data,
      supplierUserId: actor.userId,
      listingType: "free",
    },
    select: { id: true },
  });

  if (listing === null) {
    throw createNotFoundError();
  }

  const requests = await prisma.freeRequest.findMany({
    where: {
      listingId: listing.id,
      supplierUserId: actor.userId,
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      requesterNameSnapshot: true,
      requesterTypeSnapshot: true,
      requesterRegencyNameSnapshot: true,
      requesterDistrictNameSnapshot: true,
      quantity: true,
      listingUnitSnapshot: true,
      note: true,
      createdAt: true,
      status: true,
    },
  });

  return requests.map((request) => ({
    id: request.id,
    requester: {
      name: request.requesterNameSnapshot,
      type: request.requesterTypeSnapshot,
      regencyName: request.requesterRegencyNameSnapshot,
      districtName: request.requesterDistrictNameSnapshot,
      verificationLabel: "Peminta belum diverifikasi",
    },
    quantity: request.quantity,
    unit: request.listingUnitSnapshot,
    note: request.note,
    submittedAt: request.createdAt.toISOString(),
    status: request.status,
  }));
};
