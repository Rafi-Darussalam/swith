import { toNextJsHandler } from "better-auth/next-js";

import { auth } from "@/lib/auth";
import { hashIdentifier, logSecurityEvent } from "@/lib/logger";
import {
  buildIpRateLimitKey,
  checkRateLimit,
  getClientIp,
} from "@/lib/rate-limit";

import { createAuthRouteHandlers } from "./handler";

const handlers = createAuthRouteHandlers({
  authHandler: toNextJsHandler(auth),
  buildIpRateLimitKey,
  checkRateLimit,
  getClientIp,
  hashIdentifier,
  logSecurityEvent,
});

export const { GET, POST } = handlers;
