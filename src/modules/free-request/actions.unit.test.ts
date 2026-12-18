import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DomainError } from "@/lib/errors";

import {
  approveFreeRequestAction,
  cancelFreeRequestAction,
  cancelFreeRequestApprovalAction,
  rejectFreeRequestAction,
} from "./actions";

const actionMocks = vi.hoisted(() => ({
  getHeaders: vi.fn(),
  getSession: vi.fn(),
  findUserRole: vi.fn(),
  revalidatePath: vi.fn(),
  approveFreeRequest: vi.fn(),
  rejectFreeRequest: vi.fn(),
  cancelFreeRequest: vi.fn(),
  cancelFreeRequestApproval: vi.fn(),
}));

vi.mock("next/headers", () => ({
  headers: actionMocks.getHeaders,
}));

vi.mock("next/cache", () => ({
  revalidatePath: actionMocks.revalidatePath,
}));

vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: actionMocks.getSession,
    },
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: actionMocks.findUserRole,
    },
  },
}));

vi.mock("./free-request-prisma-adapter", () => ({
  freeRequestService: {
    approveFreeRequest: actionMocks.approveFreeRequest,
    rejectFreeRequest: actionMocks.rejectFreeRequest,
    cancelFreeRequest: actionMocks.cancelFreeRequest,
    cancelFreeRequestApproval: actionMocks.cancelFreeRequestApproval,
  },
}));

const SUPPLIER_USER_ID = "session-supplier-1";
const REQUESTER_USER_ID = "session-requester-1";
const FREE_REQUEST_ID = "0193d801-1122-7a00-8899-aabbccddeeff";
const LISTING_ID = "0193d801-1122-7a00-8899-aabbccddee00";
const TRUSTED_ORIGIN = "http://localhost:3000";

const APPROVED_OUTPUT = {
  id: FREE_REQUEST_ID,
  listingId: LISTING_ID,
  status: "approved" as const,
  decidedAt: "2026-12-15T10:00:00.000Z",
};
const REJECTED_OUTPUT = {
  id: FREE_REQUEST_ID,
  listingId: LISTING_ID,
  status: "rejected" as const,
  decidedAt: "2026-12-15T10:00:00.000Z",
};
const CANCELLED_OUTPUT = {
  id: FREE_REQUEST_ID,
  listingId: LISTING_ID,
  status: "cancelled_by_supplier" as const,
  cancelledAt: "2026-12-15T10:00:00.000Z",
};
const REQUESTER_CANCELLED_OUTPUT = {
  id: FREE_REQUEST_ID,
  listingId: LISTING_ID,
  status: "cancelled" as const,
  cancelledAt: "2026-12-15T10:00:00.000Z",
};

const expectFreeRequestPathsRevalidated = () => {
  expect(actionMocks.revalidatePath).toHaveBeenNthCalledWith(
    1,
    "/supplier/listings",
  );
  expect(actionMocks.revalidatePath).toHaveBeenNthCalledWith(
    2,
    `/supplier/listings/${LISTING_ID}/edit`,
  );
  expect(actionMocks.revalidatePath).toHaveBeenNthCalledWith(
    3,
    `/supplier/listings/${LISTING_ID}/requests`,
  );
};

describe("US502 Free Request Server Actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("APP_URL", TRUSTED_ORIGIN);

    actionMocks.getHeaders.mockResolvedValue(
      new Headers({ origin: TRUSTED_ORIGIN }),
    );
    actionMocks.getSession.mockResolvedValue({
      user: { id: SUPPLIER_USER_ID },
    });
    actionMocks.findUserRole.mockResolvedValue({ role: "pemasok" });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("approves using the session actor and revalidates listing views", async () => {
    actionMocks.approveFreeRequest.mockResolvedValue(APPROVED_OUTPUT);

    const result = await approveFreeRequestAction({
      freeRequestId: FREE_REQUEST_ID,
    });

    expect(result).toEqual({ ok: true, data: APPROVED_OUTPUT });
    expect(actionMocks.approveFreeRequest).toHaveBeenCalledWith(
      { userId: SUPPLIER_USER_ID, role: "pemasok" },
      FREE_REQUEST_ID,
      expect.any(String),
    );
    expectFreeRequestPathsRevalidated();
  });

  it("rejects with a trimmed reason and preserves ActionResult", async () => {
    actionMocks.rejectFreeRequest.mockResolvedValue(REJECTED_OUTPUT);

    const result = await rejectFreeRequestAction({
      freeRequestId: FREE_REQUEST_ID,
      rejectionReason: "  Tidak sesuai kebutuhan  ",
    });

    expect(result).toEqual({ ok: true, data: REJECTED_OUTPUT });
    expect(actionMocks.rejectFreeRequest).toHaveBeenCalledWith(
      { userId: SUPPLIER_USER_ID, role: "pemasok" },
      FREE_REQUEST_ID,
      expect.any(String),
      "Tidak sesuai kebutuhan",
    );
    expectFreeRequestPathsRevalidated();
  });

  it("passes an empty rejection reason to the domain as null", async () => {
    actionMocks.rejectFreeRequest.mockResolvedValue(REJECTED_OUTPUT);

    await rejectFreeRequestAction({
      freeRequestId: FREE_REQUEST_ID,
      rejectionReason: "   \n\t ",
    });

    expect(actionMocks.rejectFreeRequest).toHaveBeenCalledWith(
      { userId: SUPPLIER_USER_ID, role: "pemasok" },
      FREE_REQUEST_ID,
      expect.any(String),
      null,
    );
  });

  it("cancels supplier approval using only the session actor and request ID", async () => {
    actionMocks.cancelFreeRequestApproval.mockResolvedValue(CANCELLED_OUTPUT);

    const result = await cancelFreeRequestApprovalAction({
      freeRequestId: FREE_REQUEST_ID,
    });

    expect(result).toEqual({ ok: true, data: CANCELLED_OUTPUT });
    expect(actionMocks.cancelFreeRequestApproval).toHaveBeenCalledWith(
      { userId: SUPPLIER_USER_ID, role: "pemasok" },
      FREE_REQUEST_ID,
      expect.any(String),
    );
    expectFreeRequestPathsRevalidated();
  });

  it.each(["peminta", "admin"] as const)(
    "blocks the %s role for all US502 mutation actions",
    async (role) => {
      actionMocks.findUserRole.mockResolvedValue({ role });

      const results = await Promise.all([
        approveFreeRequestAction({ freeRequestId: FREE_REQUEST_ID }),
        rejectFreeRequestAction({ freeRequestId: FREE_REQUEST_ID }),
        cancelFreeRequestApprovalAction({
          freeRequestId: FREE_REQUEST_ID,
        }),
      ]);

      for (const result of results) {
        expect(result).toMatchObject({
          ok: false,
          error: { code: "FORBIDDEN" },
        });
      }

      expect(actionMocks.approveFreeRequest).not.toHaveBeenCalled();
      expect(actionMocks.rejectFreeRequest).not.toHaveBeenCalled();
      expect(actionMocks.cancelFreeRequestApproval).not.toHaveBeenCalled();
      expect(actionMocks.revalidatePath).not.toHaveBeenCalled();
    },
  );

  it("rejects unauthenticated sessions before looking up role or calling services", async () => {
    actionMocks.getSession.mockResolvedValue(null);

    const results = await Promise.all([
      approveFreeRequestAction({ freeRequestId: FREE_REQUEST_ID }),
      rejectFreeRequestAction({ freeRequestId: FREE_REQUEST_ID }),
      cancelFreeRequestApprovalAction({ freeRequestId: FREE_REQUEST_ID }),
    ]);

    for (const result of results) {
      expect(result).toMatchObject({
        ok: false,
        error: { code: "UNAUTHENTICATED" },
      });
    }

    expect(actionMocks.findUserRole).not.toHaveBeenCalled();
    expect(actionMocks.approveFreeRequest).not.toHaveBeenCalled();
    expect(actionMocks.rejectFreeRequest).not.toHaveBeenCalled();
    expect(actionMocks.cancelFreeRequestApproval).not.toHaveBeenCalled();
  });

  it("rejects an untrusted Origin before authentication", async () => {
    actionMocks.getHeaders.mockResolvedValue(
      new Headers({ origin: "https://untrusted.example" }),
    );

    const results = await Promise.all([
      approveFreeRequestAction({ freeRequestId: FREE_REQUEST_ID }),
      rejectFreeRequestAction({ freeRequestId: FREE_REQUEST_ID }),
      cancelFreeRequestApprovalAction({ freeRequestId: FREE_REQUEST_ID }),
    ]);

    for (const result of results) {
      expect(result).toMatchObject({
        ok: false,
        error: { code: "INVALID_ORIGIN" },
      });
    }

    expect(actionMocks.getSession).not.toHaveBeenCalled();
    expect(actionMocks.findUserRole).not.toHaveBeenCalled();
    expect(actionMocks.approveFreeRequest).not.toHaveBeenCalled();
    expect(actionMocks.rejectFreeRequest).not.toHaveBeenCalled();
    expect(actionMocks.cancelFreeRequestApproval).not.toHaveBeenCalled();
  });

  it("rejects strict-schema extra fields and invalid rejection reasons at the action boundary", async () => {
    const approveResult = await approveFreeRequestAction({
      freeRequestId: FREE_REQUEST_ID,
      status: "approved",
    } as never);
    const rejectResult = await rejectFreeRequestAction({
      freeRequestId: FREE_REQUEST_ID,
      supplierUserId: SUPPLIER_USER_ID,
      rejectionReason: "x",
    } as never);
    const cancelResult = await cancelFreeRequestApprovalAction({
      freeRequestId: FREE_REQUEST_ID,
      quantity: 100,
    } as never);

    expect(approveResult).toMatchObject({
      ok: false,
      error: { code: "VALIDATION_ERROR" },
    });
    expect(rejectResult).toMatchObject({
      ok: false,
      error: { code: "VALIDATION_ERROR" },
    });
    expect(cancelResult).toMatchObject({
      ok: false,
      error: { code: "VALIDATION_ERROR" },
    });

    expect(actionMocks.approveFreeRequest).not.toHaveBeenCalled();
    expect(actionMocks.rejectFreeRequest).not.toHaveBeenCalled();
    expect(actionMocks.cancelFreeRequestApproval).not.toHaveBeenCalled();
  });

  it("maps domain errors to stable ActionResult error contracts", async () => {
    actionMocks.rejectFreeRequest.mockRejectedValue(
      new DomainError({
        code: "ALREADY_DECIDED",
        httpStatus: 409,
        safeMessage: "Permintaan ini sudah diputuskan.",
      }),
    );

    const result = await rejectFreeRequestAction({
      freeRequestId: FREE_REQUEST_ID,
    });

    expect(result).toEqual({
      ok: false,
      error: {
        code: "ALREADY_DECIDED",
        message: "Permintaan ini sudah diputuskan.",
      },
    });
    expect(actionMocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("cancels using the session-derived requester actor and revalidates the requester list", async () => {
    actionMocks.getSession.mockResolvedValue({
      user: { id: REQUESTER_USER_ID },
    });
    actionMocks.findUserRole.mockResolvedValue({ role: "peminta" });
    actionMocks.cancelFreeRequest.mockResolvedValue(REQUESTER_CANCELLED_OUTPUT);

    const result = await cancelFreeRequestAction({
      freeRequestId: FREE_REQUEST_ID,
    });

    expect(result).toEqual({ ok: true, data: REQUESTER_CANCELLED_OUTPUT });
    expect(actionMocks.cancelFreeRequest).toHaveBeenCalledWith(
      { userId: REQUESTER_USER_ID, role: "peminta" },
      FREE_REQUEST_ID,
      expect.any(String),
    );
    expect(actionMocks.revalidatePath).toHaveBeenCalledTimes(1);
    expect(actionMocks.revalidatePath).toHaveBeenCalledWith("/free-requests");
  });

  it("does not revalidate requester data when cancellation fails", async () => {
    actionMocks.getSession.mockResolvedValue({
      user: { id: REQUESTER_USER_ID },
    });
    actionMocks.findUserRole.mockResolvedValue({ role: "peminta" });
    actionMocks.cancelFreeRequest.mockRejectedValue(
      new DomainError({
        code: "ALREADY_DECIDED",
        httpStatus: 409,
        safeMessage: "Permintaan ini sudah diputuskan.",
      }),
    );

    const result = await cancelFreeRequestAction({
      freeRequestId: FREE_REQUEST_ID,
    });

    expect(result).toMatchObject({
      ok: false,
      error: { code: "ALREADY_DECIDED" },
    });
    expect(actionMocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("rejects requester cancellation when the strict schema receives injected fields", async () => {
    actionMocks.getSession.mockResolvedValue({
      user: { id: REQUESTER_USER_ID },
    });
    actionMocks.findUserRole.mockResolvedValue({ role: "peminta" });

    const result = await cancelFreeRequestAction({
      freeRequestId: FREE_REQUEST_ID,
      requesterUserId: "attacker",
    } as never);

    expect(result).toMatchObject({
      ok: false,
      error: { code: "VALIDATION_ERROR" },
    });
    expect(actionMocks.cancelFreeRequest).not.toHaveBeenCalled();
    expect(actionMocks.revalidatePath).not.toHaveBeenCalled();
  });

  it.each(["pemasok", "admin"] as const)(
    "blocks the %s role from requester cancellation",
    async (role) => {
      actionMocks.findUserRole.mockResolvedValue({ role });

      const result = await cancelFreeRequestAction({
        freeRequestId: FREE_REQUEST_ID,
      });

      expect(result).toMatchObject({
        ok: false,
        error: { code: "FORBIDDEN" },
      });
      expect(actionMocks.cancelFreeRequest).not.toHaveBeenCalled();
      expect(actionMocks.revalidatePath).not.toHaveBeenCalled();
    },
  );

  it("rejects requester cancellation without a valid session", async () => {
    actionMocks.getSession.mockResolvedValue(null);

    const result = await cancelFreeRequestAction({
      freeRequestId: FREE_REQUEST_ID,
    });

    expect(result).toMatchObject({
      ok: false,
      error: { code: "UNAUTHENTICATED" },
    });
    expect(actionMocks.findUserRole).not.toHaveBeenCalled();
    expect(actionMocks.cancelFreeRequest).not.toHaveBeenCalled();
  });

  it("rejects requester cancellation from an untrusted Origin", async () => {
    actionMocks.getHeaders.mockResolvedValue(
      new Headers({ origin: "https://untrusted.example" }),
    );

    const result = await cancelFreeRequestAction({
      freeRequestId: FREE_REQUEST_ID,
    });

    expect(result).toMatchObject({
      ok: false,
      error: { code: "INVALID_ORIGIN" },
    });
    expect(actionMocks.getSession).not.toHaveBeenCalled();
    expect(actionMocks.cancelFreeRequest).not.toHaveBeenCalled();
  });

  it("masks unexpected service errors and skips cache revalidation", async () => {
    actionMocks.approveFreeRequest.mockRejectedValue(
      new Error("SELECT * FROM private_supplier_table"),
    );

    const result = await approveFreeRequestAction({
      freeRequestId: FREE_REQUEST_ID,
    });

    expect(result).toEqual({
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "Terjadi kesalahan pada server. Silakan coba lagi.",
      },
    });
    expect(JSON.stringify(result)).not.toContain("private_supplier_table");
    expect(actionMocks.revalidatePath).not.toHaveBeenCalled();
  });
});
