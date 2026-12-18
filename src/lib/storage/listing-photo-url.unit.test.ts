import { describe, expect, it } from "vitest";

import { resolveListingPhotoUrl } from "./listing-photo-url";

const STORAGE_KEY = "listings/123e4567-e89b-12d3-a456-426614174000.jpg";

describe("resolveListingPhotoUrl", () => {
  it("prefers the explicitly configured public bucket URL", () => {
    expect(
      resolveListingPhotoUrl(STORAGE_KEY, {
        PUBLIC_STORAGE_BASE_URL:
          "https://example.supabase.co/storage/v1/object/public/public-listings/",
        SUPABASE_URL: "https://other.supabase.co",
      }),
    ).toBe(
      "https://example.supabase.co/storage/v1/object/public/public-listings/" +
        STORAGE_KEY,
    );
  });

  it("builds the public bucket URL from SUPABASE_URL", () => {
    expect(
      resolveListingPhotoUrl(STORAGE_KEY, {
        SUPABASE_URL: "https://example.supabase.co/",
      }),
    ).toBe(
      "https://example.supabase.co/storage/v1/object/public/public-listings/" +
        STORAGE_KEY,
    );
  });

  it("fails explicitly when no public Supabase storage URL is configured", () => {
    expect(() => resolveListingPhotoUrl(STORAGE_KEY, {})).toThrow(
      "Supabase Storage public URL is not configured",
    );
  });

  it("preserves existing absolute public photo URLs", () => {
    const url =
      "https://example.supabase.co/storage/v1/object/public/public-listings/" +
      STORAGE_KEY;

    expect(resolveListingPhotoUrl(url, {})).toBe(url);
  });
});
