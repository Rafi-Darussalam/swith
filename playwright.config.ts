import { defineConfig, devices } from "@playwright/test";

const isCI = process.env.CI !== undefined && process.env.CI !== "";
const e2ePort = process.env.E2E_PORT ?? "3005";
const e2eBaseUrl = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${e2ePort}`;
const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ??
  "postgresql://postgres:postgres@localhost:5432/swith_test?schema=public";

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.test.ts",
  fullyParallel: false,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: 1,
  reporter: "html",
  use: {
    baseURL: e2eBaseUrl,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: `pnpm exec next start --port ${e2ePort} --hostname 127.0.0.1`,
    url: `${e2eBaseUrl}/login`,
    reuseExistingServer: false,
    timeout: 60_000,
    stdout: "pipe",
    stderr: "pipe",
    env: {
      ...process.env,
      NODE_ENV: "test",
      DATABASE_URL: testDatabaseUrl,
      DIRECT_URL: testDatabaseUrl,
      TEST_DATABASE_URL: testDatabaseUrl,
      PAYMENT_ADAPTER: "mock",
      APP_URL: e2eBaseUrl,
      BETTER_AUTH_URL: e2eBaseUrl,
      TRUSTED_ORIGINS: e2eBaseUrl,
      BETTER_AUTH_SECRET:
        process.env.BETTER_AUTH_SECRET ??
        "e2e-test-secret-key-with-at-least-32-characters",
    },
  },
  projects: [
    {
      name: "chromium-desktop",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "chromium-mobile",
      use: { ...devices["Pixel 5"] },
    },
  ],
});
