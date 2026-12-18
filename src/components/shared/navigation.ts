export interface HeaderNavItem {
  readonly href: string;
  readonly label: string;
}

export type MobileDockIcon =
  "home" | "package" | "plus" | "shopping-bag" | "user";

export interface MobileDockItem {
  readonly href: string;
  readonly label: string;
  readonly icon: MobileDockIcon;
}

const DEFAULT_HEADER_NAV_ITEMS: readonly HeaderNavItem[] = [
  { href: "/listings", label: "Jelajah" },
  { href: "/orders", label: "Pesanan" },
  { href: "/free-requests", label: "Permintaan" },
];

const SUPPLIER_HEADER_NAV_ITEMS: readonly HeaderNavItem[] = [
  { href: "/listings", label: "Jelajah" },
  { href: "/supplier/listings", label: "Listing Saya" },
  { href: "/supplier/orders", label: "Pesanan Masuk" },
];

const DEFAULT_MOBILE_DOCK_ITEMS: readonly MobileDockItem[] = [
  { href: "/listings", label: "Jelajah", icon: "home" },
  { href: "/orders", label: "Pesanan", icon: "shopping-bag" },
  { href: "/free-requests", label: "Permintaan", icon: "package" },
  { href: "/profile", label: "Profil", icon: "user" },
];

const SUPPLIER_MOBILE_DOCK_ITEMS: readonly MobileDockItem[] = [
  { href: "/listings", label: "Jelajah", icon: "home" },
  { href: "/supplier/listings", label: "Listing Saya", icon: "package" },
  { href: "/supplier/listings/new", label: "Buat Listing", icon: "plus" },
  { href: "/supplier/orders", label: "Pesanan Masuk", icon: "shopping-bag" },
  { href: "/profile", label: "Profil", icon: "user" },
];

export const isSupplierRole = (role?: string | null): boolean =>
  role === "pemasok";

export const getHeaderNavItems = (
  role?: string | null,
): readonly HeaderNavItem[] =>
  isSupplierRole(role) ? SUPPLIER_HEADER_NAV_ITEMS : DEFAULT_HEADER_NAV_ITEMS;

export const getMobileDockItems = (
  role?: string | null,
): readonly MobileDockItem[] =>
  isSupplierRole(role) ? SUPPLIER_MOBILE_DOCK_ITEMS : DEFAULT_MOBILE_DOCK_ITEMS;

export const isActiveNavPath = (pathname: string, href: string): boolean => {
  if (href === "/") {
    return pathname === "/";
  }

  if (href === "/supplier/listings") {
    return (
      pathname === "/supplier/listings" ||
      (pathname.startsWith("/supplier/listings/") &&
        pathname !== "/supplier/listings/new")
    );
  }

  if (href === "/supplier/listings/new") {
    return pathname === "/supplier/listings/new";
  }

  return pathname === href || pathname.startsWith(`${href}/`);
};
