import { describe, expect, it } from "vitest";

import { DomainError } from "@/lib/errors";

import {
  createFreeRequestQueries,
  type RawRequesterFreeRequestRow,
} from "./free-request-queries";

const NOW = new Date("2026-12-15T10:00:00.000Z");

const createRow = (
  overrides: Partial<RawRequesterFreeRequestRow> = {},
): RawRequesterFreeRequestRow => ({
  id: "0193d920-5555-7000-8000-998877665501",
  listingId: "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e01",
  listingTitleSnapshot: "Kain Katun Sisa Potongan",
  listingUnitSnapshot: "meter",
  quantity: 20,
  note: "Untuk produksi tas UMKM.",
  status: "pending",
  rejectionReason: null,
  createdAt: new Date("2026-12-10T08:00:00.000Z"),
  expiresAt: new Date("2026-12-24T08:00:00.000Z"),
  decidedAt: null,
  cancelledAt: null,
  thumbnailStorageKey: "listings/kain-1.jpg",
  supplierName: "CV Tekstil Nusantara",
  supplierLocation: "Kota Bandung",
  supplierVerified: true,
  supplierWhatsapp: "6281234567890",
  ...overrides,
});

describe("createFreeRequestQueries (SR-048, SR-051, SR-053)", () => {
  it("rejects unauthenticated actors", async () => {
    const queries = createFreeRequestQueries({
      expirePendingForRequester: async () => await Promise.resolve(0),
      findRequestsForRequester: async () => await Promise.resolve([]),
      buildThumbnailUrl: () => undefined,
      now: () => NOW,
    });

    await expect(
      queries.listRequesterFreeRequests({ userId: "   ", role: "peminta" }),
    ).rejects.toMatchObject({
      code: "UNAUTHENTICATED",
      httpStatus: 401,
    } satisfies Partial<DomainError>);
  });

  it("rejects non-peminta roles (SR-048)", async () => {
    const queries = createFreeRequestQueries({
      expirePendingForRequester: async () => await Promise.resolve(0),
      findRequestsForRequester: async () => await Promise.resolve([]),
      buildThumbnailUrl: () => undefined,
      now: () => NOW,
    });

    await expect(
      queries.listRequesterFreeRequests({ userId: "admin-1", role: "admin" }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      httpStatus: 403,
    } satisfies Partial<DomainError>);

    await expect(
      queries.listRequesterFreeRequests({
        userId: "supplier-1",
        role: "pemasok",
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      httpStatus: 403,
    } satisfies Partial<DomainError>);
  });

  it("expires stale pending requests before reading and masks supplier WhatsApp unless approved (SR-051, SR-053)", async () => {
    const expiryCalls: {
      requesterUserId: string;
      cutoff: Date;
      expiredAt: Date;
    }[] = [];

    const rows: RawRequesterFreeRequestRow[] = [
      createRow({
        id: "req-approved",
        status: "approved",
        decidedAt: new Date("2026-12-14T09:00:00.000Z"),
      }),
      createRow({
        id: "req-pending",
        status: "pending",
      }),
      createRow({
        id: "req-expired",
        status: "expired",
        decidedAt: new Date("2026-12-15T10:00:00.000Z"),
      }),
      createRow({
        id: "req-cancelled-by-supplier",
        status: "cancelled_by_supplier",
        cancelledAt: new Date("2026-12-14T12:00:00.000Z"),
      }),
    ];

    const queries = createFreeRequestQueries({
      expirePendingForRequester: async (params) => {
        expiryCalls.push(params);

        return await Promise.resolve(1);
      },
      findRequestsForRequester: async () => await Promise.resolve(rows),
      buildThumbnailUrl: (key) =>
        key !== null ? `https://cdn.example.com/${key}` : undefined,
      now: () => NOW,
    });

    const items = await queries.listRequesterFreeRequests({
      userId: "requester-1",
      role: "peminta",
    });

    expect(expiryCalls).toEqual([
      {
        requesterUserId: "requester-1",
        cutoff: new Date("2026-12-01T10:00:00.000Z"),
        expiredAt: NOW,
      },
    ]);

    expect(items).toHaveLength(4);
    expect(items[0]?.supplierWhatsapp).toBe("6281234567890");
    expect(items[0]?.thumbnailUrl).toBe(
      "https://cdn.example.com/listings/kain-1.jpg",
    );
    expect(items[0]?.decidedAt).toBe("2026-12-14T09:00:00.000Z");

    expect(items[1]?.supplierWhatsapp).toBeUndefined();
    expect(items[2]?.supplierWhatsapp).toBeUndefined();
    expect(items[2]?.decidedAt).toBeUndefined();
    expect(items[3]?.supplierWhatsapp).toBeUndefined();
    expect(items[3]?.cancelledAt).toBe("2026-12-14T12:00:00.000Z");
  });
});
