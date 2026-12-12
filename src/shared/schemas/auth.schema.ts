import { z } from "zod";

export const ALLOWED_REGISTRATION_ROLES = ["pemasok", "peminta"] as const;
export type RegistrationRole = (typeof ALLOWED_REGISTRATION_ROLES)[number];

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
const EMAIL_MAX_LENGTH = 255;
const NAME_MAX_LENGTH = 100;

export const normalizeEmail = (email: string): string =>
  email.trim().toLowerCase();

export const deriveDefaultUserName = (normalizedEmail: string): string => {
  const localPart = normalizedEmail.split("@")[0]?.trim() ?? "";
  if (localPart.length === 0) {
    return "Pengguna Swith";
  }
  return localPart.slice(0, NAME_MAX_LENGTH);
};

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
