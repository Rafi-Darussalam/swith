import { randomUUID } from "node:crypto";

import { headers as getNextHeaders } from "next/headers";
import { z } from "zod";
import type { ZodType } from "zod";

import { DomainError, toActionError } from "@/lib/errors";
import type { ActionResult } from "@/lib/errors";
import { logSecurityEvent } from "@/lib/logger";
import type { SecurityLogEntry } from "@/lib/logger";
import type { AppUserRole } from "@/shared/schemas/auth.schema";

const DEV_DEFAULT_ORIGIN = "http://localhost:3000";

export interface AuthenticatedActor {
  userId: string;
  role: AppUserRole;
}

export interface SafeActionDependencies {
  getHeaders: () => Promise<Headers> | Headers;
  getSessionUserId: (
    requestHeaders: Headers,
  ) => Promise<string | null> | string | null;
  findUserRole: (
    userId: string,
  ) => Promise<AppUserRole | null> | AppUserRole | null;
  getTrustedOrigins: () => string[];
  logSecurityEvent: (entry: SecurityLogEntry) => void;
}

export interface SafeActionConfig<TInput, TParsedInput, TOutput> {
  actionName: string;
  roles: readonly AppUserRole[];
  schema: ZodType<TParsedInput, TInput>;
  handler: (params: {
    actor: AuthenticatedActor;
    input: TParsedInput;
    requestId: string;
  }) => Promise<TOutput>;
}

const parseOrigin = (rawUrl: string | undefined) => {
  if (rawUrl === undefined) {
    return null;
  }

  const trimmed = rawUrl.trim();

  if (trimmed.length === 0) {
    return null;
  }

  try {
    return new URL(trimmed).origin;
  } catch {
    return null;
  }
};

export const resolveTrustedOrigins = () => {
  const origins = new Set<string>();

  for (const rawOrigin of (process.env.TRUSTED_ORIGINS ?? "").split(",")) {
    const parsed = parseOrigin(rawOrigin);

    if (parsed !== null) {
      origins.add(parsed);
    }
  }

  const appOrigin = parseOrigin(process.env.APP_URL);

  if (appOrigin !== null) {
    origins.add(appOrigin);
  }

  const betterAuthOrigin = parseOrigin(process.env.BETTER_AUTH_URL);

  if (betterAuthOrigin !== null) {
    origins.add(betterAuthOrigin);
  }

  if (process.env.NODE_ENV !== "production") {
    origins.add(DEV_DEFAULT_ORIGIN);
  }

  return [...origins];
};

const extractRequestOrigin = (requestHeaders: Headers) => {
  const originHeader = requestHeaders.get("origin");

  if (originHeader !== null && originHeader.trim().length > 0) {
    return parseOrigin(originHeader);
  }

  const hostHeader =
    requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");

  if (hostHeader === null || hostHeader.trim().length === 0) {
    return null;
  }

  const protoHeader = requestHeaders.get("x-forwarded-proto") ?? "http";

  return parseOrigin(`${protoHeader}://${hostHeader.trim()}`);
};

const normalizeFieldErrors = (
  rawFieldErrors: Record<string, string[] | undefined>,
) => {
  const fieldErrors: Record<string, string[]> = {};

  for (const [key, messages] of Object.entries(rawFieldErrors)) {
    if (messages !== undefined && messages.length > 0) {
      fieldErrors[key] = messages;
    }
  }

  return fieldErrors;
};

const getFirstValidationMessage = (
  fieldErrors: Record<string, string[]>,
  formErrors: string[],
) => {
  const firstFormError = formErrors.at(0);

  if (firstFormError !== undefined && firstFormError.length > 0) {
    return firstFormError;
  }

  for (const messages of Object.values(fieldErrors)) {
    const firstFieldError = messages.at(0);

    if (firstFieldError !== undefined && firstFieldError.length > 0) {
      return firstFieldError;
    }
  }

  return "Data yang dikirim tidak valid.";
};

export const createSafeActionRunner = (deps: SafeActionDependencies) => {
  const executeSafeAction = async <TInput, TParsedInput, TOutput>(
    config: SafeActionConfig<TInput, TParsedInput, TOutput>,
    rawInput: TInput,
  ) => {
    const requestId = randomUUID();
    const requestHeaders = await deps.getHeaders();
    const requestOrigin = extractRequestOrigin(requestHeaders);
    const trustedOrigins = deps.getTrustedOrigins();

    if (requestOrigin === null || !trustedOrigins.includes(requestOrigin)) {
      deps.logSecurityEvent({
        component: "safe-action",
        actorId: "anonymous",
        event: `${config.actionName}.invalid_origin`,
        outcome: "denied",
        requestId,
      });

      return {
        ok: false,
        error: {
          code: "INVALID_ORIGIN",
          message: "Permintaan tidak berasal dari sumber yang sah.",
        },
      } satisfies ActionResult<TOutput>;
    }

    const sessionUserId = await deps.getSessionUserId(requestHeaders);

    if (sessionUserId === null) {
      return {
        ok: false,
        error: {
          code: "UNAUTHENTICATED",
          message: "Silakan login terlebih dahulu.",
        },
      } satisfies ActionResult<TOutput>;
    }

    const role = await deps.findUserRole(sessionUserId);

    if (role === null) {
      return {
        ok: false,
        error: {
          code: "UNAUTHENTICATED",
          message: "Sesi tidak valid. Silakan login kembali.",
        },
      } satisfies ActionResult<TOutput>;
    }

    if (!config.roles.includes(role)) {
      deps.logSecurityEvent({
        component: "safe-action",
        actorId: sessionUserId,
        event: `${config.actionName}.forbidden`,
        outcome: "denied",
        requestId,
        details: { role },
      });

      return {
        ok: false,
        error: {
          code: "FORBIDDEN",
          message: "Anda tidak memiliki izin untuk melakukan aksi ini.",
        },
      } satisfies ActionResult<TOutput>;
    }

    const parsed = config.schema.safeParse(rawInput);

    if (!parsed.success) {
      const flattened = z.flattenError(parsed.error);
      const fieldErrors = normalizeFieldErrors(flattened.fieldErrors);

      return {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: getFirstValidationMessage(fieldErrors, flattened.formErrors),
          fieldErrors,
        },
      } satisfies ActionResult<TOutput>;
    }

    try {
      const data = await config.handler({
        actor: {
          userId: sessionUserId,
          role,
        },
        input: parsed.data,
        requestId,
      });

      return { ok: true, data } satisfies ActionResult<TOutput>;
    } catch (error) {
      if (error instanceof DomainError) {
        return {
          ok: false,
          error: toActionError(error),
        } satisfies ActionResult<TOutput>;
      }

      deps.logSecurityEvent({
        component: "safe-action",
        actorId: sessionUserId,
        event: `${config.actionName}.internal_error`,
        outcome: "error",
        requestId,
        details: {
          errorName: error instanceof Error ? error.name : "UnknownError",
        },
      });

      return {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message: "Terjadi kesalahan pada server. Silakan coba lagi.",
        },
      } satisfies ActionResult<TOutput>;
    }
  };

  return { executeSafeAction };
};

const defaultRunner = createSafeActionRunner({
  getHeaders: async () => await getNextHeaders(),
  getSessionUserId: async (requestHeaders) => {
    const { auth } = await import("@/lib/auth");
    const session = await auth.api.getSession({ headers: requestHeaders });

    return session?.user.id ?? null;
  },
  findUserRole: async (userId) => {
    const { prisma } = await import("@/lib/prisma");

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });

    return user?.role ?? null;
  },
  getTrustedOrigins: resolveTrustedOrigins,
  logSecurityEvent,
});

export const { executeSafeAction } = defaultRunner;
