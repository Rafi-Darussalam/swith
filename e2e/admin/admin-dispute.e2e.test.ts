import { expect, test } from "@playwright/test";

import { createAdminE2EFixture, loginAsAdmin } from "./fixtures";
import type { AdminE2EFixture } from "./fixtures";

test.describe("Admin dispute decisions", () => {
  let fixture: AdminE2EFixture;

  test.beforeAll(async () => {
    fixture = await createAdminE2EFixture("disp");
  });

  test.afterAll(async () => {
    await fixture.cleanup();
  });

  test("executes payout decision and refund decision on open disputes", async ({
    page,
  }) => {
    await loginAsAdmin(page, fixture);

    await page.goto(`/admin/disputes/${fixture.payoutDispute.id}`);
    await expect(
      page.getByRole("heading", { name: fixture.payoutDispute.orderCode }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Lepas dana ke Pemasok" }).click();
    await page
      .getByLabel(/Catatan keputusan/u)
      .fill("Bukti serah terima barang lengkap.");
    await page.getByRole("button", { name: "Ya, lepas ke Pemasok" }).click();

    await expect(page.getByText("Sengketa sudah diputuskan")).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText("Pelepasan disetujui").first()).toBeVisible();
    await expect(page.getByText("Simulasi sandbox").first()).toBeVisible();

    await page.goto(`/admin/disputes/${fixture.refundDispute.id}`);
    await expect(
      page.getByRole("heading", { name: fixture.refundDispute.orderCode }),
    ).toBeVisible();

    await page
      .getByRole("button", { name: "Kembalikan dana ke Peminta" })
      .click();
    await page
      .getByLabel(/Catatan keputusan/u)
      .fill("Barang rusak diverifikasi.");
    await page
      .getByRole("button", { name: "Ya, kembalikan ke Peminta" })
      .click();

    await expect(page.getByText("Sengketa sudah diputuskan")).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText("Refund disetujui").first()).toBeVisible();
  });
});
