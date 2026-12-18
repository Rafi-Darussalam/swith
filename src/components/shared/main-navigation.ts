"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ClipboardList,
  Compass,
  HandHeart,
  ShoppingBag,
  Store,
  UserRound,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { authClient } from "@/lib/auth-client";
import type {
  AppUserRole,
  SupplierVerificationStatus,
} from "@/shared/schemas/auth.schema";

export interface MainNavigationItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

const PUBLIC_NAVIGATION_ITEMS: MainNavigationItem[] = [
  { href: "/listings", label: "Jelajah", icon: Compass },
];

const REQUESTER_NAVIGATION_ITEMS: MainNavigationItem[] = [
  ...PUBLIC_NAVIGATION_ITEMS,
  { href: "/orders", label: "Pesanan", icon: ShoppingBag },
  { href: "/free-requests", label: "Permintaan", icon: HandHeart },
  { href: "/profile", label: "Profil", icon: UserRound },
];

const SUPPLIER_NAVIGATION_ITEMS: MainNavigationItem[] = [
  ...PUBLIC_NAVIGATION_ITEMS,
  { href: "/supplier/listings", label: "Etalase", icon: Store },
  { href: "/supplier/orders", label: "Pesanan", icon: ClipboardList },
  { href: "/profile", label: "Profil", icon: UserRound },
];

const UNVERIFIED_SUPPLIER_NAVIGATION_ITEMS: MainNavigationItem[] = [
  { href: "/profile", label: "Profil", icon: UserRound },
];

interface MeApiResponse {
  data?: {
    verificationStatus?: SupplierVerificationStatus | null;
  };
}

const getSupplierVerificationStatus =
  async (): Promise<SupplierVerificationStatus | null> => {
    const response = await fetch("/api/v1/me", { cache: "no-store" });

    if (!response.ok) {
      throw new Error("Status verifikasi Pemasok tidak dapat dimuat.");
    }

    const result = (await response.json()) as MeApiResponse;

    return result.data?.verificationStatus ?? null;
  };

export const getMainNavigationItems = (
  role: AppUserRole | null | undefined,
  verificationStatus?: SupplierVerificationStatus | null,
): MainNavigationItem[] => {
  if (role === "peminta") {
    return REQUESTER_NAVIGATION_ITEMS;
  }

  if (role === "pemasok") {
    return verificationStatus === "verified"
      ? SUPPLIER_NAVIGATION_ITEMS
      : UNVERIFIED_SUPPLIER_NAVIGATION_ITEMS;
  }

  // Admin uses its own /admin shell and visitors only need the public catalog.
  return PUBLIC_NAVIGATION_ITEMS;
};

export const useMainNavigation = () => {
  const { data: session, isPending } = authClient.useSession();
  const role = session?.user.role as AppUserRole | undefined;

  const verificationQuery = useQuery({
    queryKey: [
      "main-navigation",
      "supplier-verification-status",
      session?.user.id ?? null,
    ],
    queryFn: getSupplierVerificationStatus,
    enabled: role === "pemasok" && Boolean(session?.user.id),
    retry: false,
    staleTime: 30_000,
  });

  return {
    session,
    isPending,
    items: getMainNavigationItems(role, verificationQuery.data),
  };
};
