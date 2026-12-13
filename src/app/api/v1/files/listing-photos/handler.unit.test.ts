import { describe, expect, it, vi } from "vitest";

import { LISTING_PHOTO_MAX_SIZE_BYTES } from "@/shared/schemas/listing";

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
    getSessionUserId: vi.fn(() => "supplier-1"),
    findActor: vi.fn(() => ({
      role: "pemasok" as const,
      verificationStatus: "verified" as const,
      hasActiveSubmission: true,
    })),
    getTrustedOrigins: () => [TRUSTED_ORIGIN],
    checkRateLimit: vi.fn(() => ({
      allowed: true,
      unavailable: false,
      retryAfterSeconds: 0,
    })),
    saveFile: vi.fn(({ storageKey }) => `https://cdn.example/${storageKey}`),
    logSecurityEvent: vi.fn(),
    ...overrides,
  }) satisfies ListingPhotoUploadDependencies;

describe("detectListingImageMimeType", () => {
  it("detects valid JPEG and PNG magic bytes", () => {
    expect(detectListingImageMimeType(VALID_JPEG_BYTES)).toBe("image/jpeg");
    expect(detectListingImageMimeType(VALID_PNG_BYTES)).toBe("image/png");
  });

  it("returns null for non-image payloads even if pretending to be image", () => {
    const fakeSvg = new TextEncoder().encode("<svg><script>alert(1)</script></svg>");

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

    expect(response.status).toBe(201);
    expect(body).toMatchObject({
      data: {
        mimeType: "image/jpeg",
        sizeBytes: VALID_JPEG_BYTES.byteLength,
        storageKey: expect.stringMatching(/^listings\/[0-9a-f-]{36}\.jpg$/u),
      },
    });
  });

  it("rejects spoofed file extension with invalid magic bytes (SR-059)", async () => {
    const deps = createDeps();
    const { POST } = createListingPhotoUploadHandler(deps);

    const spoofed = new File(["<html>bad</html>"], "photo.jpg", {
      type: "image/jpeg",
    });

    const response = await POST(createUploadRequest(spoofed));

    expect(response.status).toBe(400);
    expect(deps.saveFile).not.toHaveBeenCalled();
  });

  it("rejects files larger than 4 MB (ADR-005)", async () => {
    const deps = createDeps();
    const { POST } = createListingPhotoUploadHandler(deps);

    const oversized = new Uint8Array(LISTING_PHOTO_MAX_SIZE_BYTES + 1);
    oversized.set(VALID_JPEG_BYTES);

    const file = new File([oversized], "big.jpg", { type: "image/jpeg" });
    const response = await POST(createUploadRequest(file));

    expect(response.status).toBe(400);
    expect(deps.saveFile).not.toHaveBeenCalled();
  });

  it("rejects unverified suppliers (SR-060)", async () => {
    const deps = createDeps({
      findActor: vi.fn(() => ({
        role: "pemasok" as const,
        verificationStatus: "pending" as const,
        hasActiveSubmission: false,
      })),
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
      checkRateLimit: vi.fn(() => ({
        allowed: false,
        unavailable: false,
        retryAfterSeconds: 120,
      })),
    });

    const { POST } = createListingPhotoUploadHandler(deps);
    const file = new File([VALID_PNG_BYTES], "item.png", { type: "image/png" });
    const response = await POST(createUploadRequest(file));

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("120");
  });
});
