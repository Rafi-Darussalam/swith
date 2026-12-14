import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { GET } from "./route";
import { createListingPhotoStorage } from "@/app/api/v1/files/listing-photos/storage";

const STORAGE_ROOT = path.join(process.cwd(), ".local-storage", "public-listings");
const PHOTO_ID = "0193d910-1234-7000-8000-abcdef123456";

const getPhoto = (storageKey: string[]) =>
  GET(new Request("http://localhost/local-storage/public-listings"), {
    params: Promise.resolve({ storageKey }),
  });

describe("local listing photo serving route", () => {
  const previousNodeEnv = process.env.NODE_ENV;

  afterEach(async () => {
    if (previousNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = previousNodeEnv;
    }
    await rm(path.join(STORAGE_ROOT, "listings", `${PHOTO_ID}.jpg`), { force: true });
  });

  it("serves a stored JPEG with safe image headers in development", async () => {
    process.env.NODE_ENV = "development";
    const key = `listings/${PHOTO_ID}.jpg`;
    const bytes = new Uint8Array([0xff, 0xd8, 0xff]);

    await mkdir(path.join(STORAGE_ROOT, "listings"), { recursive: true });
    await writeFile(path.join(STORAGE_ROOT, key), bytes);

    const response = await getPhoto(["listings", `${PHOTO_ID}.jpg`]);

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/jpeg");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Cache-Control")).toContain("immutable");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
  });

  it("returns 404 for missing files", async () => {
    process.env.NODE_ENV = "development";

    const response = await getPhoto(["listings", `${PHOTO_ID}.png`]);

    expect(response.status).toBe(404);
  });

  it("rejects traversal and unsupported file types", async () => {
    process.env.NODE_ENV = "development";

    const traversal = await getPhoto(["listings", "..", "secret.jpg"]);
    const unsupported = await getPhoto(["listings", `${PHOTO_ID}.svg`]);

    expect(traversal.status).toBe(404);
    expect(unsupported.status).toBe(404);
  });

  it("is disabled outside development", async () => {
    process.env.NODE_ENV = "production";

    const response = await getPhoto(["listings", `${PHOTO_ID}.jpg`]);

    expect(response.status).toBe(404);
  });
});
  it("serves the exact URL returned by a real local filesystem upload", async () => {
    process.env.NODE_ENV = "development";
    const save = createListingPhotoStorage({
      env: { NODE_ENV: "development" },
    });
    const storageKey = `listings/${PHOTO_ID}.jpg`;
    const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);

    const publicUrl = await save({
      storageKey,
      bytes,
      mimeType: "image/jpeg",
    });
    const url = new URL(publicUrl, "http://localhost:3000");
    const segments = url.pathname.split("/").slice(3);
    const response = await getPhoto(segments);

    expect(response.status).toBe(200);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
  });

