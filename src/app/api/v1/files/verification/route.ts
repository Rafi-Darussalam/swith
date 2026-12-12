import { NextResponse } from "next/server";

import {
  PRIVATE_NO_STORE_HEADERS,
  RATE_LIMITS,
  STORAGE_BUCKETS,
} from "@/lib/constants";
import { DomainError, toHttpErrorResponse } from "@/lib/errors";
import { assertTrustedOrigin } from "@/lib/origin";
import { prisma } from "@/lib/prisma";
import { assertRateLimit, extractClientIpHash } from "@/lib/rate-limit";
import { requireAuthenticatedUser } from "@/lib/session";
import {
  type AllowedMimeType,
  deleteFromStorage,
  generateStorageKey,
  uploadToStorage,
  validateUploadedFile,
} from "@/lib/storage";

const VERIFICATION_ALLOWED_MIMES: readonly AllowedMimeType[] = [
  "image/jpeg",
  "image/png",
  "application/pdf",
];

export const POST = async (request: Request): Promise<NextResponse> => {
  try {
    assertTrustedOrigin(request.headers);

    const user = await requireAuthenticatedUser({
      headers: request.headers,
      roles: ["pemasok"],
    });

    // US-103 / Access Control Matrix: lock verification uploads while a submission is pending review.
    if (user.verificationStatus === "pending") {
      throw new DomainError({
        code: "PENDING_SUBMISSION_EXISTS",
        httpStatus: 409,
        safeMessage:
          "Pengajuan profil Anda sedang menunggu verifikasi sehingga berkas baru tidak dapat diunggah.",
      });
    }

    // ADR-008 / SR-031: rate limit uploads by both userId and IP hash.
    const ipHash = extractClientIpHash(request.headers);
    await assertRateLimit({
      bucketKey: `upload:verification:user:${user.userId}`,
      limit: RATE_LIMITS.fileUpload.limit,
      windowSeconds: RATE_LIMITS.fileUpload.windowSeconds,
    });
    await assertRateLimit({
      bucketKey: `upload:verification:ip:${ipHash}`,
      limit: RATE_LIMITS.fileUpload.limit,
      windowSeconds: RATE_LIMITS.fileUpload.windowSeconds,
    });

    const formData = await request.formData();
    const fileEntry = formData.get("file");

    if (!(fileEntry instanceof File)) {
      throw new DomainError({
        code: "VALIDATION_ERROR",
        httpStatus: 400,
        safeMessage: "Berkas wajib disertakan pada field 'file'.",
      });
    }

    const validated = await validateUploadedFile(
      fileEntry,
      VERIFICATION_ALLOWED_MIMES
    );
    const { fileId, storageKey } = generateStorageKey(
      `verification/${user.userId}`,
      validated.extension
    );

    await uploadToStorage(
      STORAGE_BUCKETS.verification,
      storageKey,
      validated.buffer,
      validated.mimeType
    );

    try {
      await prisma.verificationFile.create({
        data: {
          id: fileId,
          ownerUserId: user.userId,
          storageKey,
          mimeType: validated.mimeType,
          sizeBytes: validated.sizeBytes,
          sha256Hash: validated.sha256Hash,
        },
      });
    } catch (dbError) {
      await deleteFromStorage(STORAGE_BUCKETS.verification, [storageKey]).catch(
        () => undefined
      );
      throw dbError;
    }

    // SR-026: never return publicUrl for private verification documents.
    return NextResponse.json(
      {
        data: {
          fileId,
          storageKey,
          mimeType: validated.mimeType,
          sizeBytes: validated.sizeBytes,
        },
      },
      { status: 201, headers: PRIVATE_NO_STORE_HEADERS }
    );
  } catch (error) {
    return toHttpErrorResponse(error, "api.files.verification.upload");
  }
};
