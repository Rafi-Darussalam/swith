import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { GET } from "./route";

const publicListingItemSchema = z.strictObject({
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
});

const successResponseSchema = z.strictObject({
  data: z.array(publicListingItemSchema),
  meta: z.strictObject({
    page: z.number().int().min(1),
    limit: z.number().int().min(1).max(30),
    total: z.number().int().min(0),
    totalPages: z.number().int().min(0),
  }),
});

const errorResponseSchema = z.strictObject({
  error: z.strictObject({
    code: z.string(),
    message: z.string(),
  }),
});

const createRequest = (queryString = "") => {
  const url =
    queryString === ""
      ? "http://localhost:3000/api/v1/listings"
      : `http://localhost:3000/api/v1/listings?${queryString}`;

  return new NextRequest(url);
};

describe("GET /api/v1/listings", () => {
  it("returns active public listings with default pagination", async () => {
    const response = await GET(createRequest());
    const body = successResponseSchema.parse(await response.json());

    expect(response.status).toBe(200);
    expect(body.meta.page).toBe(1);
    expect(body.meta.limit).toBe(20);
    expect(body.meta.total).toBeGreaterThanOrEqual(0);
    expect(body.meta.totalPages).toBeGreaterThanOrEqual(0);
  });

  it("applies custom page and limit for pagination", async () => {
    const response = await GET(createRequest("page=2&limit=10"));
    const body = successResponseSchema.parse(await response.json());

    expect(response.status).toBe(200);
    expect(body.meta.page).toBe(2);
    expect(body.meta.limit).toBe(10);
  });

  it("returns empty data with 200 OK when page exceeds totalPages", async () => {
    const response = await GET(createRequest("page=1000&limit=20"));
    const body = successResponseSchema.parse(await response.json());

    expect(response.status).toBe(200);
    expect(body.data).toEqual([]);
    expect(body.meta.page).toBe(1000);
    expect(body.meta.limit).toBe(20);
  });

  it("returns 400 VALIDATION_ERROR for invalid pagination or filter params", async () => {
    const invalidCases = [
      "page=0",
      "page=-1",
      "page=abc",
      "page=1001",
      "limit=31",
      "limit=0",
      "type=invalid",
      "category=unknown",
      `q=${"a".repeat(101)}`,
    ];

    const responses = await Promise.all(
      invalidCases.map(async (query) => await GET(createRequest(query))),
    );

    const bodies = await Promise.all(
      responses.map(async (res) => errorResponseSchema.parse(await res.json())),
    );

    for (const [index, response] of responses.entries()) {
      expect(response.status).toBe(400);
      expect(bodies[index]?.error.code).toBe("VALIDATION_ERROR");
    }
  });
});
