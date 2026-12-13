import { z } from "zod";

export const ALLOWED_REGISTRATION_ROLES = ["pemasok", "peminta"] as const;

export type RegistrationRole = (typeof ALLOWED_REGISTRATION_ROLES)[number];

export const USER_ROLES = ["pemasok", "peminta", "admin"] as const;

export type AppUserRole = (typeof USER_ROLES)[number];

export const SUPPLIER_VERIFICATION_STATUSES = [
  "unsubmitted",
  "pending",
  "verified",
  "rejected",
] as const;

export type SupplierVerificationStatus =
  (typeof SUPPLIER_VERIFICATION_STATUSES)[number];

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
const EMAIL_MAX_LENGTH = 255;
const NAME_MAX_LENGTH = 100;

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export const deriveDefaultUserName = (normalizedEmail: string) => {
  const localPart = normalizedEmail.split("@")[0]?.trim() ?? "";

  if (localPart.length === 0) {
    return "Pengguna Swith";
  }

  return localPart.slice(0, NAME_MAX_LENGTH);
};

/**
 * Canonical registration payload schema shared by the UI and auth route.
 * Keep confirmation-only fields in registerFormSchema, not in this API schema.
 */
export const registerSchema = z.strictObject({
  email: z
    .string({ error: "Email wajib diisi." })
    .transform(normalizeEmail)
    .pipe(
      z
        .email({ error: "Format email tidak valid." })
        .max(EMAIL_MAX_LENGTH, { error: "Email terlalu panjang." })
    ),
  password: z
    .string({ error: "Kata sandi wajib diisi." })
    .min(PASSWORD_MIN_LENGTH, {
      error: `Kata sandi minimal ${PASSWORD_MIN_LENGTH} karakter.`,
    })
    .max(PASSWORD_MAX_LENGTH, {
      error: `Kata sandi maksimal ${PASSWORD_MAX_LENGTH} karakter.`,
    }),
  role: z.enum(ALLOWED_REGISTRATION_ROLES, {
    error: "Peran hanya boleh Pemasok atau Peminta.",
  }),
  name: z
    .string()
    .trim()
    .min(1, { error: "Nama tidak boleh kosong." })
    .max(NAME_MAX_LENGTH, {
      error: `Nama maksimal ${NAME_MAX_LENGTH} karakter.`,
    })
    .optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;

export const registerFormSchema = registerSchema
  .extend({
    confirmPassword: z.string().min(1, "Konfirmasi kata sandi wajib diisi."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Konfirmasi kata sandi tidak cocok.",
    path: ["confirmPassword"],
  });

export type RegisterFormInput = z.infer<typeof registerFormSchema>;

export const loginSchema = z.strictObject({
  email: z
    .string({ error: "Email wajib diisi." })
    .transform(normalizeEmail)
    .pipe(
      z
        .email({ error: "Format email tidak valid." })
        .max(EMAIL_MAX_LENGTH, { error: "Email terlalu panjang." })
    ),
  password: z
    .string({ error: "Kata sandi wajib diisi." })
    .min(1, { error: "Kata sandi wajib diisi." })
    .max(PASSWORD_MAX_LENGTH, {
      error: `Kata sandi maksimal ${PASSWORD_MAX_LENGTH} karakter.`,
    }),
  callbackURL: z.string().optional(),
  rememberMe: z.boolean().optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;

export interface PostLoginRedirectInput {
  callbackUrl?: string | null;
  role: AppUserRole;
  supplierVerificationStatus?: SupplierVerificationStatus | null;
}

const ASCII_CONTROL_MAX = 31;
const ASCII_DEL = 127;

const hasControlCharacter = (value: string) => {
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;

    if (code <= ASCII_CONTROL_MAX || code === ASCII_DEL) {
      return true;
    }
  }

  return false;
};

const BLOCKED_REDIRECT_PREFIXES = ["/api", "/login", "/register"];

const UNVERIFIED_SUPPLIER_ALLOWED_PREFIXES = [
  "/supplier/verification-status",
  "/profile",
];

const VERIFIED_SUPPLIER_ALLOWED_PREFIXES = [
  "/supplier",
  "/profile",
  "/listings",
  "/notifications",
];

const REQUESTER_ALLOWED_PREFIXES = [
  "/listings",
  "/profile",
  "/orders",
  "/free-requests",
  "/notifications",
];

const ADMIN_ALLOWED_PREFIXES = ["/admin", "/listings", "/notifications"];

const matchesPathPrefix = (pathname: string, prefixes: readonly string[]) =>
  prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

export const getDefaultRedirectPath = (
  role: AppUserRole,
  supplierVerificationStatus?: SupplierVerificationStatus | null
) => {
  if (role === "admin") {
    return "/admin/verifications";
  }

  if (role === "pemasok") {
    return supplierVerificationStatus === "verified"
      ? "/supplier/listings"
      : "/supplier/verification-status";
  }

  return "/listings";
};

export const resolvePostLoginRedirect = (input: PostLoginRedirectInput) => {
  const defaultPath = getDefaultRedirectPath(
    input.role,
    input.supplierVerificationStatus
  );

  const rawCallback = input.callbackUrl?.trim();

  if (rawCallback === undefined || rawCallback.length === 0) {
    return defaultPath;
  }

  if (
    !rawCallback.startsWith("/") ||
    rawCallback.startsWith("//") ||
    rawCallback.includes("\\") ||
    hasControlCharacter(rawCallback)
  ) {
    return defaultPath;
  }

  let parsedUrl: URL;

  try {
    parsedUrl = new URL(rawCallback, "http://swith.local");
  } catch {
    return defaultPath;
  }

  if (parsedUrl.origin !== "http://swith.local") {
    return defaultPath;
  }

  const { pathname } = parsedUrl;

  if (matchesPathPrefix(pathname, BLOCKED_REDIRECT_PREFIXES)) {
    return defaultPath;
  }

  if (input.role === "admin") {
    return matchesPathPrefix(pathname, ADMIN_ALLOWED_PREFIXES)
      ? `${pathname}${parsedUrl.search}`
      : defaultPath;
  }

  if (input.role === "pemasok") {
    const allowedPrefixes =
      input.supplierVerificationStatus === "verified"
        ? VERIFIED_SUPPLIER_ALLOWED_PREFIXES
        : UNVERIFIED_SUPPLIER_ALLOWED_PREFIXES;

    return matchesPathPrefix(pathname, allowedPrefixes)
      ? `${pathname}${parsedUrl.search}`
      : defaultPath;
  }

  return matchesPathPrefix(pathname, REQUESTER_ALLOWED_PREFIXES)
    ? `${pathname}${parsedUrl.search}`
    : defaultPath;
};
