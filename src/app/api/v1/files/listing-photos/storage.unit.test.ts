import { describe, expect, it, vi } from "vitest";

import { createListingPhotoStorage } from "./storage";

const STORAGE_KEY = "listings/0193d910-1234-7000-8000-abcdef123456.jpg";
const BYTES = new Uint8Array([0xff, 0xd8, 0xff]);

describe("createListingPhotoStorage", () => {
  it("stores local photos only in development and returns a serving URL", async () => {
    const writeLocalFile = vi.fn(async () => {});
    const save = createListingPhotoStorage({
      env: { NODE_ENV: "development" },
      writeLocalFile,
    });

    await expect(
      save({ storageKey: STORAGE_KEY, bytes: BYTES, mimeType: "image/jpeg" }),
    ).resolves.toBe(`/local-storage/public-listings/${STORAGE_KEY}`);
    expect(writeLocalFile).toHaveBeenCalledWith(STORAGE_KEY, BYTES);
  });

  it.each([
    ["production", { NODE_ENV: "production" }],
    ["test", { NODE_ENV: "test" }],
  ])(
    "rejects missing durable storage configuration in %s",
    async (_name, env) => {
      const writeLocalFile = vi.fn(async () => {});
      const save = createListingPhotoStorage({ env, writeLocalFile });

      await expect(
        save({ storageKey: STORAGE_KEY, bytes: BYTES, mimeType: "image/jpeg" }),
      ).rejects.toThrow("Supabase Storage configuration is required");
      expect(writeLocalFile).not.toHaveBeenCalled();
    },
  );

  it("rejects partial Supabase configuration without local fallback", async () => {
    const writeLocalFile = vi.fn(async () => {});
    const save = createListingPhotoStorage({
      env: {
        NODE_ENV: "development",
        SUPABASE_URL: "https://project.supabase.co",
      },
      writeLocalFile,
    });

    await expect(
      save({ storageKey: STORAGE_KEY, bytes: BYTES, mimeType: "image/jpeg" }),
    ).rejects.toThrow("Supabase Storage configuration is incomplete");
    expect(writeLocalFile).not.toHaveBeenCalled();
  });

  it("uploads to Supabase in production and returns its public object URL", async () => {
    const fetcher = vi.fn(async () => new Response(null, { status: 200 }));
    const writeLocalFile = vi.fn(async () => {});
    const save = createListingPhotoStorage({
      env: {
        NODE_ENV: "production",
        SUPABASE_URL: "https://project.supabase.co/",
        SUPABASE_SERVICE_ROLE_KEY: "service-key",
      },
      fetcher,
      writeLocalFile,
    });

    await expect(
      save({ storageKey: STORAGE_KEY, bytes: BYTES, mimeType: "image/jpeg" }),
    ).resolves.toBe(
      `https://project.supabase.co/storage/v1/object/public/public-listings/${STORAGE_KEY}`,
    );
    expect(fetcher).toHaveBeenCalledOnce();
    expect(writeLocalFile).not.toHaveBeenCalled();
  });

  it("does not fall back locally when Supabase upload fails", async () => {
    const fetcher = vi.fn(async () => new Response(null, { status: 500 }));
    const writeLocalFile = vi.fn(async () => {});
    const save = createListingPhotoStorage({
      env: {
        NODE_ENV: "production",
        SUPABASE_URL: "https://project.supabase.co",
        SUPABASE_SERVICE_ROLE_KEY: "service-key",
      },
      fetcher,
      writeLocalFile,
    });

    await expect(
      save({ storageKey: STORAGE_KEY, bytes: BYTES, mimeType: "image/jpeg" }),
    ).rejects.toThrow("Supabase Storage upload failed (500)");
    expect(writeLocalFile).not.toHaveBeenCalled();
  });

  it("rejects malformed storage keys", async () => {
    const writeLocalFile = vi.fn(async () => {});
    const save = createListingPhotoStorage({
      env: { NODE_ENV: "development" },
      writeLocalFile,
    });

    await expect(
      save({
        storageKey: "../secret.jpg",
        bytes: BYTES,
        mimeType: "image/jpeg",
      }),
    ).rejects.toThrow("Invalid listing photo storage key");
    expect(writeLocalFile).not.toHaveBeenCalled();
  });
});
