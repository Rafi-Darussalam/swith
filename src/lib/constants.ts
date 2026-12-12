export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export const SESSION_IDLE_TIMEOUT_SECONDS = 60 * 60 * 24 * 7;
export const SESSION_UPDATE_AGE_SECONDS = 60 * 60 * 24;

export const RATE_LIMITS = {
  signUp: { limit: 5, windowSeconds: 15 * 60 },
  signIn: { limit: 5, windowSeconds: 15 * 60 },
  fileUpload: { limit: 10, windowSeconds: 10 * 60 },
} as const;

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
export const VERIFICATION_MIN_FILES = 1;
export const VERIFICATION_MAX_FILES = 3;
export const LISTING_MIN_PHOTOS = 1;
export const LISTING_MAX_PHOTOS = 5;

export const LISTING_MIN_STOCK = 1;
export const LISTING_MAX_STOCK = 1_000_000;
export const LISTING_MAX_PRICE = 1_000_000_000;

export const REJECTION_REASON_MIN_LENGTH = 10;
export const REJECTION_REASON_MAX_LENGTH = 500;

export const STORAGE_BUCKETS = {
  verification: "private-verification",
  listingPhotos: "public-listings",
} as const;

export const PUBLIC_REGISTER_ROLES = ["pemasok", "peminta"] as const;
export type PublicRegisterRole = (typeof PUBLIC_REGISTER_ROLES)[number];

export const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "no-store, private",
} as const;
