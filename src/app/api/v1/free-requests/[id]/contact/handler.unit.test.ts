import { describe, expect, it } from "vitest";

import { DomainError } from "@/lib/errors";
import type { SecurityLogEntry } from "@/lib/logger";
import type { FreeRequestActor } from "@/modules/free-request";

import { createFreeRequestContactHandler } from "./handler";
import type { FreeRequestContactHandlerDependencies } from "./handler";

const FREE_REQUEST_ID = "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e6f";
const FORBIDDEN_MESSAGE =
  "Hanya Peminta dan Pemasok yang terlibat dapat mengakses kontak permintaan.";

const CONTACT = {
  counterpartyName: "CV Konveksi Bandung Jaya",
  whatsappNumber: "6281234567890",
  whatsappUrl: [
    "https://wa.me/6281234567890?text=",
    "Halo%2C%20saya%20ingin%20koordinasi%20pengambilan%20barang",
    "%20melalui%20Swith.",
  ].join(""),
};

const createDependencies = (
  overrides: Partial<FreeRequestContactHandlerDependencies> = {},
): FreeRequestContactHandlerDependencies => ({
  getSessionUserId: () => "user-requester",
  findActor: () => ({ role: "peminta" }),
  getContact: async () => CONTACT,
  logSecurityEvent: () => undefined,
  ...overrides,
});

const createContext = (id = FREE_REQUEST_ID) => ({
  params: Promise.resolve({ id }),
});

const createRequest = () =>
  new Request(
    `http://localhost:3000/api/v1/free-requests/${FREE_REQUEST_ID}/contact`,
  );

describe("GET /api/v1/free-requests/[id]/contact", () => {
  it("returns the contact contract with private no-store caching", async () => {
    const { GET } = createFreeRequestContactHandler(createDependencies());

    const response = await GET(createRequest(), createContext());

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store, private");
    expect(await response.json()).toEqual({ data: CONTACT });
  });

  it("returns 401 without a session and skips actor lookup", async () => {
    let actorLookupCalled = false;

    const { GET } = createFreeRequestContactHandler(
      createDependencies({
        getSessionUserId: () => null,
        findActor: () => {
          actorLookupCalled = true;

          return null;
        },
      }),
    );

    const response = await GET(createRequest(), createContext());

    expect(response.status).toBe(401);
    expect(response.headers.get("Cache-Control")).toBe("no-store, private");
    expect(await response.json()).toEqual({
      error: {
        code: "UNAUTHENTICATED",
        message: "Silakan login terlebih dahulu.",
      },
    });
    expect(actorLookupCalled).toBe(false);
  });

  it("returns 401 when the session user no longer exists", async () => {
    const { GET } = createFreeRequestContactHandler(
      createDependencies({
        findActor: () => null,
      }),
    );

    const response = await GET(createRequest(), createContext());

    expect(response.status).toBe(401);
    expect(response.headers.get("Cache-Control")).toBe("no-store, private");
    expect(await response.json()).toEqual({
      error: {
        code: "UNAUTHENTICATED",
        message: "Sesi tidak valid. Silakan login kembali.",
      },
    });
  });

  it("builds the domain actor from the session and database", async () => {
    let receivedActor: FreeRequestActor | null = null;
    let receivedFreeRequestId: string | null = null;

    const { GET } = createFreeRequestContactHandler(
      createDependencies({
        getSessionUserId: () => "supplier-from-session",
        findActor: () => ({ role: "pemasok" }),
        getContact: async (actor, freeRequestId) => {
          receivedActor = actor;
          receivedFreeRequestId = freeRequestId;

          return CONTACT;
        },
      }),
    );

    const response = await GET(createRequest(), createContext());

    expect(response.status).toBe(200);
    expect(receivedActor).toEqual({
      userId: "supplier-from-session",
      role: "pemasok",
    });
    expect(receivedFreeRequestId).toBe(FREE_REQUEST_ID);
  });

  it("maps forbidden errors without exposing error details", async () => {
    const { GET } = createFreeRequestContactHandler(
      createDependencies({
        findActor: () => ({ role: "admin" }),
        getContact: async () => {
          throw new DomainError({
            code: "FORBIDDEN",
            httpStatus: 403,
            safeMessage: FORBIDDEN_MESSAGE,
            details: { internal: "must-not-be-exposed" },
          });
        },
      }),
    );

    const response = await GET(createRequest(), createContext());

    expect(response.status).toBe(403);
    expect(response.headers.get("Cache-Control")).toBe("no-store, private");
    expect(await response.json()).toEqual({
      error: {
        code: "FORBIDDEN",
        message: FORBIDDEN_MESSAGE,
      },
    });
  });

  it("maps not-found and invalid-state errors to HTTP statuses", async () => {
    const cases = [
      {
        code: "NOT_FOUND" as const,
        httpStatus: 404,
        safeMessage: "Permintaan tidak ditemukan.",
      },
      {
        code: "INVALID_STATE_TRANSITION" as const,
        httpStatus: 409,
        safeMessage:
          "Kontak hanya tersedia selama permintaan berstatus Disetujui.",
      },
    ];

    for (const errorOptions of cases) {
      const { GET } = createFreeRequestContactHandler(
        createDependencies({
          getContact: async () => {
            throw new DomainError(errorOptions);
          },
        }),
      );

      const response = await GET(createRequest(), createContext());
      const body = (await response.json()) as {
        error: { code: string; message: string };
      };

      expect(response.status).toBe(errorOptions.httpStatus);
      expect(response.headers.get("Cache-Control")).toBe("no-store, private");
      expect(body.error).toEqual({
        code: errorOptions.code,
        message: errorOptions.safeMessage,
      });
    }
  });

  it("returns a generic 500 and audits unexpected route errors", async () => {
    const entries: SecurityLogEntry[] = [];
    const { GET } = createFreeRequestContactHandler(
      createDependencies({
        findActor: () => {
          throw new Error("database connection details");
        },
        logSecurityEvent: (entry) => entries.push(entry),
      }),
    );

    const response = await GET(createRequest(), createContext());

    expect(response.status).toBe(500);
    expect(response.headers.get("Cache-Control")).toBe("no-store, private");
    expect(await response.json()).toEqual({
      error: {
        code: "INTERNAL_ERROR",
        message: "Kontak permintaan belum dapat diambil. Silakan coba lagi.",
      },
    });
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      component: "free-request",
      actorId: "user-requester",
      event: "free_request.contact.route.failed",
      outcome: "error",
    });
    expect(entries[0]?.details).toEqual({ errorName: "Error" });
    expect(JSON.stringify(entries)).not.toContain(
      "database connection details",
    );
  });
});
