import { NextResponse } from "next/server";

import {
  PRIVATE_NO_STORE_HEADERS,
  RATE_LIMITS,
  STORAGE_BUCKETS,
} from "@/lib/constants";
import { DomainError, toHttpErrorResponse } from "@/lib/errors";
import { assertTrustedOrigin } from "@/lib/origin";
import { assertRateLimit, extractClientIpHash } from "@/lib/rate-limit";
import { requireAuthenticatedUser } from "@/lib/session";
import {
  type AllowedMimeType,
  buildPublicListingPhotoUrl,
  generateStorageKey,
  uploadToStorage,
  validateUploadedFile,
} from "@/lib/storage";

// SR-059: public listing photos allow JPG and PNG only.
const LISTING_PHOTO_ALLOWED_MIMES: readonly AllowedMimeType[] = [
  "image/jpeg",
  "image/png",
];

export const POST = async (request: Request): Promise<NextResponse> => {
  try {
    assertTrustedOrigin(request.headers);

    const user = await requireAuthenticatedUser({
      headers: request.headers,
      roles: ["pemasok"],
      requireVerifiedSupplier: true,
    });

    const ipHash = extractClientIpHash(request.headers);
    await assertRateLimit({
      bucketKey: `upload:listing-photo:user:${user.userId}`,
      limit: RATE_LIMITS.fileUpload.limit,
      windowSeconds: RATE_LIMITS.fileUpload.windowSeconds,
    });
    await assertRateLimit({
      bucketKey: `upload:listing-photo:ip:${ipHash}`,
      limit: RATE_LIMITS.fileUpload.limit,
      windowSeconds: RATE_LIMITS.fileUpload.windowSeconds,
    });

    const formData = await request.formData();
    const fileEntry = formData.get("file");

    if (!(fileEntry instanceof File)) {
      throw new DomainError({
        code: "VALIDATION_ERROR",
        httpStatus: 400,
        safeMessage: "Foto barang wajib disertakan pada field 'file'.",
      });
    }

    const validated = await validateUploadedFile(
      fileEntry,
      LISTING_PHOTO_ALLOWED_MIMES
    );
    const { fileId, storageKey } = generateStorageKey(
      `listings/${user.userId}`,
      validated.extension
    );

    await uploadToStorage(
      STORAGE_BUCKETS.listingPhotos,
      storageKey,
      validated.buffer,
      validated.mimeType
    );

    return NextResponse.json(
      {
        data: {
          fileId,
          storageKey,
          publicUrl: buildPublicListingPhotoUrl(storageKey),
          mimeType: validated.mimeType,
          sizeBytes: validated.sizeBytes,
        },
      },
      { status: 201, headers: PRIVATE_NO_STORE_HEADERS }
    );
  } catch (error) {
    return toHttpErrorResponse(error, "api.files.listing_photos.upload");
  }
};
