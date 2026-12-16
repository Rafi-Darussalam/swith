import { expect, test } from "@playwright/test";

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";

test.describe("Order routes & API security guards (US-401..US-406)", () => {
  test("redirects unauthenticated users from protected order & dispute pages to login", async ({
    request,
  }) => {
    for (const protectedPath of [
      "/orders",
      "/supplier/orders",
      "/admin/disputes",
    ]) {
      const response = await request.get(`${BASE_URL}${protectedPath}`, {
        maxRedirects: 0,
      });

      const status = response.status();

      if (status >= 300 && status < 400) {
        expect(response.headers().location).toMatch(/\/login/u);
      } else {
        // Next.js Partial Prerendering streams redirects in the HTML flight payload.
        expect(status).toBe(200);
        const body = await response.text();

        expect(body).toContain("NEXT_REDIRECT");
        expect(body).toContain("/login");
      }
    }
  });

  test("rejects unauthenticated GET /api/v1/orders/[id] with 401 and no-store header", async ({
    request,
  }) => {
    const response = await request.get(
      `${BASE_URL}/api/v1/orders/550e8400-e29b-41d4-a716-446655440000`,
    );

    expect(response.status()).toBe(401);
    expect(response.headers()["cache-control"]).toContain("no-store");
  });

  test("rejects invalid webhook signature fail-closed with 401", async ({
    request,
  }) => {
    const response = await request.post(`${BASE_URL}/api/v1/webhooks/payment`, {
      data: {
        eventId: "evt_e2e_invalid",
        eventType: "payment.succeeded",
        orderId: "550e8400-e29b-41d4-a716-446655440000",
        providerReferenceId: "sbx_fake",
        amount: 10000,
      },
      headers: {
        "x-webhook-signature": "invalid-signature",
      },
    });

    expect(response.status()).toBe(401);
  });

  test("rejects unauthorized POST /api/internal/cron/tick with 401", async ({
    request,
  }) => {
    const response = await request.post(`${BASE_URL}/api/internal/cron/tick`, {
      headers: {
        "x-cron-secret": "wrong-secret",
      },
    });

    expect(response.status()).toBe(401);
  });
});
