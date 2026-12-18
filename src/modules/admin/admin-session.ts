import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { logSecurityEvent } from "@/lib/logger";

export const ADMIN_PATH_HEADER = "x-swith-admin-path";

const DEFAULT_ADMIN_PATH = "/admin";
const SAFE_ADMIN_PATH_PATTERN = /^\/admin(?:\/[A-Za-z0-9._-]+)*$/u;

export interface AdminSession {
  actor: { userId: string; role: "admin" };
  identity: { name: string; email: string; image: string | null };
}

export const resolveSafeAdminCallbackPath = (
  candidate: string | null | undefined,
  fallback: string = DEFAULT_ADMIN_PATH,
) => {
  if (candidate !== null && candidate !== undefined) {
    const trimmed = candidate.trim();

    if (SAFE_ADMIN_PATH_PATTERN.test(trimmed)) {
      return trimmed;
    }
  }

  const trimmedFallback = fallback.trim();

  if (SAFE_ADMIN_PATH_PATTERN.test(trimmedFallback)) {
    return trimmedFallback;
  }

  return DEFAULT_ADMIN_PATH;
};

/**
 * Resolves the current admin from the server session and the database role.
 * Non-admin users are logged (SR-019) and redirected; nothing here trusts
 * role data sent by the client.
 */
export const requireAdminSession = cache(
  async (callbackPath: string = DEFAULT_ADMIN_PATH): Promise<AdminSession> => {
    const requestHeaders = await headers();
    const resolvedCallbackPath = resolveSafeAdminCallbackPath(
      requestHeaders.get(ADMIN_PATH_HEADER),
      callbackPath,
    );
    const [{ auth }, { prisma }] = await Promise.all([
      import("@/lib/auth"),
      import("@/lib/prisma"),
    ]);
    const session = await auth.api.getSession({ headers: requestHeaders });

    if (session === null) {
      redirect(
        `/login?callbackUrl=${encodeURIComponent(resolvedCallbackPath)}`,
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { role: true, name: true, email: true, image: true },
    });

    if (user === null) {
      redirect(
        `/login?callbackUrl=${encodeURIComponent(resolvedCallbackPath)}`,
      );
    }

    if (user.role !== "admin") {
      logSecurityEvent({
        component: "admin",
        actorId: session.user.id,
        event: "admin.page.forbidden",
        outcome: "denied",
        requestId: randomUUID(),
        details: { role: user.role, path: resolvedCallbackPath },
      });
      redirect("/profile");
    }

    return {
      actor: { userId: session.user.id, role: "admin" },
      identity: { name: user.name, email: user.email, image: user.image },
    };
  },
);
