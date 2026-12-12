import { describe, expect, it } from "vitest";

import { DomainError, toActionResultError } from "@/lib/errors";
import { hashEmailForLog, redactForLog } from "@/lib/logger";
import {
  detectMimeByMagicBytes,
  validateUploadedFile,
} from "@/lib/storage";

const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00,
]);
const PDF_BYTES = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e]);

describe("storage magic bytes & upload validation (SR-025 / SR-059)", () => {
  it("detects JPEG, PNG, and PDF magic bytes", () => {
    expect(detectMimeByMagicBytes(JPEG_BYTES)).toBe("image/jpeg");
    expect(detectMimeByMagicBytes(PNG_BYTES)).toBe("image/png");
    expect(detectMimeByMagicBytes(PDF_BYTES)).toBe("application/pdf");
    expect(detectMimeByMagicBytes(new Uint8Array([0x3c, 0x73, 0x76, 0x67]))).toBe(
      null
    );
  });

  it("accepts matching file extension and magic bytes", async () => {
    const file = new File([PNG_BYTES], "foto-barang.png", {
      type: "image/png",
    });
    const validated = await validateUploadedFile(file, [
      "image/jpeg",
      "image/png",
    ]);

    expect(validated.mimeType).toBe("image/png");
    expect(validated.extension).toBe("png");
    expect(validated.sizeBytes).toBe(PNG_BYTES.length);
    expect(validated.sha256Hash).toHaveLength(64);
  });

  it("rejects mismatched extension/magic bytes and disallowed MIME types", async () => {
    const spoofed = new File([PDF_BYTES], "fake.jpg", { type: "image/jpeg" });
    await expect(
      validateUploadedFile(spoofed, ["image/jpeg", "image/png", "application/pdf"])
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR", httpStatus: 400 });

    const pdfForListing = new File([PDF_BYTES], "doc.pdf", {
      type: "application/pdf",
    });
    await expect(
      validateUploadedFile(pdfForListing, ["image/jpeg", "image/png"])
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR", httpStatus: 400 });
  });

  it("rejects empty files and files exceeding 4 MB", async () => {
    const empty = new File([], "empty.jpg", { type: "image/jpeg" });
    await expect(
      validateUploadedFile(empty, ["image/jpeg"])
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });

    const tooBig = new Uint8Array(4 * 1024 * 1024 + 1);
    tooBig.set(JPEG_BYTES, 0);
    const bigFile = new File([tooBig], "huge.jpg", { type: "image/jpeg" });
    await expect(
      validateUploadedFile(bigFile, ["image/jpeg"])
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });
});

describe("error mapping and log redaction (SR-022 / SR-024)", () => {
  it("redacts sensitive keys recursively and hashes email", () => {
    const redacted = redactForLog({
      password: "secret",
      nested: { cookie: "abc", token: "xyz", safe: "ok" },
    });
    expect(redacted).toEqual({
      password: "[REDACTED]",
      nested: { cookie: "[REDACTED]", token: "[REDACTED]", safe: "ok" },
    });

    const hash = hashEmailForLog("  User@Example.COM ");
    expect(hash).toHaveLength(16);
    expect(hash).toBe(hashEmailForLog("user@example.com"));
    expect(hash).not.toContain("user");
  });

  it("preserves DomainError fields and hides unexpected error internals", () => {
    const domainRes = toActionResultError(
      new DomainError({
        code: "STALE_VERSION",
        httpStatus: 409,
        safeMessage: "Stok berubah",
        details: { currentStock: 5 },
      }),
      "test"
    );
    expect(domainRes).toEqual({
      ok: false,
      error: {
        code: "STALE_VERSION",
        message: "Stok berubah",
        details: { currentStock: 5 },
      },
    });

    const internalRes = toActionResultError(
      new Error("SELECT * FROM users failed"),
      "test"
    );
    expect(internalRes).toEqual({
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "Terjadi kesalahan pada server. Silakan coba lagi.",
      },
    });
  });
});
