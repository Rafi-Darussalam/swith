import { z } from "zod";

import { STORAGE_BUCKETS } from "@/lib/constants";
import { DomainError, toHttpErrorResponse } from "@/lib/errors";
import { logWarn } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { requireAuthenticatedUser } from "@/lib/session";
import { downloadFromStorage } from "@/lib/storage";

const MIME_TO_EXTENSION: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "application/pdf": "pdf",
};

const uuidSchema = z.uuid();

export const GET = async (
  request: Request,
  context: { params: Promise<{ fileId: string }> }
): Promise<Response> => {
  try {
    const user = await requireAuthenticatedUser({
      headers: request.headers,
      roles: ["pemasok", "admin"],
    });

    const { fileId } = await context.params;
    if (!uuidSchema.safeParse(fileId).success) {
      throw new DomainError({
        code: "NOT_FOUND",
        httpStatus: 404,
        safeMessage: "Berkas tidak ditemukan.",
      });
    }

    const fileRecord = await prisma.verificationFile.findUnique({
      where: { id: fileId },
      select: {
        id: true,
        ownerUserId: true,
        storageKey: true,
        mimeType: true,
      },
    });

    // SR-026: identical 404 response for missing file and unauthorized owner to prevent enumeration.
    if (
      !fileRecord ||
      (user.role !== "admin" && fileRecord.ownerUserId !== user.userId)
    ) {
      if (fileRecord) {
        logWarn("security.unauthorized_verification_file_access", {
          userId: user.userId,
          fileId,
        });
      }
      throw new DomainError({
        code: "NOT_FOUND",
        httpStatus: 404,
        safeMessage: "Berkas tidak ditemukan.",
      });
    }

    const buffer = await downloadFromStorage(
      STORAGE_BUCKETS.verification,
      fileRecord.storageKey
    );
    const ext = MIME_TO_EXTENSION[fileRecord.mimeType] ?? "bin";

    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": fileRecord.mimeType,
        "Content-Disposition": `attachment; filename="verification-${fileRecord.id}.${ext}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store, private",
      },
    });
  } catch (error) {
    return toHttpErrorResponse(error, "api.files.verification.download");
  }
};
