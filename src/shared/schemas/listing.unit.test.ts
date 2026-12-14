import { describe, expect, it } from "vitest";

import { createListingSchema, updateListingSchema } from "./listing";

const VALID_STORAGE_KEY = "listings/0193d910-1234-7000-8000-abcdef123456.jpg";

const buildValidPaidInput = () => ({
  category: "bahan_sisa_produksi" as const,
  listingType: "paid" as const,
  title: "Kain Perca Katun Combed 30s",
  description:
    "Sisa potongan kain katun bersih dan layak pakai untuk kerajinan.",
  stockQuantity: 25,
  unit: "kg",
  pricePerUnit: 15_000,
  regencyId: "kota-bandung",
  districtId: "cicendo",
  photos: [
    {
      storageKey: VALID_STORAGE_KEY,
      mimeType: "image/jpeg" as const,
      sizeBytes: 256_000,
    },
  ],
});

describe("createListingSchema", () => {
  it("accepts a valid paid listing payload", () => {
    const parsed = createListingSchema.safeParse(buildValidPaidInput());

    expect(parsed.success).toBe(true);
  });

  it("accepts a valid free listing payload without pricePerUnit", () => {
    const parsed = createListingSchema.safeParse({
      ...buildValidPaidInput(),
      listingType: "free",
      pricePerUnit: null,
    });

    expect(parsed.success).toBe(true);
  });

  it("rejects a paid listing without pricePerUnit", () => {
    const parsed = createListingSchema.safeParse({
      ...buildValidPaidInput(),
      pricePerUnit: null,
    });

    expect(parsed.success).toBe(false);
  });

  it("rejects a free listing that specifies pricePerUnit", () => {
    const parsed = createListingSchema.safeParse({
      ...buildValidPaidInput(),
      listingType: "free",
      pricePerUnit: 5000,
    });

    expect(parsed.success).toBe(false);
  });

  it("rejects zero, negative, decimal, or excessive stockQuantity", () => {
    for (const badStock of [0, -5, 1.5, 1_000_001]) {
      const parsed = createListingSchema.safeParse({
        ...buildValidPaidInput(),
        stockQuantity: badStock,
      });

      expect(parsed.success).toBe(false);
    }
  });

  it("rejects non-integer or non-positive pricePerUnit", () => {
    for (const badPrice of [0, -1000, 12.5]) {
      const parsed = createListingSchema.safeParse({
        ...buildValidPaidInput(),
        pricePerUnit: badPrice,
      });

      expect(parsed.success).toBe(false);
    }
  });

  it("rejects empty photos or more than 5 photos", () => {
    const emptyPhotos = createListingSchema.safeParse({
      ...buildValidPaidInput(),
      photos: [],
    });

    expect(emptyPhotos.success).toBe(false);

    const tooManyPhotos = createListingSchema.safeParse({
      ...buildValidPaidInput(),
      photos: Array.from({ length: 6 }, (_, index) => ({
        storageKey: `listings/0193d910-1234-7000-8000-abcdef12345${index}.jpg`,
        mimeType: "image/jpeg" as const,
        sizeBytes: 100_000,
      })),
    });

    expect(tooManyPhotos.success).toBe(false);
  });

  it("rejects invalid photo storageKey with path traversal", () => {
    const parsed = createListingSchema.safeParse({
      ...buildValidPaidInput(),
      photos: [
        {
          storageKey: "../etc/passwd.jpg",
          mimeType: "image/jpeg",
          sizeBytes: 100_000,
        },
      ],
    });

    expect(parsed.success).toBe(false);
  });

  it("rejects extra server-controlled fields (SR-058)", () => {
    const parsed = createListingSchema.safeParse({
      ...buildValidPaidInput(),
      status: "closed",
      supplierUserId: "user-other",
    });

    expect(parsed.success).toBe(false);
  });
});


describe("updateListingSchema", () => {
  const buildValidUpdateInput = () => ({
    ...buildValidPaidInput(),
    listingId: "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e6f",
    expectedVersion: 2,
  });

  it("accepts zero stock and a valid positive expected version", () => {
    const parsed = updateListingSchema.safeParse({
      ...buildValidUpdateInput(),
      stockQuantity: 0,
    });

    expect(parsed.success).toBe(true);
  });

  it("rejects invalid expected versions and negative stock", () => {
    for (const input of [
      { expectedVersion: 0 },
      { expectedVersion: 1.5 },
      { expectedVersion: -1 },
      { stockQuantity: -1 },
      { stockQuantity: 1_000_001 },
      { stockQuantity: 2.5 },
    ]) {
      const parsed = updateListingSchema.safeParse({
        ...buildValidUpdateInput(),
        ...input,
      });

      expect(parsed.success).toBe(false);
    }
  });

  it("rejects invalid photo replacement payloads and server-controlled fields", () => {
    const parsed = updateListingSchema.safeParse({
      ...buildValidUpdateInput(),
      photos: [
        {
          storageKey: "listings/../outside.jpg",
          mimeType: "image/jpeg",
          sizeBytes: 100,
        },
      ],
      status: "closed",
      supplierUserId: "another-supplier",
    });

    expect(parsed.success).toBe(false);
  });

  it("enforces paid and free price rules on updates", () => {
    const paidWithoutPrice = updateListingSchema.safeParse({
      ...buildValidUpdateInput(),
      pricePerUnit: null,
    });
    const freeWithPrice = updateListingSchema.safeParse({
      ...buildValidUpdateInput(),
      listingType: "free",
      pricePerUnit: 1000,
    });

    expect(paidWithoutPrice.success).toBe(false);
    expect(freeWithPrice.success).toBe(false);
  });
});
