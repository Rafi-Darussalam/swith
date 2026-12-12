import { headers } from "next/headers";
import type { z } from "zod";

import type { UserRole } from "@/generated/prisma/enums";
import {
  type ActionResult,
  DomainError,
  toActionResultError,
} from "@/lib/errors";
import { logWarn } from "@/lib/logger";
import { assertTrustedOrigin } from "@/lib/origin";
import { assertRateLimit } from "@/lib/rate-limit";
import {
  type AuthenticatedUser,
  requireAuthenticatedUser,
} from "@/lib/session";

export interface SafeActionConfig<TSchema extends z.ZodType> {
  name: string;
  schema: TSchema;
  roles?: readonly UserRole[];
  requireVerifiedSupplier?: boolean;
  requireCompleteRequesterProfile?: boolean;
  rateLimit?: {
    keyPrefix: string;
    limit: number;
    windowSeconds: number;
  };
}

export interface SafeActionContext<TInput> {
  user: AuthenticatedUser;
  input: TInput;
  headers: Headers;
}

const formatZodFieldErrors = (
  issues: readonly z.core.$ZodIssue[]
): Record<string, string[]> => {
  const fieldErrors: Record<string, string[]> = {};

  for (const issue of issues) {
    const key = issue.path.length > 0 ? issue.path.join(".") : "_form";
    const existing = fieldErrors[key];
    if (existing) {
      existing.push(issue.message);
    } else {
      fieldErrors[key] = [issue.message];
    }
  }

  return fieldErrors;
};

// ADR-011: centralized guard for all Server Actions (Origin -> DB Session/Role/State -> RateLimit -> Zod -> Service).
export const createSafeAction = <TSchema extends z.ZodType, TOutput>(
  config: SafeActionConfig<TSchema>,
  handler: (context: SafeActionContext<z.infer<TSchema>>) => Promise<TOutput>
): ((rawInput: unknown) => Promise<ActionResult<TOutput>>) => {
  return async (rawInput: unknown): Promise<ActionResult<TOutput>> => {
    try {
      const requestHeaders = await headers();
      assertTrustedOrigin(requestHeaders);

      const user = await requireAuthenticatedUser({
        headers: requestHeaders,
        roles: config.roles,
        requireVerifiedSupplier: config.requireVerifiedSupplier,
        requireCompleteRequesterProfile: config.requireCompleteRequesterProfile,
      });

      if (config.rateLimit) {
        await assertRateLimit({
          bucketKey: `${config.rateLimit.keyPrefix}:${user.userId}`,
          limit: config.rateLimit.limit,
          windowSeconds: config.rateLimit.windowSeconds,
        });
      }

      const parsed = config.schema.safeParse(rawInput);
      if (!parsed.success) {
        const fieldErrors = formatZodFieldErrors(parsed.error.issues);
        logWarn("security.validation_failed", {
          action: config.name,
          userId: user.userId,
          fields: Object.keys(fieldErrors),
        });
        throw new DomainError({
          code: "VALIDATION_ERROR",
          httpStatus: 400,
          safeMessage: "Data yang dikirim tidak valid.",
          fieldErrors,
        });
      }

      const data = await handler({
        user,
        input: parsed.data,
        headers: requestHeaders,
      });

      return { ok: true, data };
    } catch (error) {
      return toActionResultError(error, config.name);
    }
  };
};
