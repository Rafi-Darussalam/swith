import { afterEach, describe, expect, it, vi } from "vitest";

import { createVerificationStorageAdapter } from "./storage";

describe("createVerificationStorageAdapter", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("resolves storage credentials when the adapter is used, not when it is created", async () => {
    let configured: {
      url: string;
      serviceRoleKey: string;
    } | null = null;

    const adapter = createVerificationStorageAdapter({
      getStorageConfig: () => configured,
    });

    expect(adapter.isConfigured()).toBe(false);

    configured = {
      url: "https://project.supabase.co",
      serviceRoleKey: "server-only-key",
    };

    expect(adapter.isConfigured()).toBe(true);

    const fetchMock = vi.fn<typeof fetch>(
      async () => new Response(null, { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await adapter.uploadFile({
      storageKey: "123e4567-e89b-12d3-a456-426614174000.jpg",
      bytes: new Uint8Array([0xff, 0xd8, 0xff]),
      mimeType: "image/jpeg",
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "https://project.supabase.co/storage/v1/object/private-verification/123e4567-e89b-12d3-a456-426614174000.jpg",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer server-only-key",
          apikey: "server-only-key",
        }),
      }),
    );
  });

  it("continues to support explicit legacy credentials in adapter tests", () => {
    const adapter = createVerificationStorageAdapter({
      storageUrl: "https://project.supabase.co",
      serviceKey: "legacy-server-only-key",
    });

    expect(adapter.isConfigured()).toBe(true);
  });
});
