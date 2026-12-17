import { NextRequest } from "next/server";

import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { GET } from "./route";

vi.mock("next/server", async (importOriginal) => {
  const original = await importOriginal<typeof import("next/server")>();

  return {
    ...original,
    connection: vi.fn().mockResolvedValue(undefined),
  };
});

vi.mock("@/features/listing/public-listings", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("@/features/listing/public-listings")>();

  return {
    ...original,
    getPublicListings: vi.fn().mockResolvedValue({
      data: [],
      meta: {
        limit: 20,
        hasNextPage: false,
        nextCursor: null,
      },
    }),
  };
});

const successResponseSchema = z.strictObject({
  data: z.array(
    z.strictObject({
      id: z.uuid(),
      title: z.string(),
      category: z.enum([
        "bahan_sisa_produksi",
        "barang_berlebih",
        "barang_bekas_layak_pakai",
      ]),
      listingType: z.enum(["paid", "free"]),
      stockQuantity: z.number().int(),
      unit: z.string(),
      pricePerUnit: z.number().nullable(),
      location: z.strictObject({
        regencyName: z.string(),
        districtName: z.string(),
      }),
      thumbnailUrl: z.string().nullable(),
      supplier: z.strictObject({
        businessName: z.string(),
        businessType: z.enum(["pabrik", "toko", "bengkel", "lainnya"]),
        isVerified: z.boolean(),
      }),
    }),
  ),
  meta: z.strictObject({
    limit: z.number().int().min(1).max(30),
    hasNextPage: z.boolean(),
    nextCursor: z.string().nullable(),
  }),
});

const errorResponseSchema = z.strictObject({
  error: z.strictObject({
    code: z.string(),
    message: z.string(),
  }),
});

const createRequest = (queryString = "") =>
  new NextRequest(
    queryString === ""
      ? "http://localhost:3000/api/v1/listings"
      : `http://localhost:3000/api/v1/listings?${queryString}`,
  );

describe("GET /api/v1/listings", () => {
  it("returns the first cursor batch with the default limit", async () => {
    const response = await GET(createRequest());
    const body = successResponseSchema.parse(await response.json());

    expect(response.status).toBe(200);
    expect(body.meta).toEqual({
      limit: 20,
      hasNextPage: false,
      nextCursor: null,
    });
  });

  it("accepts a cursor and supported filter parameters", async () => {
    const response = await GET(
      createRequest(
        "limit=10&cursor=eyJ2IjoxfQ&q=kardus&category=barang_berlebih&type=free&regencyId=reg-1&districtId=dist-1&sort=newest",
      ),
    );

    expect(response.status).toBe(200);
  });

  it("rejects legacy offset pagination and unknown query parameters", async () => {
    const responses = await Promise.all([
      GET(createRequest("page=2")),
      GET(createRequest("totalPages=3")),
      GET(createRequest("unexpected=true")),
      GET(createRequest("limit=31")),
      GET(createRequest("limit=0")),
      GET(createRequest("type=invalid")),
      GET(createRequest("category=unknown")),
      GET(createRequest(`q=${"a".repeat(101)}`)),
    ]);

    for (const response of responses) {
      const body = errorResponseSchema.parse(await response.json());

      expect(response.status).toBe(400);
      expect(body.error.code).toBe("VALIDATION_ERROR");
    }
  });
});
