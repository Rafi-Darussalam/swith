import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  createVerificationStorageAdapter,
  VerificationStorageError,
} from "./storage";

describe("createVerificationStorageAdapter local fallback", () => {
  it("uploads, downloads, and removes a verification file locally when remote storage is not configured", async () => {
    const storage = createVerificationStorageAdapter({
      storageUrl: undefined,
      serviceKey: undefined,
    });

    expect(storage.isConfigured()).toBe(true);

    const storageKey = `test-user/${randomUUID()}.png`;
    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a]);

    await storage.uploadFile({
      storageKey,
      bytes,
      mimeType: "image/png",
    });

    const downloaded = await storage.downloadFile(storageKey);

    expect(downloaded).toEqual(bytes);

    await storage.removeFile(storageKey);

    await expect(storage.downloadFile(storageKey)).rejects.toMatchObject({
      name: "VerificationStorageError",
      status: 404,
    });
  });

  it("rejects path traversal keys in local fallback mode", async () => {
    const storage = createVerificationStorageAdapter({
      storageUrl: undefined,
      serviceKey: undefined,
    });

    await expect(
      storage.uploadFile({
        storageKey: "../outside.png",
        bytes: new Uint8Array([1, 2, 3]),
        mimeType: "image/png",
      }),
    ).rejects.toBeInstanceOf(VerificationStorageError);
  });
});
