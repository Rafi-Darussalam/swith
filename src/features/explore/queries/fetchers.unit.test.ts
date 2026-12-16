import { describe, expect, it } from "vitest";

import {
  buildListingsQueryString,
  getNextListingsPageParam,
  type PublicListingsPage,
} from "@/features/explore/queries/fetchers";
import { ApiClientError, isRetryableApiError } from "@/lib/api-client";

const makePage = (page: number, totalPages: number): PublicListingsPage => ({
  data: [],
  meta: {
    page,
    limit: 20,
    total: totalPages * 20,
    totalPages,
  },
});

describe("getNextListingsPageParam", () => {
  it("returns the next page number when more pages are available", () => {
    expect(getNextListingsPageParam(makePage(1, 3))).toBe(2);
    expect(getNextListingsPageParam(makePage(2, 3))).toBe(3);
  });

  it("returns undefined when already on the last page", () => {
    expect(getNextListingsPageParam(makePage(3, 3))).toBeUndefined();
    expect(getNextListingsPageParam(makePage(1, 1))).toBeUndefined();
  });

  it("returns undefined when totalPages is zero", () => {
    expect(getNextListingsPageParam(makePage(1, 0))).toBeUndefined();
  });
});

describe("buildListingsQueryString", () => {
  it("omits default all filters and empty search query", () => {
    const query = buildListingsQueryString(
      {
        q: "   ",
        type: "all",
        category: "all",
        regencyId: "all",
        districtId: "all",
      },
      1,
    );

    expect(query).toBe("page=1&limit=20&sort=newest");
  });

  it("includes active filters and trimmed search query", () => {
    const query = buildListingsQueryString(
      {
        q: "  kain katun  ",
        type: "paid",
        category: "bahan_sisa_produksi",
        regencyId: "reg-1",
        districtId: "dist-2",
      },
      2,
    );

    const params = new URLSearchParams(query);

    expect(params.get("page")).toBe("2");
    expect(params.get("limit")).toBe("20");
    expect(params.get("sort")).toBe("newest");
    expect(params.get("type")).toBe("paid");
    expect(params.get("category")).toBe("bahan_sisa_produksi");
    expect(params.get("regencyId")).toBe("reg-1");
    expect(params.get("districtId")).toBe("dist-2");
    expect(params.get("q")).toBe("kain katun");
  });
});

describe("isRetryableApiError", () => {
  it("disables retries for 4xx ApiClientError responses", () => {
    for (const status of [400, 401, 403, 404, 409, 422, 429]) {
      const error = new ApiClientError({
        status,
        code: "CLIENT_ERROR",
        message: "Bad request",
      });

      expect(isRetryableApiError(error)).toBe(false);
    }
  });

  it("allows retries for 5xx ApiClientError and network errors", () => {
    const serverError = new ApiClientError({
      status: 503,
      code: "SERVICE_UNAVAILABLE",
      message: "Unavailable",
    });

    expect(isRetryableApiError(serverError)).toBe(true);
    expect(isRetryableApiError(new TypeError("Failed to fetch"))).toBe(true);
  });
});
