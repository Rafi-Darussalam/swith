import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  LISTING_PHOTO_MAX_SIZE_BYTES,
  listingPhotoInputSchema,
} from "@/shared/schemas/listing";

import {
  createListingPhotoUploadHandler,
  detectListingImageMimeType,
} from "./handler";
import type { ListingPhotoUploadDependencies } from "./handler";

const TRUSTED_ORIGIN = "http://localhost:3000";
const VALID_JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

const VALID_PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00,
]);

const uploadResponseSchema = z.strictObject({
  data: listingPhotoInputSchema,
});

const createUploadRequest = (file?: File, origin = TRUSTED_ORIGIN) => {
  const formData = new FormData();

  if (file !== undefined) {
    formData.append("file", file);
  }

  return new Request(`${TRUSTED_ORIGIN}/api/v1/files/listing-photos`, {
    method: "POST",
    headers: { origin },
    body: formData,
  });
};

const createDeps = (overrides: Partial<ListingPhotoUploadDependencies> = {}) =>
  ({
    getSessionUserId: () => "supplier-1",
    findActor: () => ({
      role: "pemasok" as const,
      verificationStatus: "verified" as const,
      hasActiveSubmission: true,
    }),
    getTrustedOrigins: () => [TRUSTED_ORIGIN],
    checkRateLimit: () => ({
      allowed: true,
      unavailable: false,
      retryAfterSeconds: 0,
    }),
    saveFile: () => {},
    logSecurityEvent: () => {},
    ...overrides,
  }) satisfies ListingPhotoUploadDependencies;

describe("detectListingImageMimeType", () => {
  it("detects valid JPEG and PNG magic bytes", () => {
    expect(detectListingImageMimeType(VALID_JPEG_BYTES)).toBe("image/jpeg");
    expect(detectListingImageMimeType(VALID_PNG_BYTES)).toBe("image/png");
  });

  it("returns null for non-image payloads even if pretending to be image", () => {
    const fakeSvg = new TextEncoder().encode(
      "<svg><script>alert(1)</script></svg>",
    );

    expect(detectListingImageMimeType(fakeSvg)).toBeNull();
  });
});

describe("createListingPhotoUploadHandler", () => {
  it("uploads a valid JPEG photo for a verified supplier", async () => {
    const deps = createDeps();
    const { POST } = createListingPhotoUploadHandler(deps);

    const file = new File([VALID_JPEG_BYTES], "../../evil.jpg", {
      type: "image/jpeg",
    });

    const response = await POST(createUploadRequest(file));
    const body: unknown = await response.json();
    const parsed = uploadResponseSchema.parse(body);

    expect(response.status).toBe(201);
    expect(parsed.data.mimeType).toBe("image/jpeg");
    expect(parsed.data.sizeBytes).toBe(VALID_JPEG_BYTES.byteLength);
    expect(parsed.data.storageKey).toMatch(/^listings\/[0-9a-f-]{36}\.jpg$/u);
  });

  it("rejects spoofed file extension with invalid magic bytes (SR-059)", async () => {
    let saveCalled = false;

    const deps = createDeps({
      saveFile: () => {
        saveCalled = true;
      },
    });

    const { POST } = createListingPhotoUploadHandler(deps);

    const spoofed = new File(["<html>bad</html>"], "photo.jpg", {
      type: "image/jpeg",
    });

    const response = await POST(createUploadRequest(spoofed));

    expect(response.status).toBe(400);
    expect(saveCalled).toBe(false);
  });

  it("rejects files larger than 4 MB (ADR-005)", async () => {
    let saveCalled = false;

    const deps = createDeps({
      saveFile: () => {
        saveCalled = true;
      },
    });

    const { POST } = createListingPhotoUploadHandler(deps);

    const oversized = new Uint8Array(LISTING_PHOTO_MAX_SIZE_BYTES + 1);
    oversized.set(VALID_JPEG_BYTES);

    const file = new File([oversized], "big.jpg", { type: "image/jpeg" });
    const response = await POST(createUploadRequest(file));

    expect(response.status).toBe(400);
    expect(saveCalled).toBe(false);
  });

  it("rejects unverified suppliers (SR-060)", async () => {
    const deps = createDeps({
      findActor: () => ({
        role: "pemasok" as const,
        verificationStatus: "pending" as const,
        hasActiveSubmission: false,
      }),
    });

    const { POST } = createListingPhotoUploadHandler(deps);
    const file = new File([VALID_PNG_BYTES], "item.png", { type: "image/png" });
    const response = await POST(createUploadRequest(file));

    expect(response.status).toBe(403);
  });

  it("rejects untrusted origin (SR-035)", async () => {
    const deps = createDeps();
    const { POST } = createListingPhotoUploadHandler(deps);
    const file = new File([VALID_PNG_BYTES], "item.png", { type: "image/png" });
    const response = await POST(createUploadRequest(file, "https://evil.test"));

    expect(response.status).toBe(403);
  });

  it("returns 429 with Retry-After when rate limited", async () => {
    const deps = createDeps({
      checkRateLimit: () => ({
        allowed: false,
        unavailable: false,
        retryAfterSeconds: 120,
      }),
    });

    const { POST } = createListingPhotoUploadHandler(deps);
    const file = new File([VALID_PNG_BYTES], "item.png", { type: "image/png" });
    const response = await POST(createUploadRequest(file));

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("120");
  });

  it("returns a storage-unavailable response when persistence fails", async () => {
    const securityEvents: Parameters<
      ListingPhotoUploadDependencies["logSecurityEvent"]
    >[0][] = [];
    const deps = createDeps({
      saveFile: async () => {
        throw new Error("storage credentials must not leak");
      },
      logSecurityEvent: (entry) => securityEvents.push(entry),
    });

    const { POST } = createListingPhotoUploadHandler(deps);
    const file = new File([VALID_JPEG_BYTES], "item.jpg", {
      type: "image/jpeg",
    });
    const response = await POST(createUploadRequest(file));
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.error.code).toBe("STORAGE_UNAVAILABLE");
    expect(JSON.stringify(body)).not.toContain("credentials");
    expect(securityEvents).toContainEqual(
      expect.objectContaining({
        event: "listing_photo.storage_upload_failed",
        outcome: "error",
      }),
    );
  });
});
