import { z } from "zod";

import {
  VERIFICATION_MAX_FILES,
  VERIFICATION_MIN_FILES,
} from "@/lib/constants";

const STRIP_SEPARATORS_REGEX = /[\s-]+/g;
const WHATSAPP_PATTERN = /^(?:08|\+62|62)\d+$/;

export const BUSINESS_TYPES = [
  "pabrik",
  "toko",
  "bengkel",
  "lainnya",
] as const;

export const REQUESTER_TYPES = [
  "umkm",
  "pengrajin",
  "pengepul",
  "lainnya",
] as const;

// US-103: Indonesian WhatsApp starting with 08, +62, or 62; 10-14 digits excluding spaces/hyphens; stored uniformly as 62...
export const normalizeIndonesianWhatsapp = (raw: string): string | null => {
  const compact = raw.trim().replace(STRIP_SEPARATORS_REGEX, "");
  if (!WHATSAPP_PATTERN.test(compact)) {
    return null;
  }

  const digitsOnly = compact.startsWith("+") ? compact.slice(1) : compact;
  if (digitsOnly.length < 10 || digitsOnly.length > 14) {
    return null;
  }

  if (digitsOnly.startsWith("08")) {
    return `62${digitsOnly.slice(1)}`;
  }

  return digitsOnly;
};

const whatsappSchema = z
  .string()
  .trim()
  .min(1, "Nomor WhatsApp wajib diisi")
  .transform((value, ctx) => {
    const normalized = normalizeIndonesianWhatsapp(value);
    if (!normalized) {
      ctx.addIssue({
        code: "custom",
        message:
          "Nomor WhatsApp Indonesia harus diawali 08, +62, atau 62 dengan panjang 10–14 digit",
      });
      return z.NEVER;
    }
    return normalized;
  });

export const supplierProfileSchema = z.strictObject({
  businessName: z
    .string()
    .trim()
    .min(2, "Nama usaha minimal 2 karakter")
    .max(100, "Nama usaha maksimal 100 karakter"),
  businessType: z.enum(BUSINESS_TYPES, {
    message: "Pilih jenis usaha yang valid",
  }),
  regencyId: z.string().trim().min(1, "Kota/kabupaten wajib dipilih").max(16),
  districtId: z.string().trim().min(1, "Kecamatan wajib dipilih").max(16),
  whatsappNumber: whatsappSchema,
  payoutChannel: z
    .string()
    .trim()
    .min(2, "Bank / kanal pencairan wajib diisi")
    .max(50, "Bank / kanal pencairan maksimal 50 karakter"),
  payoutAccountNumber: z
    .string()
    .trim()
    .min(4, "Nomor rekening pencairan minimal 4 karakter")
    .max(50, "Nomor rekening pencairan maksimal 50 karakter"),
  payoutAccountHolder: z
    .string()
    .trim()
    .min(2, "Nama pemilik rekening minimal 2 karakter")
    .max(100, "Nama pemilik rekening maksimal 100 karakter"),
  fileIds: z
    .array(z.uuid("ID berkas tidak valid"))
    .min(
      VERIFICATION_MIN_FILES,
      `Minimal ${VERIFICATION_MIN_FILES} berkas pendukung wajib diunggah`
    )
    .max(
      VERIFICATION_MAX_FILES,
      `Maksimal ${VERIFICATION_MAX_FILES} berkas pendukung`
    )
    .refine((ids) => new Set(ids).size === ids.length, {
      message: "Daftar berkas tidak boleh mengandung duplikat",
    }),
});

export type SupplierProfileInput = z.infer<typeof supplierProfileSchema>;

export const requesterProfileSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .min(2, "Nama minimal 2 karakter")
    .max(100, "Nama maksimal 100 karakter"),
  requesterType: z.enum(REQUESTER_TYPES, {
    message: "Pilih jenis peminta yang valid",
  }),
  regencyId: z.string().trim().min(1, "Kota/kabupaten wajib dipilih").max(16),
  districtId: z.string().trim().min(1, "Kecamatan wajib dipilih").max(16),
  whatsappNumber: whatsappSchema,
});

export type RequesterProfileInput = z.infer<typeof requesterProfileSchema>;
