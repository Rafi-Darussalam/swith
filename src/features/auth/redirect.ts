import type {
  UserRole,
  VerificationStatus,
} from "@/generated/prisma/enums";
import { logWarn } from "@/lib/logger";

const isSafeInternalPath = (candidate: string): boolean => {
  if (!candidate.startsWith("/") || candidate.startsWith("//")) {
    return false;
  }

  // Reject protocol/control-character smuggling attempts.
  if (candidate.includes("\\") || /[\r\n\t]/.test(candidate)) {
    return false;
  }

  return true;
};

const canRoleAccessPath = (
  role: UserRole,
  verificationStatus: VerificationStatus | null,
  pathname: string
): boolean => {
  if (role === "admin") {
    return pathname.startsWith("/admin");
  }

  if (role === "pemasok") {
    if (verificationStatus !== "verified") {
      return (
        pathname === "/profile" ||
        pathname.startsWith("/profile/") ||
        pathname === "/supplier/verification-status"
      );
    }

    return !pathname.startsWith("/admin");
  }

  return !pathname.startsWith("/admin") && !pathname.startsWith("/supplier");
};

export const getDefaultPostLoginPath = (
  role: UserRole,
  verificationStatus: VerificationStatus | null
): string => {
  if (role === "admin") {
    return "/admin/verifications";
  }

  if (role === "pemasok") {
    if (verificationStatus === "verified") {
      return "/supplier/listings";
    }
    return "/supplier/verification-status";
  }

  return "/listings";
};

// SR-009 / US-102: allow only internal relative paths permitted for the user's role.
export const resolvePostLoginRedirect = (
  role: UserRole,
  verificationStatus: VerificationStatus | null,
  requestedPath?: string | null
): string => {
  const fallback = getDefaultPostLoginPath(role, verificationStatus);
  if (!requestedPath) {
    return fallback;
  }

  const trimmed = requestedPath.trim();
  if (!isSafeInternalPath(trimmed)) {
    logWarn("security.invalid_redirect_blocked", { role });
    return fallback;
  }

  const pathname = trimmed.split(/[?#]/)[0] ?? "";
  if (!canRoleAccessPath(role, verificationStatus, pathname)) {
    logWarn("security.unauthorized_redirect_blocked", { role, pathname });
    return fallback;
  }

  return trimmed;
};
