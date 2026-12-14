import { describe, expect, it, vi } from "vitest";

import {
  createVerificationUploadHandler,
  type VerificationUploadDependencies,
} from "./handler";

const ORIGIN = "http://localhost:3000";
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PDF = new TextEncoder().encode("%PDF-1.7 test document");

const createRequest = (file?: File, origin = ORIGIN) => {
  const form = new FormData();
  if (file !== undefined) form.append("file", file);
  return new Request(`${ORIGIN}/api/v1/files/verification`, {
    method: "POST",
    headers: { origin },
    body: form,
  });
};

const createDeps = (
  overrides: Partial<VerificationUploadDependencies> = {},
) => {
  const deps = {
    getSessionUserId: vi.fn(async () => "supplier-1"),
    findActor: vi.fn(async () => ({ id: "supplier-1", role: "pemasok" })),
    findSupplierProfile: vi.fn(async () => ({
      verificationStatus: "unsubmitted",
      latestSubmissionStatus: null,
    })),
    getAllowedOrigins: () => [ORIGIN],
    isProduction: true,
    buildIpRateLimitKey: () => "verification-upload:ip:test",
    checkRateLimit: vi.fn(async () => ({
      allowed: true,
      unavailable: false,
      retryAfterSeconds: 0,
    })),
    isStorageConfigured: () => true,
    uploadFile: vi.fn(async () => {}),
    removeFile: vi.fn(async () => {}),
    createMetadata: vi.fn(async () => {}),
    logError: vi.fn(),
    ...overrides,
  } satisfies VerificationUploadDependencies;

  return deps;
};

const upload = (
  bytes: Uint8Array,
  name = "untrusted.bin",
  type = "text/plain",
) => new File([Uint8Array.from(bytes).buffer], name, { type });

describe("createVerificationUploadHandler", () => {
  it.each([
    ["JPEG", JPEG, "image/jpeg"],
    ["PNG", PNG, "image/png"],
    ["PDF", PDF, "application/pdf"],
  ])(
    "uploads a valid %s and persists its detected metadata",
    async (_label, bytes, mimeType) => {
      const deps = createDeps();
      const { POST } = createVerificationUploadHandler(deps);
      const response = await POST(createRequest(upload(bytes)));
      const body = await response.json();

      expect(response.status).toBe(201);
      expect(body.data).toMatchObject({
        mimeType,
        sizeBytes: bytes.byteLength,
      });
      expect(body.data.fileId).toMatch(/^[0-9a-f-]{36}$/u);
      expect(response.headers.get("Cache-Control")).toBe("no-store, private");
      expect(deps.uploadFile).toHaveBeenCalledOnce();
      expect(deps.createMetadata).toHaveBeenCalledWith(
        expect.objectContaining({
          ownerUserId: "supplier-1",
          mimeType,
          sizeBytes: bytes.byteLength,
          sha256Hash: expect.stringMatching(/^[a-f0-9]{64}$/u),
        }),
      );
    },
  );

  it("rejects a missing file", async () => {
    const deps = createDeps();
    const response =
      await createVerificationUploadHandler(deps).POST(createRequest());
    expect(response.status).toBe(400);
    expect(deps.uploadFile).not.toHaveBeenCalled();
  });

  it("rejects an invalid multipart request", async () => {
    const deps = createDeps();
    const request = new Request(`${ORIGIN}/upload`, {
      method: "POST",
      headers: {
        origin: ORIGIN,
        "content-type": "multipart/form-data; boundary=broken",
      },
      body: "not a multipart body",
    });
    const response = await createVerificationUploadHandler(deps).POST(request);
    expect(response.status).toBe(400);
    expect(deps.uploadFile).not.toHaveBeenCalled();
  });

  it("rejects an empty file", async () => {
    const deps = createDeps();
    const response = await createVerificationUploadHandler(deps).POST(
      createRequest(upload(new Uint8Array())),
    );
    expect(response.status).toBe(400);
    expect(deps.uploadFile).not.toHaveBeenCalled();
  });

  it("rejects files larger than 4 MB", async () => {
    const deps = createDeps();
    const oversized = new Uint8Array(4 * 1024 * 1024 + 1);
    oversized.set(JPEG);
    const response = await createVerificationUploadHandler(deps).POST(
      createRequest(upload(oversized)),
    );
    expect(response.status).toBe(400);
    expect(deps.uploadFile).not.toHaveBeenCalled();
  });

  it("rejects invalid magic bytes regardless of client MIME type", async () => {
    const deps = createDeps();
    const response = await createVerificationUploadHandler(deps).POST(
      createRequest(
        upload(
          new TextEncoder().encode("<html>bad</html>"),
          "fake.jpg",
          "image/jpeg",
        ),
      ),
    );
    expect(response.status).toBe(400);
    expect(deps.uploadFile).not.toHaveBeenCalled();
  });

  it("rejects an invalid origin before authentication", async () => {
    const deps = createDeps();
    const response = await createVerificationUploadHandler(deps).POST(
      createRequest(upload(JPEG), "https://attacker.test"),
    );
    expect(response.status).toBe(403);
    expect(deps.getSessionUserId).not.toHaveBeenCalled();
    expect(deps.uploadFile).not.toHaveBeenCalled();
  });

  it("rejects unauthenticated requests", async () => {
    const deps = createDeps({ getSessionUserId: vi.fn(async () => null) });
    const response = await createVerificationUploadHandler(deps).POST(
      createRequest(upload(JPEG)),
    );
    expect(response.status).toBe(401);
    expect(deps.uploadFile).not.toHaveBeenCalled();
  });

  it("rejects users without the supplier role", async () => {
    const deps = createDeps({
      findActor: vi.fn(async () => ({ id: "user-1", role: "peminta" })),
    });
    const response = await createVerificationUploadHandler(deps).POST(
      createRequest(upload(JPEG)),
    );
    expect(response.status).toBe(403);
    expect(deps.uploadFile).not.toHaveBeenCalled();
  });

  it("rejects suppliers with verified status", async () => {
    const deps = createDeps({
      findSupplierProfile: vi.fn(async () => ({
        verificationStatus: "verified",
        latestSubmissionStatus: null,
      })),
    });
    const response = await createVerificationUploadHandler(deps).POST(
      createRequest(upload(JPEG)),
    );
    expect(response.status).toBe(409);
    expect(deps.uploadFile).not.toHaveBeenCalled();
  });

  it("rejects suppliers with a pending submission", async () => {
    const deps = createDeps({
      findSupplierProfile: vi.fn(async () => ({
        verificationStatus: "rejected",
        latestSubmissionStatus: "pending",
      })),
    });
    const response = await createVerificationUploadHandler(deps).POST(
      createRequest(upload(JPEG)),
    );
    expect(response.status).toBe(409);
    expect(deps.uploadFile).not.toHaveBeenCalled();
  });

  it("returns 429 and Retry-After when rate limited", async () => {
    const deps = createDeps({
      checkRateLimit: vi.fn(async () => ({
        allowed: false,
        unavailable: false,
        retryAfterSeconds: 90,
      })),
    });
    const response = await createVerificationUploadHandler(deps).POST(
      createRequest(upload(JPEG)),
    );
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("90");
    expect((await response.json()).error.code).toBe("RATE_LIMITED");
    expect(deps.uploadFile).not.toHaveBeenCalled();
  });

  it("returns 503 and preserves rate-limit unavailable semantics", async () => {
    const deps = createDeps({
      checkRateLimit: vi.fn(async () => ({
        allowed: false,
        unavailable: true,
        retryAfterSeconds: 600,
      })),
    });
    const response = await createVerificationUploadHandler(deps).POST(
      createRequest(upload(JPEG)),
    );
    expect(response.status).toBe(503);
    expect(response.headers.get("Retry-After")).toBe("600");
    expect((await response.json()).error.code).toBe("RATE_LIMIT_UNAVAILABLE");
    expect(deps.uploadFile).not.toHaveBeenCalled();
  });

  it("does not upload when storage is not configured", async () => {
    const deps = createDeps({ isStorageConfigured: () => false });
    const response = await createVerificationUploadHandler(deps).POST(
      createRequest(upload(JPEG)),
    );
    expect(response.status).toBe(503);
    expect(deps.checkRateLimit).not.toHaveBeenCalled();
    expect(deps.uploadFile).not.toHaveBeenCalled();
  });

  it("does not persist metadata when storage upload fails", async () => {
    const deps = createDeps({
      uploadFile: vi.fn(async () => {
        throw new Error("network failure");
      }),
    });
    const response = await createVerificationUploadHandler(deps).POST(
      createRequest(upload(JPEG)),
    );
    expect(response.status).toBe(503);
    expect(deps.createMetadata).not.toHaveBeenCalled();
    expect(deps.removeFile).not.toHaveBeenCalled();
  });

  it("cleans up the storage object when metadata persistence fails", async () => {
    const deps = createDeps({
      createMetadata: vi.fn(async () => {
        throw new Error("database failure");
      }),
    });
    const response = await createVerificationUploadHandler(deps).POST(
      createRequest(upload(JPEG)),
    );
    expect(response.status).toBe(500);
    expect(deps.removeFile).toHaveBeenCalledOnce();
    expect(deps.logError).toHaveBeenCalledWith(
      expect.objectContaining({
        component: "verification-upload",
        errorName: "Error",
      }),
      "Verification file metadata insert failed",
    );
  });

  it("logs cleanup failure without exposing sensitive details", async () => {
    const logError = vi.fn<VerificationUploadDependencies["logError"]>();
    const deps = createDeps({
      createMetadata: vi.fn(async () => {
        throw new Error("database secret");
      }),
      removeFile: vi.fn(async () => {
        throw new Error("storage credential secret");
      }),
      logError,
    });
    const response = await createVerificationUploadHandler(deps).POST(
      createRequest(upload(JPEG)),
    );
    const responseText = await response.text();
    const logged = JSON.stringify(logError.mock.calls);

    expect(response.status).toBe(500);
    expect(deps.logError).toHaveBeenCalledWith(
      expect.objectContaining({
        component: "verification-upload",
        fileId: expect.any(String),
      }),
      "Orphaned verification object cleanup failed",
    );
    expect(responseText).not.toContain("secret");
    expect(logged).not.toContain("secret");
  });

  it("uses UUID storage names and does not trust the supplied filename", async () => {
    const deps = createDeps();
    await createVerificationUploadHandler(deps).POST(
      createRequest(
        upload(JPEG, "../../credential-leak.jpg", "application/pdf"),
      ),
    );
    const call = vi.mocked(deps.uploadFile).mock.calls[0]?.[0];
    expect(call?.storageKey).toMatch(/^[0-9a-f-]{36}\.jpg$/u);
    expect(call?.mimeType).toBe("image/jpeg");
  });
});
