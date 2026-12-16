import { describe, expect, it } from "vitest";

import { normalizeWhatsappNumber } from "@/shared/schemas/profile";

import { createFreeRequestContactService } from "./free-request-contact-service";
import type {
  FreeRequestContactAuthorizationRecord,
  FreeRequestContactRecord,
  FreeRequestContactServiceDependencies,
} from "./free-request-contact-service";

const REQUESTER = { userId: "requester-1", role: "peminta" as const };
const SUPPLIER = { userId: "supplier-1", role: "pemasok" as const };
const REQUEST_ID = "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e70";
const REQUESTER_NUMBER = "6281234567890";
const SUPPLIER_NUMBER = "6289876543210";
const EXPECTED_REQUESTER_URL =
  "https://wa.me/6289876543210?text=Halo%2C%20saya%20ingin%20koordinasi%20pengambilan%20barang%20melalui%20Swith.";
const EXPECTED_SUPPLIER_URL =
  "https://wa.me/6281234567890?text=Halo%2C%20saya%20ingin%20koordinasi%20pengambilan%20barang%20melalui%20Swith.";

const APPROVED_REQUEST: FreeRequestContactAuthorizationRecord = {
  requesterUserId: REQUESTER.userId,
  supplierUserId: SUPPLIER.userId,
  status: "approved",
};

const SUPPLIER_CONTACT: FreeRequestContactRecord = {
  counterpartyName: "CV Konveksi Bandung Jaya",
  whatsappNumber: SUPPLIER_NUMBER,
};

const REQUESTER_CONTACT: FreeRequestContactRecord = {
  counterpartyName: "UMKM Karya Mandiri",
  whatsappNumber: REQUESTER_NUMBER,
};

const createHarness = (
  options: {
    request?: FreeRequestContactAuthorizationRecord | null;
    contact?: FreeRequestContactRecord | null;
    findContactAuthorization?:
      FreeRequestContactServiceDependencies["findContactAuthorization"];
    findApprovedContact?:
      FreeRequestContactServiceDependencies["findApprovedContact"];
  } = {},
) => {
  const state = {
    authorizationCalls: [] as string[],
    contactCalls: [] as Parameters<
      FreeRequestContactServiceDependencies["findApprovedContact"]
    >[0][],
    events: [] as Parameters<
      FreeRequestContactServiceDependencies["logSecurityEvent"]
    >[0][],
  };

  const dependencies: FreeRequestContactServiceDependencies = {
    findContactAuthorization: async (freeRequestId) => {
      state.authorizationCalls.push(freeRequestId);

      if (options.findContactAuthorization !== undefined) {
        return await options.findContactAuthorization(freeRequestId);
      }

      return options.request === undefined
        ? APPROVED_REQUEST
        : options.request;
    },
    findApprovedContact: async (params) => {
      state.contactCalls.push(params);

      if (options.findApprovedContact !== undefined) {
        return await options.findApprovedContact(params);
      }

      return options.contact === undefined ? SUPPLIER_CONTACT : options.contact;
    },
    logSecurityEvent: (entry) => state.events.push(entry),
  };

  return {
    service: createFreeRequestContactService(dependencies),
    state,
  };
};

describe("createFreeRequestContactService.getFreeRequestContact (US503)", () => {
  it("returns supplier contact to the owning requester", async () => {
    const { service, state } = createHarness();

    await expect(
      service.getFreeRequestContact(REQUESTER, REQUEST_ID, "contact-requester"),
    ).resolves.toEqual({
      counterpartyName: SUPPLIER_CONTACT.counterpartyName,
      whatsappNumber: SUPPLIER_NUMBER,
      whatsappUrl: EXPECTED_REQUESTER_URL,
    });

    expect(state.contactCalls).toEqual([
      {
        freeRequestId: REQUEST_ID,
        actorUserId: REQUESTER.userId,
        role: "peminta",
      },
    ]);
    expect(state.events.at(-1)).toMatchObject({
      event: "free_request.contact.read.succeeded",
      outcome: "success",
      requestId: "contact-requester",
    });
  });

  it("returns the requester snapshot to the owning supplier", async () => {
    const { service, state } = createHarness({
      findApprovedContact: async (params) => {
        expect(params).toEqual({
          freeRequestId: REQUEST_ID,
          actorUserId: SUPPLIER.userId,
          role: "pemasok",
        });

        return REQUESTER_CONTACT;
      },
    });

    await expect(
      service.getFreeRequestContact(SUPPLIER, REQUEST_ID, "contact-supplier"),
    ).resolves.toEqual({
      counterpartyName: REQUESTER_CONTACT.counterpartyName,
      whatsappNumber: REQUESTER_NUMBER,
      whatsappUrl: EXPECTED_SUPPLIER_URL,
    });

    expect(state.contactCalls).toHaveLength(1);
  });

  it("reuses the existing WhatsApp normalizer", () => {
    expect(normalizeWhatsappNumber("0812-3456-7890")).toBe(REQUESTER_NUMBER);
  });

  it("rejects unauthenticated actors before querying", async () => {
    const { service, state } = createHarness();

    await expect(
      service.getFreeRequestContact(
        { userId: " ", role: "peminta" },
        REQUEST_ID,
        "contact-anonymous",
      ),
    ).rejects.toMatchObject({
      code: "UNAUTHENTICATED",
      httpStatus: 401,
    });

    expect(state.authorizationCalls).toHaveLength(0);
    expect(state.contactCalls).toHaveLength(0);
  });

  it("rejects Admin and logs the forbidden role without querying", async () => {
    const { service, state } = createHarness();

    await expect(
      service.getFreeRequestContact(
        { userId: "admin-1", role: "admin" },
        REQUEST_ID,
        "contact-admin",
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN", httpStatus: 403 });

    expect(state.authorizationCalls).toHaveLength(0);
    expect(state.contactCalls).toHaveLength(0);
    expect(state.events).toMatchObject([
      {
        event: "free_request.contact.forbidden_role",
        outcome: "denied",
        details: { role: "admin" },
      },
    ]);
  });

  it("rejects malformed request IDs without querying", async () => {
    const { service, state } = createHarness();

    await expect(
      service.getFreeRequestContact(REQUESTER, "not-a-uuid", "contact-invalid"),
    ).rejects.toMatchObject({ code: "NOT_FOUND", httpStatus: 404 });

    expect(state.authorizationCalls).toHaveLength(0);
    expect(state.contactCalls).toHaveLength(0);
  });

  it("returns NOT_FOUND for an unknown request and logs the denial", async () => {
    const { service, state } = createHarness({ request: null });

    await expect(
      service.getFreeRequestContact(REQUESTER, REQUEST_ID, "contact-missing"),
    ).rejects.toMatchObject({ code: "NOT_FOUND", httpStatus: 404 });

    expect(state.contactCalls).toHaveLength(0);
    expect(state.events.at(-1)).toMatchObject({
      event: "free_request.contact.not_found",
      outcome: "denied",
    });
  });

  it("hides requests owned by another requester or supplier", async () => {
    const { service, state } = createHarness({
      request: {
        ...APPROVED_REQUEST,
        requesterUserId: "requester-other",
        supplierUserId: "supplier-other",
      },
    });

    await expect(
      service.getFreeRequestContact(
        REQUESTER,
        REQUEST_ID,
        "contact-other-requester",
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND", httpStatus: 404 });

    await expect(
      service.getFreeRequestContact(
        SUPPLIER,
        REQUEST_ID,
        "contact-other-supplier",
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND", httpStatus: 404 });

    expect(state.contactCalls).toHaveLength(0);
    expect(state.events).toHaveLength(2);
    expect(state.events.every((event) => event.outcome === "denied")).toBe(true);
  });

  it.each([
    "pending",
    "rejected",
    "cancelled",
    "expired",
    "cancelled_by_supplier",
  ] as const)(
    "does not return contact while request status is %s",
    async (status) => {
      const { service, state } = createHarness({
        request: { ...APPROVED_REQUEST, status },
      });

      await expect(
        service.getFreeRequestContact(
          REQUESTER,
          REQUEST_ID,
          `contact-${status}`,
        ),
      ).rejects.toMatchObject({
        code: "INVALID_STATE_TRANSITION",
        httpStatus: 409,
      });

      expect(state.contactCalls).toHaveLength(0);
      expect(state.events.at(-1)).toMatchObject({
        event: "free_request.contact.invalid_state",
        outcome: "denied",
        details: { status },
      });
    },
  );

  it("rechecks approved status to handle concurrent cancellation", async () => {
    const { service, state } = createHarness({
      findApprovedContact: async () => null,
    });

    await expect(
      service.getFreeRequestContact(
        REQUESTER,
        REQUEST_ID,
        "contact-cancel-race",
      ),
    ).rejects.toMatchObject({
      code: "INVALID_STATE_TRANSITION",
      httpStatus: 409,
    });

    expect(state.contactCalls).toHaveLength(1);
    expect(state.events.at(-1)).toMatchObject({
      event: "free_request.contact.invalid_state",
      outcome: "denied",
    });
  });

  it("maps unexpected persistence errors to a safe internal error", async () => {
    const { service, state } = createHarness({
      findApprovedContact: async () => {
        throw new Error("database failure with contact PII 6289876543210");
      },
    });

    await expect(
      service.getFreeRequestContact(REQUESTER, REQUEST_ID, "contact-failure"),
    ).rejects.toMatchObject({
      code: "INTERNAL_ERROR",
      httpStatus: 500,
    });

    expect(state.events.at(-1)).toMatchObject({
      event: "free_request.contact.read.failed",
      outcome: "error",
      details: { errorName: "Error", freeRequestId: REQUEST_ID },
    });
    expect(JSON.stringify(state.events)).not.toContain("6289876543210");
  });

  it("rejects invalid persisted numbers without logging contact data", async () => {
    const invalidContact = {
      counterpartyName: "Sensitive Business Name",
      whatsappNumber: "https://evil.example",
    };
    const { service, state } = createHarness({ contact: invalidContact });

    await expect(
      service.getFreeRequestContact(
        REQUESTER,
        REQUEST_ID,
        "contact-bad-number",
      ),
    ).rejects.toMatchObject({ code: "INTERNAL_ERROR", httpStatus: 500 });

    expect(JSON.stringify(state.events)).not.toContain("Sensitive Business Name");
    expect(JSON.stringify(state.events)).not.toContain("https://evil.example");
  });

  it("does not log contact PII", async () => {
    const { service, state } = createHarness();

    await service.getFreeRequestContact(
      REQUESTER,
      REQUEST_ID,
      "contact-log-privacy",
    );

    const logs = JSON.stringify(state.events);

    expect(logs).not.toContain(SUPPLIER_CONTACT.counterpartyName);
    expect(logs).not.toContain(SUPPLIER_NUMBER);
    expect(logs).not.toContain(EXPECTED_REQUESTER_URL);
  });
});
