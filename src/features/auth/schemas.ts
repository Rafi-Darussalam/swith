import { z } from "zod";

import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PUBLIC_REGISTER_ROLES,
} from "@/lib/constants";

export const signUpSchema = z.strictObject({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Email wajib diisi")
    .pipe(z.email("Format email tidak valid")),
  // SR-011: do not trim or alter password; allow spaces and Unicode up to 128 chars.
  password: z
    .string()
    .min(
      PASSWORD_MIN_LENGTH,
      `Kata sandi minimal ${PASSWORD_MIN_LENGTH} karakter`
    )
    .max(
      PASSWORD_MAX_LENGTH,
      `Kata sandi maksimal ${PASSWORD_MAX_LENGTH} karakter`
    ),
  name: z.string().trim().min(1).max(100).optional(),
  role: z.enum(PUBLIC_REGISTER_ROLES, {
    message: "Pilih peran Pemasok atau Peminta",
  }),
});

export type SignUpInput = z.infer<typeof signUpSchema>;

export const signInSchema = z.strictObject({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Email wajib diisi")
    .pipe(z.email("Format email tidak valid")),
  password: z
    .string()
    .min(1, "Kata sandi wajib diisi")
    .max(PASSWORD_MAX_LENGTH, "Email atau kata sandi salah."),
});

export type SignInInput = z.infer<typeof signInSchema>;
