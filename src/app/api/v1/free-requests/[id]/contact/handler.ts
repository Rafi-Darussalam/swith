import { randomUUID } from "node:crypto";

import { NextResponse } from "next/server";

import { DomainError } from "@/lib/errors";
import type { SecurityLogEntry } from "@/lib/logger";
import type { FreeRequestActor } from "@/modules/free-request/free-request-service";
import type { FreeRequestContactOutput } from "@/modules/free-request/free-request-contact-service";
import type { AppUserRole } from "@/shared/schemas/auth.schema";

const NO_STORE_CACHE_CONTROL = "no-store, private";
const HTTP_UNAUTHORIZED = 401;
const HTTP_INTERNAL_SERVER_ERROR = 500;

export interface FreeRequestContactActorRecord {
  role: AppUserRole;
}

export interface FreeRequestContactHandlerDependencies {
  getSessionUserId: (
    headers: Headers,
  ) => Promise<string | null> | string | null;
  findActor: (
    userId: string,
  ) =>
    | Promise<FreeRequestContactActorRecord | null>
    | FreeRequestContactActorRecord
    | null;
  getContact: (
    actor: FreeRequestActor,
    freeRequestId: string,
    requestId: string,
  ) => Promise<FreeRequestContactOutput>;
  logSecurityEvent: (entry: SecurityLogEntry) => void;
}

const jsonError = (status: number, code: string, message: string) =>
  NextResponse.json(
    { error: { code, message } },
    {
      status,
      headers: {
        "Cache-Control": NO_STORE_CACHE_CONTROL,
      },
    },
  );

const buildDomainErrorResponse = (error: DomainError) =>
  jsonError(error.httpStatus, error.code, error.safeMessage);

export const createFreeRequestContactHandler = (
  deps: FreeRequestContactHandlerDependencies,
) => {
  const GET = async (
    request: Request,
    context: { params: Promise<{ id: string }> },
  ) => {
    const requestId = randomUUID();
    let actorId = "anonymous";

    try {
      const [{ id: freeRequestId }, userId] = await Promise.all([
        context.params,
        deps.getSessionUserId(request.headers),
      ]);

      if (userId === null || userId.trim().length === 0) {
        return jsonError(
          HTTP_UNAUTHORIZED,
          "UNAUTHENTICATED",
          "Silakan login terlebih dahulu.",
        );
      }

      actorId = userId;

      const actorRecord = await deps.findActor(userId);

      if (actorRecord === null) {
        return jsonError(
          HTTP_UNAUTHORIZED,
          "UNAUTHENTICATED",
          "Sesi tidak valid. Silakan login kembali.",
        );
      }

      const actor: FreeRequestActor = {
        userId,
        role: actorRecord.role,
      };

      const contact = await deps.getContact(
        actor,
        freeRequestId,
        requestId,
      );

      return NextResponse.json(
        { data: contact },
        {
          status: 200,
          headers: {
            "Cache-Control": NO_STORE_CACHE_CONTROL,
          },
        },
      );
    } catch (error) {
      if (error instanceof DomainError) {
        return buildDomainErrorResponse(error);
      }

      deps.logSecurityEvent({
        component: "free-request",
        actorId,
        event: "free_request.contact.route.failed",
        outcome: "error",
        requestId,
        details: {
          errorName: error instanceof Error ? error.name : "UnknownError",
        },
      });

      return jsonError(
        HTTP_INTERNAL_SERVER_ERROR,
        "INTERNAL_ERROR",
        "Kontak permintaan belum dapat diambil. Silakan coba lagi.",
      );
    }
  };

  return { GET };
};
