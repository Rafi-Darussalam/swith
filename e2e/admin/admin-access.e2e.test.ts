import { expect, test } from "@playwright/test";

import { createAdminE2EFixture, loginViaForm } from "./fixtures";
import type { AdminE2EFixture } from "./fixtures";

test.describe("Admin access control & login callback", () => {
  let fixture: AdminE2EFixture;

  test.beforeAll(async () => {
    fixture = await createAdminE2EFixture("acc");
  });

  test.afterAll(async () => {
    await fixture.cleanup();
  });

  test("preserves admin detail callbackUrl when redirecting unauthenticated user to login", async ({
    page,
  }) => {
    const detailPath = `/admin/disputes/${fixture.payoutDispute.id}`;

    await page.goto(detailPath);
    await expect(page).toHaveURL(
      new RegExp(
        `/login\\?callbackUrl=${encodeURIComponent(detailPath)}$`,
        "u",
      ),
    );

    await loginViaForm(page, fixture.admin.email, fixture.admin.password);
    await expect(page).toHaveURL(new RegExp(`${detailPath}$`, "u"), {
      timeout: 20_000,
    });
    await expect(
      page.getByRole("heading", { name: fixture.payoutDispute.orderCode }),
    ).toBeVisible();
  });

  test("blocks non-admin user from accessing admin pages", async ({ page }) => {
    await page.goto("/login");
    await loginViaForm(page, fixture.nonAdmin.email, fixture.nonAdmin.password);
    await expect(page).not.toHaveURL(/\/login/u, { timeout: 20_000 });

    await page.goto("/admin");
    await expect(page).toHaveURL(/\/profile/u, { timeout: 15_000 });
  });
});
