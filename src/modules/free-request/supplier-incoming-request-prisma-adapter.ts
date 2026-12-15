import { listingService } from "@/modules/listing/listing-service";

import { createSupplierIncomingRequestService } from "./supplier-incoming-request-service";

export const supplierIncomingRequestService =
  createSupplierIncomingRequestService({
    getOwnedListing: async (actor, listingId) =>
      await listingService.getSupplierListingById(actor, listingId),
    findIncomingRequests: async (listingId) => {
      const { prisma } = await import("@/lib/prisma");
      const rows = await prisma.freeRequest.findMany({
        where: { listingId },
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
          status: true,
          createdAt: true,
        },
      });

      return rows.map((row) => ({
        id: row.id,
        requesterName: row.requesterNameSnapshot,
        requesterType: row.requesterTypeSnapshot,
        requesterRegencyName: row.requesterRegencyNameSnapshot,
        requesterDistrictName: row.requesterDistrictNameSnapshot,
        quantity: row.quantity,
        unit: row.listingUnitSnapshot,
        note: row.note,
        status: row.status,
        createdAt: row.createdAt,
      }));
    },
  });
