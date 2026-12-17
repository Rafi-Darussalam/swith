import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

import { createMeRouteHandler } from "./handler";

const handlers = createMeRouteHandler({
  getSession: async (headers) => {
    const session = await auth.api.getSession({ headers });

    if (session === null) {
      return null;
    }

    return { userId: session.user.id };
  },
  findUserById: async (userId) =>
    await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        supplierProfile: {
          select: {
            verificationStatus: true,
          },
        },
        requesterProfile: {
          select: {
            name: true,
            requesterType: true,
            regencyId: true,
            districtId: true,
            whatsappNumber: true,
          },
        },
      },
    }),
});

export const { GET } = handlers;
