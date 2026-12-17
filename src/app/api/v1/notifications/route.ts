import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { notificationService } from "@/modules/notification/notification-prisma-adapter";

import { createNotificationRouteHandler } from "./handler";

const handlers = createNotificationRouteHandler({
  getSessionUserId: async (headers) => {
    const session = await auth.api.getSession({ headers });

    return session?.user.id ?? null;
  },
  findRecipient: async (userId) =>
    await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    }),
  listNotifications: notificationService.listForRecipient,
});

export const { GET } = handlers;
