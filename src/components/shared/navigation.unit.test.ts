import { describe, expect, it } from "vitest";

import {
  getHeaderNavItems,
  getMobileDockItems,
  isActiveNavPath,
  isSupplierRole,
} from "./navigation";

describe("navigation helpers", () => {
  it("identifies supplier role accurately", () => {
    expect(isSupplierRole("pemasok")).toBe(true);
    expect(isSupplierRole("peminta")).toBe(false);
    expect(isSupplierRole("admin")).toBe(false);
    expect(isSupplierRole(undefined)).toBe(false);
    expect(isSupplierRole(null)).toBe(false);
  });

  it("returns supplier-specific header links for pemasok", () => {
    expect(getHeaderNavItems("pemasok")).toEqual([
      { href: "/listings", label: "Jelajah" },
      { href: "/supplier/listings", label: "Listing Saya" },
      { href: "/supplier/orders", label: "Pesanan Masuk" },
    ]);
  });

  it("returns default header links for requester and guest", () => {
    const expected = [
      { href: "/listings", label: "Jelajah" },
      { href: "/orders", label: "Pesanan" },
      { href: "/free-requests", label: "Permintaan" },
    ];

    expect(getHeaderNavItems("peminta")).toEqual(expected);
    expect(getHeaderNavItems(undefined)).toEqual(expected);
  });

  it("returns supplier-specific mobile dock items including create listing", () => {
    expect(getMobileDockItems("pemasok")).toEqual([
      { href: "/listings", label: "Jelajah", icon: "home" },
      { href: "/supplier/listings", label: "Listing Saya", icon: "package" },
      { href: "/supplier/listings/new", label: "Buat Listing", icon: "plus" },
      {
        href: "/supplier/orders",
        label: "Pesanan Masuk",
        icon: "shopping-bag",
      },
      { href: "/profile", label: "Profil", icon: "user" },
    ]);
  });

  it("returns default mobile dock items for non-supplier roles", () => {
    expect(getMobileDockItems("peminta")).toEqual([
      { href: "/listings", label: "Jelajah", icon: "home" },
      { href: "/orders", label: "Pesanan", icon: "shopping-bag" },
      { href: "/free-requests", label: "Permintaan", icon: "package" },
      { href: "/profile", label: "Profil", icon: "user" },
    ]);
  });

  it("distinguishes supplier listings route from create listing route", () => {
    expect(isActiveNavPath("/supplier/listings", "/supplier/listings")).toBe(
      true,
    );
    expect(
      isActiveNavPath("/supplier/listings/abc-123/edit", "/supplier/listings"),
    ).toBe(true);
    expect(
      isActiveNavPath("/supplier/listings/new", "/supplier/listings"),
    ).toBe(false);
    expect(
      isActiveNavPath("/supplier/listings/new", "/supplier/listings/new"),
    ).toBe(true);
  });

  it("matches root and nested paths safely", () => {
    expect(isActiveNavPath("/", "/")).toBe(true);
    expect(isActiveNavPath("/supplier/orders", "/")).toBe(false);
    expect(isActiveNavPath("/supplier/orders", "/supplier/orders")).toBe(true);
    expect(isActiveNavPath("/orders/123", "/orders")).toBe(true);
    expect(isActiveNavPath("/orders-extra", "/orders")).toBe(false);
  });
});
