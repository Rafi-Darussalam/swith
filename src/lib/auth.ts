import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";

import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PUBLIC_REGISTER_ROLES,
  SESSION_IDLE_TIMEOUT_SECONDS,
  SESSION_UPDATE_AGE_SECONDS,
} from "@/lib/constants";
import { getTrustedOrigins } from "@/lib/origin";
import { prisma } from "@/lib/prisma";

const isPublicRole = (value: unknown): value is "pemasok" | "peminta" =>
  typeof value === "string" &&
  (PUBLIC_REGISTER_ROLES as readonly string[]).includes(value);

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: PASSWORD_MIN_LENGTH,
    maxPasswordLength: PASSWORD_MAX_LENGTH,
  },
  session: {
    expiresIn: SESSION_IDLE_TIMEOUT_SECONDS,
    updateAge: SESSION_UPDATE_AGE_SECONDS,
    // SR-034: disable cookieCache so verification & profile changes take effect immediately from DB.
    cookieCache: {
      enabled: false,
    },
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "peminta",
        input: true,
      },
    },
  },
  advanced: {
    useSecureCookies: process.env.NODE_ENV === "production",
  },
  trustedOrigins: getTrustedOrigins(),
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const normalizedEmail = user.email.trim().toLowerCase();
          const role = user.role;

          // SR-015: public registration may only assign pemasok or peminta; admin is CLI-only.
          if (!isPublicRole(role)) {
            throw new Error("INVALID_REGISTER_ROLE");
          }

          return {
            data: {
              ...user,
              email: normalizedEmail,
              emailVerified: false,
              role,
            },
          };
        },
        after: async (user) => {
          const role = (user as { role?: unknown }).role;
          if (role === "pemasok") {
            await prisma.supplierProfile.upsert({
              where: { userId: user.id },
              create: {
                userId: user.id,
                verificationStatus: "unsubmitted",
              },
              update: {},
            });
          }
        },
      },
    },
    session: {
      create: {
        after: async (session) => {
          // SR-003: rotate session by invalidating previous sessions for this user.
          await prisma.session.deleteMany({
            where: {
              userId: session.userId,
              id: { not: session.id },
            },
          });
        },
      },
    },
  },
  plugins: [nextCookies()],
});
