import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError } from "better-auth/api";

import { prisma } from "@/lib/prisma";
import {
  ALLOWED_REGISTRATION_ROLES,
  normalizeEmail,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  type RegistrationRole,
} from "@/shared/schemas/auth.schema";

const SECONDS_PER_DAY = 60 * 60 * 24;
const SESSION_IDLE_TIMEOUT_DAYS = 7;
const SESSION_UPDATE_AGE_DAYS = 1;
const DEV_DEFAULT_ORIGIN = "http://localhost:3000";

const isRegistrationRole = (value: unknown): value is RegistrationRole =>
  typeof value === "string" &&
  (ALLOWED_REGISTRATION_ROLES as readonly string[]).includes(value);

const parseTrustedOrigins = (): string[] => {
  const configured = (process.env.TRUSTED_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  if (process.env.NODE_ENV !== "production") {
    const devOrigins = new Set(configured);
    devOrigins.add(DEV_DEFAULT_ORIGIN);
    return [...devOrigins];
  }

  return configured;
};

const getRoleFromSignUpContext = (
  ctx: { path?: string; body?: unknown } | null
): RegistrationRole | null => {
  if (!ctx || ctx.path !== "/sign-up/email") {
    return null;
  }
  if (typeof ctx.body !== "object" || ctx.body === null) {
    throw new APIError("BAD_REQUEST", {
      message: "Peran hanya boleh Pemasok atau Peminta.",
    });
  }
  const roleValue = (ctx.body as Record<string, unknown>).role;
  if (!isRegistrationRole(roleValue)) {
    throw new APIError("BAD_REQUEST", {
      message: "Peran hanya boleh Pemasok atau Peminta.",
    });
  }
  return roleValue;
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
    user: {
      create: {
        before: async (user, ctx) => {
          const email = normalizeEmail(user.email);
          const signUpRole = getRoleFromSignUpContext(ctx);
          if (signUpRole !== null) {
            return {
              data: {
                ...user,
                email,
                role: signUpRole,
              },
            };
          }
          return {
            data: {
              ...user,
              email,
            },
          };
        },
        after: async (user) => {
          const role = (user as { role?: string }).role;
          if (role === "pemasok") {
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
          return { data: user };
        },
      },
    },
  },
});
