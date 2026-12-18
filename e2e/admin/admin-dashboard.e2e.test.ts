import { expect, test } from "@playwright/test";

import { createAdminE2EFixture, loginAsAdmin } from "./fixtures";
import type { AdminE2EFixture } from "./fixtures";

test.describe("Admin dashboard", () => {
  let fixture: AdminE2EFixture;

  test.beforeAll(async () => {
    fixture = await createAdminE2EFixture("dash");
  });

  test.afterAll(async () => {
    await fixture.cleanup();
  });

  test("displays operational metrics and navigates to settlements needing action", async ({
    page,
  }) => {
    await loginAsAdmin(page, fixture);

    await expect(
      page.getByRole("heading", { name: "Dashboard" }),
    ).toBeVisible();
    await expect(page.getByText("Menunggu verifikasi")).toBeVisible();
    await expect(page.getByText("Pemasok terverifikasi")).toBeVisible();
    await expect(page.getByText("Sengketa terbuka")).toBeVisible();
    await expect(
      page.getByText("Settlement perlu tindak lanjut"),
    ).toBeVisible();

    await page
      .getByRole("link", { name: /Tindak lanjuti settlement/u })
      .click();
    await expect(page).toHaveURL(/\/admin\/disputes\?filter=needs_action/u);
    await expect(
      page.getByText(fixture.failedSettlementDispute.orderCode),
    ).toBeVisible();
  });
});
