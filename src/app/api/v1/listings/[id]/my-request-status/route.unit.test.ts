import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  findUser: vi.fn(),
  findListing: vi.fn(),
  findRequest: vi.fn(),
  reconcileExpiry: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  auth: { api: { getSession: mocks.getSession } },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: mocks.findUser },
    listing: { findFirst: mocks.findListing },
    freeRequest: { findFirst: mocks.findRequest },
  },
}));

vi.mock("@/modules/free-request/free-request-prisma-adapter", () => ({
  reconcileRequesterFreeRequestExpiry: mocks.reconcileExpiry,
}));

import { GET } from "./route";

const REQUESTER_ID = "0193d801-1122-7a00-8899-aabbccddeeff";
const LISTING_ID = "0193d802-1122-7a00-8899-aabbccddeeff";
const REQUEST_ID = "0193d803-1122-7a00-8899-aabbccddeeff";

const createRequest = () =>
  new NextRequest(
    "http://localhost:3000/api/v1/listings/" +
      LISTING_ID +
      "/my-request-status",
  );

const createContext = (id = LISTING_ID) => ({
  params: Promise.resolve({ id }),
});

describe("GET /api/v1/listings/[id]/my-request-status", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSession.mockResolvedValue({ user: { id: REQUESTER_ID } });
    mocks.findUser.mockResolvedValue({ role: "peminta" });
    mocks.findListing.mockResolvedValue({ id: LISTING_ID });
    mocks.findRequest.mockResolvedValue({
      id: REQUEST_ID,
      quantity: 3,
      status: "pending",
      cancelledAt: null,
    });
    mocks.reconcileExpiry.mockResolvedValue(undefined);
  });

  it("returns 401 without a session and never reads requester data", async () => {
    mocks.getSession.mockResolvedValueOnce(null);

    const response = await GET(createRequest(), createContext());

    expect(response.status).toBe(401);
    expect(response.headers.get("Cache-Control")).toBe("no-store, private");
    expect(mocks.findUser).not.toHaveBeenCalled();
    expect(mocks.findRequest).not.toHaveBeenCalled();
  });

  it("returns the current request status after reconciling expiry", async () => {
    const response = await GET(createRequest(), createContext());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store, private");
    expect(mocks.reconcileExpiry).toHaveBeenCalledWith(
      REQUESTER_ID,
      expect.any(Date),
    );
    expect(mocks.findRequest).toHaveBeenCalledWith({
      where: { listingId: LISTING_ID, requesterUserId: REQUESTER_ID },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        quantity: true,
        status: true,
        cancelledAt: true,
      },
    });
    expect(body.data).toEqual({
      hasActiveRequest: true,
      requestId: REQUEST_ID,
      status: "pending",
      requestedQuantity: 3,
      cooldownEndsAt: null,
    });
  });

  it("rejects non-requester roles", async () => {
    mocks.findUser.mockResolvedValueOnce({ role: "pemasok" });

    const response = await GET(createRequest(), createContext());

    expect(response.status).toBe(403);
    expect(mocks.reconcileExpiry).not.toHaveBeenCalled();
    expect(mocks.findRequest).not.toHaveBeenCalled();
  });

  it("returns 404 when the listing is not active or is not free", async () => {
    mocks.findListing.mockResolvedValueOnce(null);

    const response = await GET(createRequest(), createContext());

    expect(response.status).toBe(404);
    expect(mocks.reconcileExpiry).not.toHaveBeenCalled();
  });

  it("rejects malformed listing IDs", async () => {
    const response = await GET(createRequest(), createContext("bad-id"));

    expect(response.status).toBe(400);
    expect(mocks.findListing).not.toHaveBeenCalled();
  });
});
