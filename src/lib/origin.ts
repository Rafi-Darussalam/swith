import { DomainError } from "@/lib/errors";
import { logWarn } from "@/lib/logger";

export const getTrustedOrigins = (): string[] => {
  const origins = new Set<string>();

  const rawList = process.env.TRUSTED_ORIGINS ?? "";
  for (const part of rawList.split(",")) {
    const trimmed = part.trim().replace(/\/+$/, "");
    if (trimmed !== "") {
      origins.add(trimmed);
    }
  }

  for (const candidate of [process.env.APP_URL, process.env.BETTER_AUTH_URL]) {
    const trimmed = candidate?.trim().replace(/\/+$/, "");
    if (trimmed) {
      origins.add(trimmed);
    }
  }

  if (process.env.NODE_ENV !== "production" && origins.size === 0) {
    origins.add("http://localhost:3000");
    origins.add("http://127.0.0.1:3000");
  }

  return [...origins];
};

export const assertTrustedOrigin = (requestHeaders: Headers): void => {
  const origin = requestHeaders.get("origin")?.trim().replace(/\/+$/, "");
  const trusted = getTrustedOrigins();

  if (!origin || !trusted.includes(origin)) {
    logWarn("security.invalid_origin", { origin: origin ?? "missing" });
    throw new DomainError({
      code: "INVALID_ORIGIN",
      httpStatus: 403,
      safeMessage: "Permintaan berasal dari sumber yang tidak diizinkan.",
    });
  }
};
