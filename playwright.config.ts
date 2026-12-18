import { existsSync } from "node:fs";

import { defineConfig, devices } from "@playwright/test";

const isCI = process.env.CI !== undefined && process.env.CI !== "";
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
const hasProductionBuild = existsSync(".next/BUILD_ID");
const serverCommand = hasProductionBuild
  ? "pnpm exec next start --hostname localhost --port 3000"
  : "pnpm build && pnpm exec next start --hostname localhost --port 3000";

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.test.ts",
  fullyParallel: false,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  workers: 1,
  reporter: isCI ? "html" : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH !== undefined
      ? {
          launchOptions: {
            executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
          },
        }
      : {}),
  },
  webServer:
    process.env.PLAYWRIGHT_BASE_URL !== undefined
      ? undefined
      : {
          command: serverCommand,
          url: "http://localhost:3000/login",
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
              process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
            APP_URL: process.env.APP_URL ?? "http://localhost:3000",
            PAYMENT_ADAPTER: process.env.PAYMENT_ADAPTER ?? "sandbox",
            XENDIT_WEBHOOK_TOKEN_PAYMENT:
              process.env.XENDIT_WEBHOOK_TOKEN_PAYMENT ??
              "ci-only-webhook-secret-not-for-production",
            CRON_SECRET:
              process.env.CRON_SECRET ??
              "ci-only-cron-secret-not-for-production",
          },
        },
  projects: [
    {
      name: "chromium-desktop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 720 },
      },
    },
    {
      name: "chromium-mobile",
      use: {
        ...devices["Pixel 5"],
        viewport: { width: 390, height: 844 },
      },
    },
  ],
});
