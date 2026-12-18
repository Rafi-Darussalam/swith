import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";

import {
  cleanupE4World,
  disconnectE2eDb,
  type E4SeedWorld,
  loginAsAccount,
  seedE4World,
  seedPaginationOrdersForSupplier,
  sendSignedPaymentWebhook,
  updateListingPriceInDb,
} from "./helpers/e4-db-fixture";

test.describe.serial("E4 Paid Order Frontend Journeys (US-401..US-404)", () => {
  let world: E4SeedWorld;

  test.beforeAll(async () => {
    const runTag = randomUUID().slice(0, 8);

    world = await seedE4World(runTag);
  });

  test.afterAll(async () => {
    if (world !== undefined) {
      await cleanupE4World(world);
    }

    await disconnectE2eDb();
  });

  test("US-401: validates quantity bounds and redirects incomplete requester to /profile", async ({
    page,
  }) => {
    await loginAsAccount(page, world.incompleteRequester);
    await page.goto(`/listings/${world.primaryListingId}`);

    const quantityInput = page.getByLabel("Jumlah", { exact: true });
    const orderButton = page.getByRole("button", {
      name: "Pesan",
      exact: true,
    });

    await quantityInput.fill("0");
    await orderButton.click();
    await expect(page.getByText("Jumlah minimal 1.", { exact: true })).toBeVisible();

    await quantityInput.fill("99");
    await orderButton.click();
    await expect(
      page.getByText("Jumlah melebihi stok yang tersedia.", { exact: true }),
    ).toBeVisible();

    await quantityInput.fill("2");
    await orderButton.click();
    await page.waitForURL("**/profile");
    await expect(page).toHaveURL(/\/profile$/u);
  });

  test("US-401: handles PRICE_CHANGED without auto-resubmitting and lets user confirm updated price", async ({
    page,
  }) => {
    await loginAsAccount(page, world.completeRequester);
    await page.goto(`/listings/${world.priceChangeListingId}`);

    const quantityInput = page.getByLabel("Jumlah", { exact: true });
    const orderButton = page.getByRole("button", {
      name: "Pesan",
      exact: true,
    });

    await quantityInput.fill("2");
    await updateListingPriceInDb(world.priceChangeListingId, 12000);
    await orderButton.click();

    await expect(page.getByText("Harga berubah", { exact: true })).toBeVisible();
    await expect(
      page.getByText("Harga barang telah diperbarui", { exact: false }),
    ).toBeVisible();
    await expect(page).toHaveURL(
      new RegExp(`/listings/${world.priceChangeListingId}import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";

import {
  cleanupE4World,
  disconnectE2eDb,
  type E4SeedWorld,
  loginAsAccount,
  seedE4World,
  seedPaginationOrdersForSupplier,
  sendSignedPaymentWebhook,
  updateListingPriceInDb,
} from "./helpers/e4-db-fixture";

test.describe.serial("E4 Paid Order Frontend Journeys (US-401..US-404)", () => {
  let world: E4SeedWorld;

  test.beforeAll(async () => {
    const runTag = randomUUID().slice(0, 8);

    world = await seedE4World(runTag);
  });

  test.afterAll(async () => {
    if (world !== undefined) {
      await cleanupE4World(world);
    }

    await disconnectE2eDb();
  });

  test("US-401: validates quantity bounds and redirects incomplete requester to /profile", async ({
    page,
  }) => {
    await loginAsAccount(page, world.incompleteRequester);
    await page.goto(`/listings/${world.primaryListingId}`);

    const quantityInput = page.getByLabel("Jumlah", { exact: true });
    const orderButton = page.getByRole("button", {
      name: "Pesan",
      exact: true,
    });

    await quantityInput.fill("0");
    await orderButton.click();
    await expect(page.getByText("Jumlah minimal 1.", { exact: true })).toBeVisible();

    await quantityInput.fill("99");
    await orderButton.click();
    await expect(
      page.getByText("Jumlah melebihi stok yang tersedia.", { exact: true }),
    ).toBeVisible();

    await quantityInput.fill("2");
    await orderButton.click();
    await page.waitForURL("**/profile");
    await expect(page).toHaveURL(/\/profile$/u);
  });

, "u"),
    );

    await page.getByRole("button", { name: "Gunakan harga terbaru" }).click();
    await expect(
      page.getByText("Harga berubah", { exact: true }),
    ).toHaveCount(0);

    // The changed price is accepted only after the requester explicitly submits again.
    await orderButton.click();
    await page.waitForURL(/\/orders\/[0-9a-f-]+$/u);
    await expect(page.getByText("Menunggu pembayaran").first()).toBeVisible();

    await page.getByRole("button", { name: "Batalkan Pesanan" }).click();
    await expect(page.getByText("Pesanan dibatalkan").first()).toBeVisible();
  });

  test("US-402 & US-403 & US-404: completes full paid order lifecycle across requester and supplier", async ({
    page,
    request,
  }) => {
    // 1. Requester creates order on primary listing
    await loginAsAccount(page, world.completeRequester);
    await page.goto(`/listings/${world.primaryListingId}`);

    const hasNoOverflowListing = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );

    expect(hasNoOverflowListing).toBe(true);

    await page.getByLabel("Jumlah", { exact: true }).fill("3");
    await page.getByRole("button", { name: "Pesan", exact: true }).click();

    await page.waitForURL(/\/orders\/[0-9a-f-]+$/u);
    const orderUrl = new URL(page.url());
    const orderId = orderUrl.pathname.split("/orders/")[1];

    // 2. Verify ?payment=return does NOT spoof paid status
    await page.goto(`/orders/${orderId}?payment=return`);
    await expect(page.getByText("Menunggu pembayaran").first()).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Hubungi via WhatsApp" }),
    ).toBeHidden();

    // 3. Initiate payment -> redirects to sandbox checkout
    await page.getByRole("button", { name: "Bayar Sekarang" }).click();
    await page.waitForURL(
      new RegExp(`/orders/${orderId}/sandbox-checkout`, "u"),
    );
    await expect(
      page.getByRole("heading", { name: "Simulasi Hosted Checkout" }),
    ).toBeVisible();

    // 4. Complete sandbox payment (or signed webhook) -> verifies backend state
    await page
      .getByRole("button", { name: "Selesaikan Pembayaran (Sandbox)" })
      .click();
    await page.waitForURL(
      new RegExp(`/orders/${orderId}\\?payment=return`, "u"),
    );

    await expect(
      page.getByText("Pembayaran berhasil · Escrow aktif"),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Hubungi via WhatsApp" }),
    ).toBeVisible();

    // Reload keeps verified backend state
    await page.reload();
    await expect(
      page.getByText("Pembayaran berhasil · Escrow aktif"),
    ).toBeVisible();

    const hasNoOverflowOrderDetail = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );

    expect(hasNoOverflowOrderDetail).toBe(true);

    // 5. Requester opens /orders list -> real data rendered, no dummy items
    await page.goto("/orders");
    await expect(page.getByText("CV Tekstil Jaya Mandiri")).toBeHidden();
    await expect(
      page.getByText(`Kain Katun Surplus ${world.runTag}`).first(),
    ).toBeVisible();

    const hasNoOverflowOrdersList = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );

    expect(hasNoOverflowOrdersList).toBe(true);

    // 6. Supplier logs in -> views /supplier/orders and /orders/[id]
    await loginAsAccount(page, world.verifiedSupplier);
    await page.goto("/supplier/orders");

    await expect(
      page.getByRole("heading", { name: "Pesanan Masuk" }),
    ).toBeVisible();
    await expect(
      page.getByText(`Kain Katun Surplus ${world.runTag}`).first(),
    ).toBeVisible();
    await expect(page.getByText(`Palet Kayu ${world.runTag}`)).toBeHidden();

    const hasNoOverflowSupplierOrders = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );

    expect(hasNoOverflowSupplierOrders).toBe(true);

    await page.goto(`/orders/${orderId}`);
    await expect(
      page.getByRole("link", { name: "Hubungi via WhatsApp" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Konfirmasi Barang Diterima" }),
    ).toBeHidden();

    // 7. Requester confirms receipt via dialog (US-403)
    await loginAsAccount(page, world.completeRequester);
    await page.goto(`/orders/${orderId}`);

    await page
      .getByRole("button", { name: "Konfirmasi Barang Diterima" })
      .click();
    const receiptDialog = page.getByRole("dialog");

    await expect(receiptDialog).toBeVisible();
    await receiptDialog.getByRole("button", { name: "Batalkan" }).click();
    await expect(receiptDialog).toBeHidden();

    await page
      .getByRole("button", { name: "Konfirmasi Barang Diterima" })
      .click();
    await expect(receiptDialog).toBeVisible();
    await receiptDialog
      .getByRole("button", { name: "Ya, Barang Sudah Diterima" })
      .click();

    await expect(page.getByText("Pesanan selesai").first()).toBeVisible();
    await expect(page.getByText("Dana dilepas").first()).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Konfirmasi Barang Diterima" }),
    ).toBeHidden();

    // 8. Also test signed payment.failed webhook path on a fresh pending order
    await page.goto(`/listings/${world.primaryListingId}`);
    await page.getByLabel("Jumlah", { exact: true }).fill("1");
    await page.getByRole("button", { name: "Pesan", exact: true }).click();
    await page.waitForURL(/\/orders\/[0-9a-f-]+$/u);

    const failedOrderId = page.url().split("/orders/")[1];

    await page.getByRole("button", { name: "Bayar Sekarang" }).click();
    await page.waitForURL(
      new RegExp(`/orders/${failedOrderId}/sandbox-checkout`, "u"),
    );

    await sendSignedPaymentWebhook(request, {
      orderId: failedOrderId,
      eventType: "payment.failed",
    });

    await page.goto(`/orders/${failedOrderId}?payment=return`);
    await expect(page.getByText("Pesanan dibatalkan").first()).toBeVisible();
  });

  test("US-404: enforces supplier role guard and paginates incoming orders via URL", async ({
    page,
  }) => {
    await seedPaginationOrdersForSupplier(world, 12);

    await loginAsAccount(page, world.completeRequester);
    await page.goto("/supplier/orders");
    await expect(page).toHaveURL(/\/$/u);

    await loginAsAccount(page, world.verifiedSupplier);
    await page.goto("/supplier/orders");

    await expect(page.getByText("Halaman 1 dari")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Sebelumnya" }),
    ).toBeDisabled();

    await page.getByRole("link", { name: "Berikutnya" }).click();
    await page.waitForURL(/\/supplier\/orders\?page=2/u);
    await expect(page.getByText("Halaman 2 dari")).toBeVisible();
  });
});
