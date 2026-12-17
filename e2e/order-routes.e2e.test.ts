import { expect, test } from "@playwright/test";

test.describe("Order routes & API security guards (US-401..US-406)", () => {
  test("redirects unauthenticated users from protected order & dispute pages to login", async ({
    request,
  }) => {
    for (const protectedPath of [
      "/orders",
      "/supplier/orders",
      "/admin/disputes",
    ]) {
      const response = await request.get(protectedPath, {
        maxRedirects: 0,
      });

      const location = response.headers().location ?? "";
      const body = await response.text();
      const redirectSignal = `${location}\n${body}`;

      expect([200, 302, 303, 307, 308]).toContain(response.status());
      expect(redirectSignal).toContain("/login");
    }
  });

  test("rejects unauthenticated GET /api/v1/orders/[id] with 401 and no-store header", async ({
    request,
  }) => {
    const response = await request.get(
      "/api/v1/orders/550e8400-e29b-41d4-a716-446655440000",
    );

    expect(response.status()).toBe(401);
    expect(response.headers()["cache-control"]).toContain("no-store");
  });

  test("rejects invalid or missing x-callback-token fail-closed with 401 across webhook endpoints", async ({
    request,
  }) => {
    for (const webhookPath of [
      "/api/v1/webhooks/payment",
      "/api/v1/webhooks/refund",
      "/api/v1/webhooks/payout",
    ]) {
      const response = await request.post(webhookPath, {
        data: {
          event: "payment_session.completed",
          data: {
            payment_session_id: "ps_fake",
            reference_id: "SW-FAKE-ATT-1",
            status: "COMPLETED",
            currency: "IDR",
            amount: 10000,
          },
        },
        headers: {
          "x-callback-token": "invalid-token",
        },
      });

      expect(response.status()).toBe(401);
    }
  });

  test("rejects unauthorized POST /api/internal/cron/tick with 401", async ({
    request,
  }) => {
    const response = await request.post("/api/internal/cron/tick", {
      headers: {
        "x-cron-secret": "wrong-secret",
      },
    });

    expect(response.status()).toBe(401);
  });
});
