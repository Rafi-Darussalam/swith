import { randomUUID } from "node:crypto";

import { z } from "zod";

import { DomainError } from "@/lib/errors";
import type { SecurityLogEntry } from "@/lib/logger";
import type { FreeRequestActor } from "@/modules/free-request/free-request-service";

import { buildWhatsappUrl } from "./whatsapp-link";

const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;

const FREE_REQUEST_ID_SCHEMA = z.uuid();

export interface FreeRequestContactAuthorizationRecord {
  requesterUserId: string;
  supplierUserId: string;
  status:
    | "pending"
    | "approved"
    | "rejected"
    | "cancelled"
    | "expired"
    | "cancelled_by_supplier";
}

export interface FreeRequestContactRecord {
  counterpartyName: string;
  whatsappNumber: string;
}

export interface FindApprovedFreeRequestContactParams {
  freeRequestId: string;
  actorUserId: string;
  role: "peminta" | "pemasok";
}

export interface FreeRequestContactServiceDependencies {
  findContactAuthorization: (
    freeRequestId: string,
  ) => Promise<FreeRequestContactAuthorizationRecord | null>;
  findApprovedContact: (
    params: FindApprovedFreeRequestContactParams,
  ) => Promise<FreeRequestContactRecord | null>;
  logSecurityEvent: (entry: SecurityLogEntry) => void;
}

export interface FreeRequestContactOutput {
  counterpartyName: string;
  whatsappNumber: string;
  whatsappUrl: string;
}

const createNotFoundError = () =>
  new DomainError({
    code: "NOT_FOUND",
    httpStatus: HTTP_NOT_FOUND,
    safeMessage: "Permintaan tidak ditemukan.",
  });

const createInvalidStateError = () =>
  new DomainError({
    code: "INVALID_STATE_TRANSITION",
    httpStatus: HTTP_CONFLICT,
    safeMessage:
      "Kontak hanya tersedia selama permintaan berstatus Disetujui.",
  });

export const createFreeRequestContactService = (
  deps: FreeRequestContactServiceDependencies,
) => {
  const logDeniedAccess = (
    actor: FreeRequestActor,
    requestId: string,
    freeRequestId: string,
    reason: string,
    status?: FreeRequestContactAuthorizationRecord["status"],
  ) => {
    deps.logSecurityEvent({
      component: "free-request",
      actorId: actor.userId,
      event: `free_request.contact.${reason}`,
      outcome: "denied",
      requestId,
      details: {
        freeRequestId,
        role: actor.role,
        ...(status === undefined ? {} : { status }),
      },
    });
  };

  const getFreeRequestContact = async (
    actor: FreeRequestActor,
    freeRequestId: string,
    requestId: string = randomUUID(),
  ): Promise<FreeRequestContactOutput> => {
    if (actor.userId.trim().length === 0) {
      throw new DomainError({
        code: "UNAUTHENTICATED",
        httpStatus: HTTP_UNAUTHORIZED,
        safeMessage: "Silakan login terlebih dahulu.",
      });
    }

    if (actor.role !== "peminta" && actor.role !== "pemasok") {
      deps.logSecurityEvent({
        component: "free-request",
        actorId: actor.userId,
        event: "free_request.contact.forbidden_role",
        outcome: "denied",
        requestId,
        details: { role: actor.role },
      });

      throw new DomainError({
        code: "FORBIDDEN",
        httpStatus: HTTP_FORBIDDEN,
        safeMessage:
          "Hanya Peminta dan Pemasok yang terlibat dapat mengakses kontak permintaan.",
      });
    }

    const parsedId = FREE_REQUEST_ID_SCHEMA.safeParse(freeRequestId);

    if (!parsedId.success) {
      throw createNotFoundError();
    }

    try {
      const request = await deps.findContactAuthorization(parsedId.data);

      if (request === null) {
        logDeniedAccess(
          actor,
          requestId,
          parsedId.data,
          "not_found",
        );

        throw createNotFoundError();
      }

      const isOwner =
        actor.role === "peminta"
          ? request.requesterUserId === actor.userId
          : request.supplierUserId === actor.userId;

      if (!isOwner) {
        logDeniedAccess(
          actor,
          requestId,
          parsedId.data,
          "forbidden_owner",
        );

        throw createNotFoundError();
      }

      if (request.status !== "approved") {
        logDeniedAccess(
          actor,
          requestId,
          parsedId.data,
          "invalid_state",
          request.status,
        );

        throw createInvalidStateError();
      }

      // Recheck ownership and approved status in the contact query. The
      // initial status read cannot authorize contact after a concurrent US502
      // cancellation.
      const contact = await deps.findApprovedContact({
        freeRequestId: parsedId.data,
        actorUserId: actor.userId,
        role: actor.role,
      });

      if (contact === null) {
        logDeniedAccess(
          actor,
          requestId,
          parsedId.data,
          "invalid_state",
        );

        throw createInvalidStateError();
      }

      if (contact.counterpartyName.trim().length === 0) {
        throw new Error("Approved free request has no counterparty name");
      }

      const output: FreeRequestContactOutput = {
        counterpartyName: contact.counterpartyName,
        whatsappNumber: contact.whatsappNumber,
        whatsappUrl: buildWhatsappUrl(contact.whatsappNumber),
      };

      deps.logSecurityEvent({
        component: "free-request",
        actorId: actor.userId,
        event: "free_request.contact.read.succeeded",
        outcome: "success",
        requestId,
        details: { freeRequestId: parsedId.data, role: actor.role },
      });

      return output;
    } catch (error) {
      if (error instanceof DomainError) {
        throw error;
      }

      deps.logSecurityEvent({
        component: "free-request",
        actorId: actor.userId,
        event: "free_request.contact.read.failed",
        outcome: "error",
        requestId,
        details: {
          freeRequestId: parsedId.data,
          errorName: error instanceof Error ? error.name : "UnknownError",
        },
      });

      throw new DomainError({
        code: "INTERNAL_ERROR",
        httpStatus: 500,
        safeMessage:
          "Kontak permintaan belum dapat diambil. Silakan coba lagi.",
      });
    }
  };

  return { getFreeRequestContact };
};
