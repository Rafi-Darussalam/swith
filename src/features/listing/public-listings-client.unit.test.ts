import { beforeEach, describe, expect, it, vi } from "vitest";

import { fetchPublicListings } from "./public-listings-client";
import {
  listingKeys,
  normalizePublicListingsFilters,
} from "./public-listing-keys";

describe("public listings client", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("normalizes equivalent empty filter values into one query key", () => {
    const empty = normalizePublicListingsFilters({});
    const whitespace = normalizePublicListingsFilters({
      q: "   ",
      category: "",
      listingTypes: [],
      regencyId: "",
      districtId: "",
    });

    expect(listingKeys.infinite(empty)).toEqual(
      listingKeys.infinite(whitespace),
    );
  });

  it("uses one type value only when exactly one listing type is selected", () => {
    expect(
      normalizePublicListingsFilters({ listingTypes: ["paid"] }).type,
    ).toBe("paid");
    expect(
      normalizePublicListingsFilters({ listingTypes: ["paid", "free"] }).type,
    ).toBeUndefined();
    expect(
      normalizePublicListingsFilters({ listingTypes: [] }).type,
    ).toBeUndefined();
  });

  it("includes every applied filter in the query key", () => {
    const base = normalizePublicListingsFilters({});
    const filtered = normalizePublicListingsFilters({
      q: " kardus ",
      category: "barang_berlebih",
      listingTypes: ["free"],
      regencyId: "regency-1",
      districtId: "district-1",
    });

    expect(listingKeys.infinite(base)).not.toEqual(
      listingKeys.infinite(filtered),
    );
    expect(filtered).toMatchObject({
      q: "kardus",
      category: "barang_berlebih",
      type: "free",
      regencyId: "regency-1",
      districtId: "district-1",
    });
  });

  it("builds cursor requests and forwards the AbortSignal", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: [],
          meta: { limit: 20, hasNextPage: false, nextCursor: null },
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const filters = normalizePublicListingsFilters({
      q: " kardus ",
      category: "barang_berlebih",
      listingTypes: ["paid"],
      regencyId: "reg-1",
      districtId: "dist-1",
    });
    const controller = new AbortController();

    await fetchPublicListings({
      filters,
      cursor: "opaque-cursor",
      signal: controller.signal,
    });

    const [url, options] = fetchMock.mock.calls[0] as [
      string,
      RequestInit,
    ];
    const parsedUrl = new URL(url, "http://localhost");

    expect(parsedUrl.pathname).toBe("/api/v1/listings");
    expect(parsedUrl.searchParams.get("cursor")).toBe("opaque-cursor");
    expect(parsedUrl.searchParams.get("limit")).toBe("20");
    expect(parsedUrl.searchParams.get("q")).toBe("kardus");
    expect(parsedUrl.searchParams.get("category")).toBe("barang_berlebih");
    expect(parsedUrl.searchParams.get("type")).toBe("paid");
    expect(parsedUrl.searchParams.get("regencyId")).toBe("reg-1");
    expect(parsedUrl.searchParams.get("districtId")).toBe("dist-1");
    expect(options.credentials).toBe("same-origin");
    expect(options.signal).toBe(controller.signal);
  });
});
