import { expect, test } from "@playwright/test";

test("admin dashboard redirects unauthenticated visitors to login", async ({ page }) => {
  await page.goto("/admin");

  await expect(page).toHaveURL(/\/login\?callbackUrl=/);
});
