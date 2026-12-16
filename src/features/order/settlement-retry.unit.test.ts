import { afterEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.DATABASE_URL ??= "postgresql://dummy:dummy@localhost:5432/dummy";
});

import { verifyInternalCronSecret } from "./settlement-retry";

describe("verifyInternalCronSecret", () => {
  const originalSecret = process.env.CRON_SECRET;

  afterEach(() => {
    process.env.CRON_SECRET = originalSecret;
  });

  it("fails closed when CRON_SECRET is not set", () => {
    delete process.env.CRON_SECRET;

    expect(verifyInternalCronSecret("any-secret")).toBe(false);
  });

  it("returns true for matching X-Cron-Secret and false otherwise", () => {
    process.env.CRON_SECRET = "internal-cron-secret";

    expect(verifyInternalCronSecret("internal-cron-secret")).toBe(true);
    expect(verifyInternalCronSecret("wrong-secret")).toBe(false);
    expect(verifyInternalCronSecret("")).toBe(false);
    expect(verifyInternalCronSecret(null)).toBe(false);
  });
});
