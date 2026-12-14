import { createHash } from "node:crypto";

import pino from "pino";

const HASH_PREFIX_LENGTH = 16;

const REDACT_PATHS = [
  "password",
  "currentPassword",
  "cookie",
  "authorization",
  "token",
  "*.password",
  "*.currentPassword",
  "*.cookie",
  "*.authorization",
  "*.token",
];

const resolveLogLevel = () => {
  const configuredLevel = process.env.LOG_LEVEL;

  if (configuredLevel !== undefined && configuredLevel.length > 0) {
    return configuredLevel;
  }

  return process.env.NODE_ENV === "production" ? "info" : "debug";
};

export const logger = pino({
  level: resolveLogLevel(),
  redact: {
    paths: REDACT_PATHS,
    censor: "[REDACTED]",
  },
  timestamp: pino.stdTimeFunctions.isoTime,
});

export const hashIdentifier = (value: string) =>
  createHash("sha256").update(value).digest("hex").slice(0, HASH_PREFIX_LENGTH);

export type SecurityOutcome = "success" | "denied" | "error";

export type SecurityLogDetailValue = string | number | boolean | null;

export interface SecurityLogEntry {
  component: string;
  actorId: string;
  event: string;
  outcome: SecurityOutcome;
  requestId: string;
  details?: Record<string, SecurityLogDetailValue>;
}

export const logSecurityEvent = (entry: SecurityLogEntry) => {
  const payload = {
    component: entry.component,
    actorId: entry.actorId,
    event: entry.event,
    outcome: entry.outcome,
    requestId: entry.requestId,
    ...entry.details,
  };

  if (entry.outcome === "error") {
    logger.error(payload, entry.event);

    return;
  }

  if (entry.outcome === "denied") {
    logger.warn(payload, entry.event);

    return;
  }

  logger.info(payload, entry.event);
};
