import { existsSync } from "node:fs";

import { defineConfig, devices } from "@playwright/test";

const isCI = process.env.CI !== undefined && process.env.CI !== "";
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000";
const hasProductionBuild = existsSync(".next/BUILD_ID");
const serverCommand = hasProductionBuild
  ? "pnpm exec next start --hostname 127.0.0.1 --port 3000"
  : "pnpm build && pnpm exec next start --hostname 127.0.0.1 --port 3000";

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.test.ts",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 1 : undefined,
  reporter: isCI ? "html" : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  webServer:
    process.env.PLAYWRIGHT_BASE_URL !== undefined
      ? undefined
      : {
          command: serverCommand,
          url: "http://127.0.0.1:3000/login",
          reuseExistingServer: !isCI,
          timeout: 300_000,
          env: {
            ...process.env,
            DATABASE_URL:
              process.env.DATABASE_URL ??
              "postgresql://ci:ci@localhost:5432/swith_e2e",
            BETTER_AUTH_SECRET:
              process.env.BETTER_AUTH_SECRET ??
              "ci-only-placeholder-secret-not-for-production",
            BETTER_AUTH_URL:
              process.env.BETTER_AUTH_URL ?? "http://127.0.0.1:3000",
            APP_URL: process.env.APP_URL ?? "http://127.0.0.1:3000",
            PAYMENT_WEBHOOK_SECRET:
              process.env.PAYMENT_WEBHOOK_SECRET ??
              "ci-only-webhook-secret-not-for-production",
            CRON_SECRET:
              process.env.CRON_SECRET ??
              "ci-only-cron-secret-not-for-production",
          },
        },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "firefox",
      use: { ...devices["Desktop Firefox"] },
    },
    {
      name: "webkit",
      use: { ...devices["Desktop Safari"] },
    },
  ],
});
