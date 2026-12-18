import { describe, expect, it } from "vitest";

import {
  getSupabaseProjectUrl,
  getSupabaseServiceRoleKey,
  getSupabaseStorageConfig,
} from "./supabase-storage-config";

describe("Supabase storage configuration", () => {
  it("reads and normalizes canonical environment variables", () => {
    expect(
      getSupabaseStorageConfig({
        SUPABASE_URL: " https://example.supabase.co/ ",
        SUPABASE_SERVICE_ROLE_KEY: " service-role-key ",
      }),
    ).toEqual({
      url: "https://example.supabase.co",
      serviceRoleKey: "service-role-key",
    });
  });

  it("supports the legacy verification storage variables", () => {
    expect(
      getSupabaseStorageConfig({
        STORAGE_URL: "https://legacy.supabase.co",
        STORAGE_SERVICE_KEY: "legacy-service-key",
      }),
    ).toEqual({
      url: "https://legacy.supabase.co",
      serviceRoleKey: "legacy-service-key",
    });
  });

  it("prefers canonical values when both naming conventions exist", () => {
    expect(
      getSupabaseStorageConfig({
        SUPABASE_URL: "https://canonical.supabase.co",
        SUPABASE_SERVICE_ROLE_KEY: "canonical-key",
        STORAGE_URL: "https://legacy.supabase.co",
        STORAGE_SERVICE_KEY: "legacy-key",
      }),
    ).toEqual({
      url: "https://canonical.supabase.co",
      serviceRoleKey: "canonical-key",
    });
  });

  it("rejects invalid URLs and incomplete credentials", () => {
    expect(
      getSupabaseProjectUrl({ SUPABASE_URL: "file:///tmp/project" }),
    ).toBeNull();
    expect(
      getSupabaseServiceRoleKey({ SUPABASE_SERVICE_ROLE_KEY: "  " }),
    ).toBeNull();
    expect(
      getSupabaseStorageConfig({ SUPABASE_URL: "https://example.supabase.co" }),
    ).toBeNull();
  });
});
