import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { GET } from "../route";

const errorResponseSchema = z.strictObject({
  error: z.strictObject({
    code: z.string(),
    message: z.string(),
  }),
});

const createRequest = (id: string) =>
  new NextRequest(`http://localhost:3000/api/v1/listings/${id}`);

describe("GET /api/v1/listings/[id]", () => {
  it("returns 400 VALIDATION_ERROR for invalid UUID format", async () => {
    const response = await GET(createRequest("not-a-uuid"), {
      params: Promise.resolve({ id: "not-a-uuid" }),
    });

    const body = errorResponseSchema.parse(await response.json());

    expect(response.status).toBe(400);
    expect(body.error.code).toBe("VALIDATION_ERROR");
  });

  it("returns 404 NOT_FOUND when listing does not exist or is unavailable", async () => {
    const missingId = "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e6f";

    const response = await GET(createRequest(missingId), {
      params: Promise.resolve({ id: missingId }),
    });

    const body = errorResponseSchema.parse(await response.json());

    expect(response.status).toBe(404);
    expect(body.error.code).toBe("NOT_FOUND");
  });
});
