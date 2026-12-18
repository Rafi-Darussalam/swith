import { describe, expect, it } from "vitest";

import { buildBreadcrumbs, isNavItemActive, navGroups } from "./app-shared";

describe("navGroups", () => {
  it("keeps the dashboard in Overview and admin operations in Management", () => {
    expect(navGroups.map((group) => group.label)).toEqual([
      "Overview",
      "Management",
    ]);
    expect(navGroups[0].items.map((item) => item.title)).toEqual(["Dashboard"]);
    expect(navGroups[1].items.map((item) => item.title)).toEqual([
      "Antrean Verifikasi",
      "Laporan Sengketa",
    ]);
  });
});

describe("isNavItemActive", () => {
  it("matches the dashboard only on the exact admin root", () => {
    expect(isNavItemActive("/admin", "/admin")).toBe(true);
    expect(isNavItemActive("/admin/verifications", "/admin")).toBe(false);
  });

  it("matches a section on its own path and nested detail paths", () => {
    expect(
      isNavItemActive("/admin/verifications", "/admin/verifications"),
    ).toBe(true);
    expect(
      isNavItemActive("/admin/verifications/abc", "/admin/verifications"),
    ).toBe(true);
    expect(
      isNavItemActive("/admin/verificationsx", "/admin/verifications"),
    ).toBe(false);
  });
});

describe("buildBreadcrumbs", () => {
  it("shows the dashboard on the admin root", () => {
    expect(buildBreadcrumbs("/admin")).toEqual([
      { title: "Dashboard", path: null },
    ]);
  });

  it("links back to the section from a detail page", () => {
    expect(buildBreadcrumbs("/admin/verifications/abc")).toEqual([
      { title: "Antrean Verifikasi", path: "/admin/verifications" },
      { title: "Detail", path: null },
    ]);
    expect(buildBreadcrumbs("/admin/disputes")).toEqual([
      { title: "Laporan Sengketa", path: null },
    ]);
    expect(buildBreadcrumbs("/admin/disputes/xyz")).toEqual([
      { title: "Laporan Sengketa", path: "/admin/disputes" },
      { title: "Detail", path: null },
    ]);
  });
});
