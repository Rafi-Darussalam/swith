import { auth } from "@/lib/auth";
import { logSecurityEvent } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { freeRequestContactService } from "@/modules/free-request";

import { createFreeRequestContactHandler } from "./handler";

const handlers = createFreeRequestContactHandler({
  getSessionUserId: async (headers) => {
    const session = await auth.api.getSession({ headers });

    return session?.user.id ?? null;
  },
  findActor: async (userId) =>
    await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    }),
  getContact: (actor, freeRequestId, requestId) =>
    freeRequestContactService.getFreeRequestContact(
      actor,
      freeRequestId,
      requestId,
    ),
  logSecurityEvent,
});

export const { GET } = handlers;
