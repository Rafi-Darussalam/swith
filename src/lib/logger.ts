import { createHash, randomUUID } from "node:crypto";

// shortcut: zero-dep JSON logger to stdout instead of pino; swap to pino if log transport/sampling grows.
const REDACTED_KEYS = new Set([
  "password",
  "currentpassword",
  "confirmpassword",
  "cookie",
  "authorization",
  "token",
  "secret",
]);

const redactValue = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(redactValue);
  }

  if (value !== null && typeof value === "object") {
    const sanitized: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      if (REDACTED_KEYS.has(key.toLowerCase())) {
        sanitized[key] = "[REDACTED]";
      } else {
        sanitized[key] = redactValue(entry);
      }
    }
    return sanitized;
  }

  return value;
};

const writeLog = (
  level: "info" | "warn" | "error",
  event: string,
  meta?: Record<string, unknown>
): void => {
  if (process.env.NODE_ENV === "test") {
    return;
  }

  const component = event.split(".")[0] ?? "app";
  let outcome: "success" | "denied" | "error" = "success";
  if (level === "warn") {
    outcome = "denied";
  } else if (level === "error") {
    outcome = "error";
  }

  const sanitizedMeta = meta
    ? (redactValue(meta) as Record<string, unknown>)
    : undefined;
  const actorId =
    sanitizedMeta?.userId ??
    sanitizedMeta?.adminUserId ??
    sanitizedMeta?.supplierUserId ??
    sanitizedMeta?.ipHash ??
    "anonymous";
  const requestId =
    typeof sanitizedMeta?.requestId === "string"
      ? sanitizedMeta.requestId
      : randomUUID();

  // SR-018 / SR-023: structured UTC JSON log with mandatory audit fields.
  const line = JSON.stringify({
    level,
    timestamp: new Date().toISOString(),
    requestId,
    component,
    actorId,
    event,
    outcome,
    ...(sanitizedMeta ? { meta: sanitizedMeta } : {}),
  });

  if (level === "error") {
    process.stderr.write(`${line}\n`);
    return;
  }

  process.stdout.write(`${line}\n`);
};

export const redactForLog = (
  meta: Record<string, unknown>
): Record<string, unknown> => redactValue(meta) as Record<string, unknown>;

export const hashEmailForLog = (email: string): string =>
  createHash("sha256")
    .update(email.trim().toLowerCase())
    .digest("hex")
    .slice(0, 16);

export const logInfo = (event: string, meta?: Record<string, unknown>): void => {
  writeLog("info", event, meta);
};

export const logWarn = (event: string, meta?: Record<string, unknown>): void => {
  writeLog("warn", event, meta);
};

export const logError = (
  event: string,
  meta?: Record<string, unknown>
): void => {
  writeLog("error", event, meta);
};
