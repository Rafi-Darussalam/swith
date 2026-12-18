import { expect, test } from "@playwright/test";

import { createAdminE2EFixture, loginAsAdmin } from "./fixtures";
import type { AdminE2EFixture } from "./fixtures";

test.describe("Admin supplier verification queue", () => {
  let fixture: AdminE2EFixture;

  test.beforeAll(async () => {
    fixture = await createAdminE2EFixture("ver");
  });

  test.afterAll(async () => {
    await fixture.cleanup();
  });

  test("approves one supplier submission and rejects another with a reason", async ({
    page,
  }) => {
    await loginAsAdmin(page, fixture);

    await page.goto("/admin/verifications");
    await expect(
      page.getByRole("heading", { name: "Antrean Verifikasi" }),
    ).toBeVisible();
    await expect(page.getByText(fixture.supplierA.businessName)).toBeVisible();

    await page.goto(`/admin/verifications/${fixture.supplierA.submissionId}`);
    await page.getByRole("button", { name: "Setujui" }).click();
    await page.getByRole("button", { name: "Ya, setujui" }).click();
    await expect(page).toHaveURL(/\/admin\/verifications$/u, {
      timeout: 15_000,
    });

    await page.goto(`/admin/verifications/${fixture.supplierA.submissionId}`);
    await expect(page.getByRole("button", { name: "Setujui" })).toBeHidden();

    await page.goto(`/admin/verifications/${fixture.supplierB.submissionId}`);
    await page.getByRole("button", { name: "Tolak" }).click();
    await page
      .getByLabel(/Alasan penolakan/u)
      .fill("Dokumen identitas usaha kurang jelas dan perlu diunggah ulang.");
    await page.getByRole("button", { name: "Tolak pengajuan" }).click();
    await expect(page).toHaveURL(/\/admin\/verifications$/u, {
      timeout: 15_000,
    });

    await page.goto(`/admin/verifications/${fixture.supplierB.submissionId}`);
    await expect(page.getByRole("button", { name: "Tolak" })).toBeHidden();
  });
});
