import { describe, expect, it } from "vitest";

import { buildListingPhotoUrl } from "./listing-photo-url";

const KEY = "listings/0193d910-1234-7000-8000-abcdef123456.jpg";

describe("buildListingPhotoUrl", () => {
  it("uses the Supabase public object URL when configured", () => {
    expect(
      buildListingPhotoUrl(KEY, {
        SUPABASE_URL: "https://project.supabase.co/",
        NODE_ENV: "production",
      }),
    ).toBe(
      `https://project.supabase.co/storage/v1/object/public/public-listings/${KEY}`,
    );
  });

  it("uses the configured public storage base URL", () => {
    expect(
      buildListingPhotoUrl(KEY, {
        PUBLIC_STORAGE_BASE_URL: "https://cdn.example/public-listings/",
        NODE_ENV: "production",
      }),
    ).toBe(`https://cdn.example/public-listings/${KEY}`);
  });

  it("uses local development URL when durable storage is absent", () => {
    expect(buildListingPhotoUrl(KEY, { NODE_ENV: "development" })).toBe(
      `/local-storage/public-listings/${KEY}`,
    );
  });

  it("does not produce local URLs outside development", () => {
    expect(buildListingPhotoUrl(KEY, { NODE_ENV: "production" })).toBeNull();
    expect(buildListingPhotoUrl(KEY, { NODE_ENV: "test" })).toBeNull();
  });

  it("rejects invalid storage keys", () => {
    expect(
      buildListingPhotoUrl("../private/file.jpg", { NODE_ENV: "development" }),
    ).toBeNull();
  });
});
