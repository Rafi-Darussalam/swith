import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError } from "better-auth/api";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import {
  ALLOWED_REGISTRATION_ROLES,
  normalizeEmail,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from "@/shared/schemas/auth.schema";

const SECONDS_PER_DAY = 60 * 60 * 24;
const SESSION_IDLE_TIMEOUT_DAYS = 7;
const SESSION_UPDATE_AGE_DAYS = 1;
const DEV_DEFAULT_ORIGIN = "http://localhost:3000";

const signUpBodySchema = z.object({
  role: z.enum(ALLOWED_REGISTRATION_ROLES),
});

const createdUserRoleSchema = z.object({
  role: z.enum(["pemasok", "peminta", "admin"]).optional(),
});

const parseTrustedOrigins = () => {
  const configured: string[] = [];

  for (const rawOrigin of (process.env.TRUSTED_ORIGINS ?? "").split(",")) {
    const trimmed = rawOrigin.trim();

    if (trimmed.length > 0) {
      configured.push(trimmed);
    }
  }

  if (process.env.NODE_ENV !== "production") {
    const devOrigins = new Set(configured);

    devOrigins.add(DEV_DEFAULT_ORIGIN);

    return [...devOrigins];
  }

  return configured;
};

export const auth = betterAuth({
  baseURL: process.env.APP_URL ?? process.env.BETTER_AUTH_URL,
  trustedOrigins: parseTrustedOrigins(),
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: PASSWORD_MIN_LENGTH,
    maxPasswordLength: PASSWORD_MAX_LENGTH,
  },
  session: {
    expiresIn: SESSION_IDLE_TIMEOUT_DAYS * SECONDS_PER_DAY,
    updateAge: SESSION_UPDATE_AGE_DAYS * SECONDS_PER_DAY,
    cookieCache: {
      enabled: false,
    },
  },
  advanced: {
    useSecureCookies: process.env.NODE_ENV === "production",
  },
  user: {
    additionalFields: {
      role: {
        type: ["pemasok", "peminta", "admin"],
        required: false,
        defaultValue: "peminta",
        input: false,
      },
    },
  },
  databaseHooks: {
    session: {
      create: {
        before: async (session) => {
          await prisma.session.deleteMany({
            where: {
              userId: session.userId,
            },
          });

          return { data: session };
        },
      },
    },
    user: {
      create: {
        before: async (user, ctx) => {
          const email = normalizeEmail(user.email);

          if (ctx !== null && ctx.path === "/sign-up/email") {
            const parsedBody = signUpBodySchema.safeParse(ctx.body);

            if (!parsedBody.success) {
              throw new APIError("BAD_REQUEST", {
                message: "Peran hanya boleh Pemasok atau Peminta.",
              });
            }

            return await Promise.resolve({
              data: {
                ...user,
                email,
                role: parsedBody.data.role,
              },
            });
          }

          return await Promise.resolve({
            data: {
              ...user,
              email,
            },
          });
        },
        after: async (user) => {
          const parsedUser = createdUserRoleSchema.safeParse(user);

          if (parsedUser.success && parsedUser.data.role === "pemasok") {
            await prisma.supplierProfile.create({
              data: {
                userId: user.id,
                verificationStatus: "unsubmitted",
              },
            });
          }
        },
      },
      update: {
        before: async (user) => {
          if ("role" in user && user.role !== undefined) {
            throw new APIError("FORBIDDEN", {
              message: "Peran akun tidak dapat diubah.",
            });
          }

          return await Promise.resolve({ data: user });
        },
      },
    },
  },
});
