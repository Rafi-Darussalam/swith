import { z } from "zod";

export const SUPPLIER_BUSINESS_TYPES = [
  "pabrik",
  "toko",
  "bengkel",
  "lainnya",
] as const;

export type SupplierBusinessType = (typeof SUPPLIER_BUSINESS_TYPES)[number];

export const REQUESTER_TYPES = [
  "umkm",
  "pengrajin",
  "pengepul",
  "lainnya",
] as const;

export type RequesterType = (typeof REQUESTER_TYPES)[number];

const WHATSAPP_STRIP_REGEX = /[\s-]+/gu;
const WHATSAPP_PREFIX_REGEX = /^(?:08|\+?62)/u;
const WHATSAPP_DIGITS_ONLY_REGEX = /^\d+$/u;

const whatsappSchema = z
  .string()
  .trim()
  .min(1, "Nomor WhatsApp wajib diisi")
  .transform((value) => value.replaceAll(WHATSAPP_STRIP_REGEX, ""))
  .refine((value) => WHATSAPP_PREFIX_REGEX.test(value), {
    message: "Nomor WhatsApp harus diawali 08, +62, atau 62",
  })
  .refine(
    (value) => {
      const digits = value.startsWith("+") ? value.slice(1) : value;

      return (
        WHATSAPP_DIGITS_ONLY_REGEX.test(digits) &&
        digits.length >= 10 &&
        digits.length <= 14
      );
    },
    {
      message: "Nomor WhatsApp harus terdiri dari 10 sampai 14 digit",
    }
  );

const baseProfileFields = {
  name: z
    .string()
    .trim()
    .min(2, "Nama minimal 2 karakter")
    .max(100, "Nama maksimal 100 karakter"),
  regencyId: z.string().trim().min(1, "Kota/kabupaten wajib dipilih"),
  districtId: z.string().trim().min(1, "Kecamatan wajib dipilih"),
  whatsapp: whatsappSchema,
};

export const supplierProfileSchema = z.strictObject({
  ...baseProfileFields,
  businessType: z.enum(SUPPLIER_BUSINESS_TYPES, {
    message: "Pilih jenis usaha",
  }),
  verificationFileIds: z
    .array(z.string().trim().min(1))
    .min(1, "Unggah minimal 1 berkas pendukung")
    .max(3, "Maksimal 3 berkas pendukung"),
});

export type SupplierProfileInput = z.infer<typeof supplierProfileSchema>;

export const requesterProfileSchema = z.strictObject({
  ...baseProfileFields,
  requesterType: z.enum(REQUESTER_TYPES, {
    message: "Pilih jenis peminta",
  }),
});

export type RequesterProfileInput = z.infer<typeof requesterProfileSchema>;
