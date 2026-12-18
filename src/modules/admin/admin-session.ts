import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { auth } from "@/lib/auth";
import { logSecurityEvent } from "@/lib/logger";
import { prisma } from "@/lib/prisma";

export interface AdminSession {
  actor: { userId: string; role: "admin" };
  identity: { name: string; email: string; image: string | null };
}

/**
 * Resolves the current admin from the server session and the database role.
 * Non-admin users are logged (SR-019) and redirected; nothing here trusts
 * role data sent by the client.
 */
export const requireAdminSession = cache(
  async (callbackPath: string): Promise<AdminSession> => {
    const session = await auth.api.getSession({ headers: await headers() });

    if (session === null) {
      redirect(`/login?callbackUrl=${encodeURIComponent(callbackPath)}`);
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { role: true, name: true, email: true, image: true },
    });

    if (user === null) {
      redirect("/login");
    }

    if (user.role !== "admin") {
      logSecurityEvent({
        component: "admin",
        actorId: session.user.id,
        event: "admin.page.forbidden",
        outcome: "denied",
        requestId: randomUUID(),
        details: { role: user.role, path: callbackPath },
      });
      redirect("/profile");
    }

    return {
      actor: { userId: session.user.id, role: "admin" },
      identity: { name: user.name, email: user.email, image: user.image },
    };
  },
);
