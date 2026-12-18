import { describe, expect, it } from "vitest";

import { resolveSafeAdminCallbackPath } from "./admin-session";

describe("resolveSafeAdminCallbackPath", () => {
  it("preserves valid internal admin detail paths", () => {
    expect(
      resolveSafeAdminCallbackPath(
        "/admin/disputes/0193d801-1122-7a00-8899-aabbccddeeff",
        "/admin",
      ),
    ).toBe("/admin/disputes/0193d801-1122-7a00-8899-aabbccddeeff");

    expect(
      resolveSafeAdminCallbackPath("/admin/verifications/abc-123", "/admin"),
    ).toBe("/admin/verifications/abc-123");
  });

  it("rejects external, protocol-relative, or non-admin callback URLs", () => {
    expect(
      resolveSafeAdminCallbackPath("https://evil.example/admin", "/admin"),
    ).toBe("/admin");
    expect(resolveSafeAdminCallbackPath("//evil.example/admin", "/admin")).toBe(
      "/admin",
    );
    expect(resolveSafeAdminCallbackPath("/profile", "/admin")).toBe("/admin");
    expect(resolveSafeAdminCallbackPath(null, "/admin/disputes")).toBe(
      "/admin/disputes",
    );
  });
});
