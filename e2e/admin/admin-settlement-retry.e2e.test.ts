import { expect, test } from "@playwright/test";

import { createAdminE2EFixture, loginAsAdmin } from "./fixtures";
import type { AdminE2EFixture } from "./fixtures";

test.describe("Admin failed settlement retry", () => {
  let fixture: AdminE2EFixture;

  test.beforeAll(async () => {
    fixture = await createAdminE2EFixture("retry");
  });

  test.afterAll(async () => {
    await fixture.cleanup();
  });

  test("identifies failed settlement and retries it successfully", async ({
    page,
  }) => {
    await loginAsAdmin(page, fixture);

    await page.goto("/admin/disputes?filter=needs_action");
    await expect(
      page.getByText(fixture.failedSettlementDispute.orderCode),
    ).toBeVisible();

    await page.goto(`/admin/disputes/${fixture.failedSettlementDispute.id}`);
    await expect(page.getByText("PROVIDER_SETTLEMENT_FAILED")).toBeVisible();

    const retryButton = page.getByRole("button", { name: "Retry settlement" });

    await expect(retryButton).toBeVisible();
    await retryButton.click();
    await page.getByRole("button", { name: "Ya, jalankan ulang" }).click();

    await expect(page.getByText("Berhasil").first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText("Dikembalikan")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Retry settlement" }),
    ).toBeHidden();
  });
});
