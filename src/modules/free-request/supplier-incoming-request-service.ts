import { z } from "zod";

import { DomainError } from "@/lib/errors";
import type { ListingActor, SupplierListingDetail } from "@/modules/listing/listing-service";

const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const LISTING_ID_SCHEMA = z.uuid("ID postingan tidak valid");

export type SupplierIncomingRequestStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "cancelled"
  | "expired"
  | "cancelled_by_supplier";

export interface SupplierIncomingRequestItem {
  id: string;
  requesterName: string;
  requesterType: string;
  requesterRegencyName: string;
  requesterDistrictName: string;
  quantity: number;
  unit: string;
  note: string | null;
  status: SupplierIncomingRequestStatus;
  submittedAt: string;
}

export interface SupplierIncomingRequestsOutput {
  listing: { id: string; title: string; unit: string };
  requests: SupplierIncomingRequestItem[];
}

export interface SupplierIncomingRequestRecord
  extends Omit<SupplierIncomingRequestItem, "submittedAt"> {
  createdAt: Date;
}

export interface SupplierIncomingRequestServiceDependencies {
  getOwnedListing: (
    actor: ListingActor,
    listingId: string,
  ) => Promise<SupplierListingDetail>;
  findIncomingRequests: (
    listingId: string,
  ) => Promise<SupplierIncomingRequestRecord[]>;
}

export const createSupplierIncomingRequestService = (
  deps: SupplierIncomingRequestServiceDependencies,
) => {
  const listSupplierIncomingRequests = async (
    actor: ListingActor,
    listingId: string,
  ): Promise<SupplierIncomingRequestsOutput> => {
    if (actor.userId.trim().length === 0) {
      throw new DomainError({
        code: "UNAUTHENTICATED",
        httpStatus: 401,
        safeMessage: "Silakan login terlebih dahulu.",
      });
    }

    if (actor.role !== "pemasok") {
      throw new DomainError({
        code: "FORBIDDEN",
        httpStatus: HTTP_FORBIDDEN,
        safeMessage: "Hanya akun Pemasok yang dapat melihat permintaan masuk.",
      });
    }

    const parsedListingId = LISTING_ID_SCHEMA.safeParse(listingId);
    if (!parsedListingId.success) {
      throw new DomainError({
        code: "NOT_FOUND",
        httpStatus: HTTP_NOT_FOUND,
        safeMessage: "Postingan tidak ditemukan.",
      });
    }

    // Listing domain service enforces verified-supplier and per-listing ownership.
    const listing = await deps.getOwnedListing(actor, parsedListingId.data);
    if (listing.listingType !== "free") {
      throw new DomainError({
        code: "INVALID_STATE_TRANSITION",
        httpStatus: HTTP_CONFLICT,
        safeMessage: "Permintaan masuk hanya tersedia untuk postingan gratis.",
      });
    }

    const records = await deps.findIncomingRequests(listing.id);
    return {
      listing: { id: listing.id, title: listing.title, unit: listing.unit },
      requests: records.map((record) => ({
        id: record.id,
        requesterName: record.requesterName,
        requesterType: record.requesterType,
        requesterRegencyName: record.requesterRegencyName,
        requesterDistrictName: record.requesterDistrictName,
        quantity: record.quantity,
        unit: record.unit,
        note: record.note,
        status: record.status,
        submittedAt: record.createdAt.toISOString(),
      })),
    };
  };

  return { listSupplierIncomingRequests };
};
