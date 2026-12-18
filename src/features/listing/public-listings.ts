import { createHash, createHmac, timingSafeEqual } from "node:crypto";

import { z } from "zod";

import type {
  BusinessType,
  ListingCategory,
  ListingType,
} from "@/generated/prisma/enums";
import { getSupabaseProjectUrl } from "@/lib/storage/supabase-storage-config";
import {
  findActiveDistrictById,
  findActiveRegencyById,
  findPublicListings,
  type PublicListingCursorPosition,
} from "@/modules/listing/public-listing-queries";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 30;
const MAX_QUERY_LENGTH = 100;
const MAX_REGION_ID_LENGTH = 16;
const MAX_SAFE_PRICE = BigInt(Number.MAX_SAFE_INTEGER);
const CURSOR_TOKEN_MAX_LENGTH = 512;
const CURSOR_TIMESTAMP_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/u;
const CURSOR_TOKEN_REGEX = /^[A-Za-z0-9_-]+$/u;

export class PublicListingsValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PublicListingsValidationError";
  }
}

const isValidCursorTimestamp = (value: string) => {
  const timestamp = value.slice(0, 19);
  const milliseconds = value.slice(20, 23);
  const parsed = new Date(`${timestamp}.${milliseconds}Z`);

  return (
    Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 19) === timestamp &&
    parsed.toISOString().slice(20, 23) === milliseconds
  );
};

const cursorPayloadSchema = z.strictObject({
  version: z.literal(1),
  createdAt: z
    .string()
    .regex(CURSOR_TIMESTAMP_REGEX)
    .refine(isValidCursorTimestamp),
  id: z.uuid(),
  filterFingerprint: z.string().regex(/^[a-f0-9]{64}$/u),
  signature: z.string().regex(/^[a-f0-9]{64}$/u),
});

export const publicListingsQuerySchema = z.strictObject({
  cursor: z
    .string()
    .min(1)
    .max(CURSOR_TOKEN_MAX_LENGTH)
    .regex(CURSOR_TOKEN_REGEX)
    .optional(),
  limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(DEFAULT_LIMIT),
  type: z.enum(["paid", "free"]).optional(),
  category: z
    .enum([
      "bahan_sisa_produksi",
      "barang_berlebih",
      "barang_bekas_layak_pakai",
    ])
    .optional(),
  regencyId: z.string().trim().min(1).max(MAX_REGION_ID_LENGTH).optional(),
  districtId: z.string().trim().min(1).max(MAX_REGION_ID_LENGTH).optional(),
  q: z.string().trim().max(MAX_QUERY_LENGTH).optional(),
  sort: z.enum(["newest"]).default("newest"),
});

export type PublicListingsQuery = z.infer<typeof publicListingsQuerySchema>;

export interface PublicListingItem {
  id: string;
  title: string;
  category: ListingCategory;
  listingType: ListingType;
  stockQuantity: number;
  unit: string;
  pricePerUnit: number | null;
  location: {
    regencyName: string;
    districtName: string;
  };
  thumbnailUrl: string | null;
  supplier: {
    businessName: string;
    businessType: BusinessType;
    isVerified: boolean;
  };
}

export interface PublicListingsResult {
  data: PublicListingItem[];
  meta: {
    limit: number;
    hasNextPage: boolean;
    nextCursor: string | null;
  };
}

const PUBLIC_LISTINGS_BUCKET = "public-listings";

const buildThumbnailUrl = (storageKey: string | undefined) => {
  if (storageKey === undefined || storageKey === "") {
    return null;
  }

  const normalizedStorageKey = storageKey.replace(/^\/+/, "");
  const configuredBase = process.env.PUBLIC_STORAGE_BASE_URL?.trim();

  if (configuredBase !== undefined && configuredBase.length > 0) {
    return `${configuredBase.replace(/\/+$/u, "")}/${normalizedStorageKey}`;
  }

  const projectUrl = getSupabaseProjectUrl();

  if (projectUrl !== null) {
    return `${projectUrl}/storage/v1/object/public/${PUBLIC_LISTINGS_BUCKET}/${normalizedStorageKey}`;
  }

  return `/local-storage/public-listings/${normalizedStorageKey}`;
};

const toSafePriceNumber = (value: bigint | null) => {
  if (value === null) {
    return null;
  }

  if (value.toString().startsWith("-") || value > MAX_SAFE_PRICE) {
    throw new Error("pricePerUnit exceeds safe integer range");
  }

  return Number(value);
};

const validateRegionFilters = async (
  regencyId: string | undefined,
  districtId: string | undefined,
) => {
  if (regencyId !== undefined) {
    const regency = await findActiveRegencyById(regencyId);

    if (regency === null) {
      throw new PublicListingsValidationError(
        "Kabupaten/kota tidak ditemukan atau tidak aktif.",
      );
    }
  }

  if (districtId !== undefined) {
    const district = await findActiveDistrictById(districtId, regencyId);

    if (district === null) {
      throw new PublicListingsValidationError(
        "Kecamatan tidak ditemukan, tidak aktif, atau tidak sesuai " +
          "dengan kabupaten/kota.",
      );
    }
  }
};

const getFilterFingerprint = (query: PublicListingsQuery) =>
  createHash("sha256")
    .update(
      JSON.stringify({
        type: query.type ?? null,
        category: query.category ?? null,
        regencyId: query.regencyId ?? null,
        districtId: query.districtId ?? null,
        q: query.q?.trim() || null,
        sort: query.sort,
      }),
    )
    .digest("hex");

type UnsignedCursorPayload = Omit<
  z.infer<typeof cursorPayloadSchema>,
  "signature"
>;

const getCursorSigningSecret = () => {
  const secret = process.env.BETTER_AUTH_SECRET;

  if (secret === undefined || Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("BETTER_AUTH_SECRET must contain at least 32 bytes.");
  }

  return secret;
};

const signCursorPayload = (payload: UnsignedCursorPayload, secret: string) =>
  createHmac("sha256", secret).update(JSON.stringify(payload)).digest("hex");

const decodeCursor = (
  token: string,
  filterFingerprint: string,
): PublicListingCursorPosition => {
  const secret = getCursorSigningSecret();

  try {
    const decoded = Buffer.from(token, "base64url").toString("utf8");

    if (Buffer.from(decoded, "utf8").toString("base64url") !== token) {
      throw new Error("Non-canonical cursor");
    }

    const payload = cursorPayloadSchema.safeParse(
      JSON.parse(decoded) as unknown,
    );

    if (
      !payload.success ||
      payload.data.filterFingerprint !== filterFingerprint
    ) {
      throw new Error("Invalid cursor");
    }

    const { signature, ...unsignedPayload } = payload.data;
    const expectedSignature = signCursorPayload(unsignedPayload, secret);
    const suppliedSignature = Buffer.from(signature, "hex");
    const expectedSignatureBuffer = Buffer.from(expectedSignature, "hex");

    if (!timingSafeEqual(suppliedSignature, expectedSignatureBuffer)) {
      throw new Error("Invalid cursor signature");
    }

    return {
      createdAt: payload.data.createdAt,
      id: payload.data.id,
    };
  } catch {
    throw new PublicListingsValidationError(
      "Cursor tidak valid atau tidak sesuai dengan filter pencarian.",
    );
  }
};

const encodeCursor = (
  position: PublicListingCursorPosition,
  filterFingerprint: string,
) => {
  const payload: UnsignedCursorPayload = {
    version: 1,
    createdAt: position.createdAt,
    id: position.id,
    filterFingerprint,
  };
  const signature = signCursorPayload(payload, getCursorSigningSecret());

  return Buffer.from(
    JSON.stringify({ ...payload, signature }),
    "utf8",
  ).toString("base64url");
};

export const getPublicListings = async (
  query: PublicListingsQuery,
): Promise<PublicListingsResult> => {
  await validateRegionFilters(query.regencyId, query.districtId);

  const filterFingerprint = getFilterFingerprint(query);
  const cursor =
    query.cursor === undefined
      ? undefined
      : decodeCursor(query.cursor, filterFingerprint);

  const result = await findPublicListings({
    cursor,
    limit: query.limit,
    type: query.type,
    category: query.category,
    regencyId: query.regencyId,
    districtId: query.districtId,
    q: query.q,
  });

  const data: PublicListingItem[] = result.listings.map((item) => {
    const profile = item.supplier.supplierProfile;
    const activeSubmission = profile?.activeSubmission;

    return {
      id: item.id,
      title: item.title,
      category: item.category,
      listingType: item.listingType,
      stockQuantity: item.stockQuantity,
      unit: item.unit,
      pricePerUnit: toSafePriceNumber(item.pricePerUnit),
      location: {
        regencyName: item.regency.name,
        districtName: item.district.name,
      },
      thumbnailUrl: buildThumbnailUrl(item.photos[0]?.storageKey),
      supplier: {
        businessName: activeSubmission?.businessName ?? "",
        businessType: activeSubmission?.businessType ?? "lainnya",
        isVerified: profile?.verificationStatus === "verified",
      },
    };
  });

  const hasNextPage = result.hasNextPage && result.nextCursorPosition !== null;
  const nextCursor =
    hasNextPage && result.nextCursorPosition !== null
      ? encodeCursor(result.nextCursorPosition, filterFingerprint)
      : null;

  return {
    data,
    meta: {
      limit: query.limit,
      hasNextPage,
      nextCursor,
    },
  };
};
