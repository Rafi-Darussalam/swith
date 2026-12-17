import { afterEach, describe, expect, it, vi } from "vitest";

import {
  fetchCurrentUserMe,
  fetchOrderDetail,
} from "@/features/order/queries/fetchers";
import { ApiClientError } from "@/lib/api-client";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe("order query fetchers", () => {
  it("parses valid GET /api/v1/me response", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            id: "user-1",
            email: "peminta@example.com",
            name: "Peminta Satu",
            role: "peminta",
            verificationStatus: null,
            isProfileComplete: true,
            defaultRedirectPath: "/",
            redirectPath: "/",
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const me = await fetchCurrentUserMe();

    expect(me.role).toBe("peminta");
    expect(me.isProfileComplete).toBe(true);
  });

  it("throws ApiClientError on 401 from GET /api/v1/me", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: "UNAUTHENTICATED",
            message: "Silakan login terlebih dahulu.",
          },
        }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      ),
    );

    await expect(fetchCurrentUserMe()).rejects.toMatchObject({
      name: "ApiClientError",
      status: 401,
      code: "UNAUTHENTICATED",
    } satisfies Partial<ApiClientError>);
  });

  it("parses valid GET /api/v1/orders/[id] response", async () => {
    const orderId = "550e8400-e29b-41d4-a716-446655440000";

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            id: orderId,
            orderCode: "SW-20261217-ABCD",
            listingId: "660e8400-e29b-41d4-a716-446655440000",
            status: "paid",
            quantity: 3,
            unitPriceSnapshot: 20000,
            totalAmount: 60000,
            listingTitleSnapshot: "Kardus Bekas",
            listingUnitSnapshot: "pcs",
            requesterNameSnapshot: "Peminta Satu",
            requesterTypeSnapshot: "umkm",
            requesterRegencyNameSnapshot: "Kota Bandung",
            requesterDistrictNameSnapshot: "Coblong",
            supplierBusinessName: "PT Kemas",
            paymentExpiresAt: "2026-12-17T11:00:00.000Z",
            paidAt: "2026-12-17T10:15:00.000Z",
            autoConfirmAt: "2026-12-24T10:15:00.000Z",
            completedAt: null,
            cancelledAt: null,
            cancelReason: null,
            createdAt: "2026-12-17T10:00:00.000Z",
            counterpartyWhatsappUrl: "https://wa.me/6281234567890?text=Halo",
            settlement: null,
            dispute: null,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const detail = await fetchOrderDetail(orderId);

    expect(detail.id).toBe(orderId);
    expect(detail.status).toBe("paid");
    expect(detail.counterpartyWhatsappUrl).toContain("wa.me");
  });
});
