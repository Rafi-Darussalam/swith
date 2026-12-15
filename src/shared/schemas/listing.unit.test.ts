import { describe, expect, it } from "vitest";

import { createListingSchema } from "./listing";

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

const TWO_HOURS_MS = 2 * 60 * 60 * 1000;
const THIRTY_MINUTES_MS = 30 * 60 * 1000;

const buildFutureIso = (offsetMs: number) =>
  new Date(Date.now() + offsetMs).toISOString();

const buildValidFoodInput = () => ({
  ...buildValidPaidInput(),
  category: "bahan_sisa_makanan" as const,
  title: "Roti Tawar Surplus Produksi Harian",
  description:
    "Roti tawar berlebih dari produksi hari ini, masih layak konsumsi dan tersimpan rapi.",
  foodUsage: "konsumsi_manusia" as const,
  foodExpiresAt: buildFutureIso(TWO_HOURS_MS),
  foodStorageCondition: "suhu_ruang" as const,
  foodPackagingCondition: "tersegel" as const,
  foodHalalStatus: "halal" as const,
  foodPickupWindow: "Hari ini 17.00-21.00",
  foodSafetyConfirmed: true,
});

describe("createListingSchema", () => {
  it("accepts a valid paid listing payload", () => {
    const parsed = createListingSchema.safeParse(buildValidPaidInput());

    expect(parsed.success).toBe(true);
  });

  it("accepts a valid bahan_sisa_makanan payload for human consumption", () => {
    const parsed = createListingSchema.safeParse(buildValidFoodInput());

    expect(parsed.success).toBe(true);
  });

  it("accepts bahan_sisa_makanan for pakan_atau_kompos without safety confirmation", () => {
    const parsed = createListingSchema.safeParse({
      ...buildValidFoodInput(),
      foodUsage: "pakan_atau_kompos",
      foodSafetyConfirmed: undefined,
    });

    expect(parsed.success).toBe(true);
  });

  it("rejects bahan_sisa_makanan for konsumsi_manusia when safety confirmation is not checked", () => {
    const parsed = createListingSchema.safeParse({
      ...buildValidFoodInput(),
      foodSafetyConfirmed: false,
    });

    expect(parsed.success).toBe(false);
  });

  it("rejects bahan_sisa_makanan when required food fields are missing", () => {
    const parsed = createListingSchema.safeParse({
      ...buildValidPaidInput(),
      category: "bahan_sisa_makanan",
    });

    expect(parsed.success).toBe(false);
  });

  it("rejects bahan_sisa_makanan when foodExpiresAt is less than 1 hour from now", () => {
    const tooSoon = createListingSchema.safeParse({
      ...buildValidFoodInput(),
      foodExpiresAt: buildFutureIso(THIRTY_MINUTES_MS),
    });

    expect(tooSoon.success).toBe(false);

    const past = createListingSchema.safeParse({
      ...buildValidFoodInput(),
      foodExpiresAt: buildFutureIso(-THIRTY_MINUTES_MS),
    });

    expect(past.success).toBe(false);
  });

  it("rejects food-specific fields on non-food listing categories", () => {
    const parsed = createListingSchema.safeParse({
      ...buildValidPaidInput(),
      foodUsage: "konsumsi_manusia",
      foodHalalStatus: "halal",
    });

    expect(parsed.success).toBe(false);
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
