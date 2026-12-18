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
const WHATSAPP_MIN_DIGITS = 10;
const WHATSAPP_MAX_DIGITS = 14;
const PROFILE_NAME_MIN_LENGTH = 2;
const PROFILE_NAME_MAX_LENGTH = 100;
export const REJECTION_REASON_MIN_LENGTH = 10;
export const REJECTION_REASON_MAX_LENGTH = 500;
const PAYOUT_CHANNEL_MAX_LENGTH = 50;
const PAYOUT_ACCOUNT_NUMBER_MAX_LENGTH = 50;
const PAYOUT_ACCOUNT_HOLDER_MAX_LENGTH = 100;

export const normalizeWhatsappNumber = (value: string) => {
  const compact = value.trim().replaceAll(WHATSAPP_STRIP_REGEX, "");

  if (compact.startsWith("+62")) {
    return compact.slice(1);
  }

  if (compact.startsWith("08")) {
    return `62${compact.slice(1)}`;
  }

  return compact;
};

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
        digits.length >= WHATSAPP_MIN_DIGITS &&
        digits.length <= WHATSAPP_MAX_DIGITS
      );
    },
    {
      message: "Nomor WhatsApp harus terdiri dari 10 sampai 14 digit",
    },
  );

const baseProfileFields = {
  name: z
    .string()
    .trim()
    .min(PROFILE_NAME_MIN_LENGTH, "Nama minimal 2 karakter")
    .max(PROFILE_NAME_MAX_LENGTH, "Nama maksimal 100 karakter"),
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
  payoutChannel: z
    .string()
    .trim()
    .max(PAYOUT_CHANNEL_MAX_LENGTH, "Kanal pencairan maksimal 50 karakter")
    .optional(),
  payoutAccountNumber: z
    .string()
    .trim()
    .max(
      PAYOUT_ACCOUNT_NUMBER_MAX_LENGTH,
      "Nomor rekening maksimal 50 karakter",
    )
    .optional(),
  payoutAccountHolder: z
    .string()
    .trim()
    .max(
      PAYOUT_ACCOUNT_HOLDER_MAX_LENGTH,
      "Nama pemilik rekening maksimal 100 karakter",
    )
    .optional(),
});

export type SupplierProfileInput = z.infer<typeof supplierProfileSchema>;

export const requesterProfileSchema = z.strictObject({
  ...baseProfileFields,
  requesterType: z.enum(REQUESTER_TYPES, {
    message: "Pilih jenis peminta",
  }),
});

export type RequesterProfileInput = z.infer<typeof requesterProfileSchema>;

export interface RequesterCompletenessCandidate {
  name: string;
  requesterType: RequesterType;
  regencyId: string;
  districtId: string;
  whatsappNumber: string;
}

export const isRequesterProfileComplete = (
  profile: RequesterCompletenessCandidate | null,
) => {
  if (profile === null) {
    return false;
  }

  return requesterProfileSchema.safeParse({
    name: profile.name,
    requesterType: profile.requesterType,
    regencyId: profile.regencyId,
    districtId: profile.districtId,
    whatsapp: profile.whatsappNumber,
  }).success;
};

export const VERIFICATION_DECISIONS = ["approve", "reject"] as const;

export type VerificationDecision = (typeof VERIFICATION_DECISIONS)[number];

export const decideSupplierVerificationSchema = z
  .strictObject({
    submissionId: z.uuid("ID pengajuan verifikasi tidak valid"),
    decision: z.enum(VERIFICATION_DECISIONS, {
      message: "Keputusan verifikasi tidak valid",
    }),
    reason: z.string().trim().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.decision !== "reject") {
      return;
    }

    const reason = value.reason ?? "";

    if (reason.length < REJECTION_REASON_MIN_LENGTH) {
      ctx.addIssue({
        code: "custom",
        path: ["reason"],
        message: "Alasan penolakan minimal 10 karakter",
      });

      return;
    }

    if (reason.length > REJECTION_REASON_MAX_LENGTH) {
      ctx.addIssue({
        code: "custom",
        path: ["reason"],
        message: "Alasan penolakan maksimal 500 karakter",
      });
    }
  });

export type DecideSupplierVerificationInput = z.infer<
  typeof decideSupplierVerificationSchema
>;
