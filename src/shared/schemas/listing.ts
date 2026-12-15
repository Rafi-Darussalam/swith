import { z } from "zod";

export const LISTING_CATEGORIES = [
  "bahan_sisa_produksi",
  "barang_berlebih",
  "barang_bekas_layak_pakai",
  "bahan_sisa_makanan",
] as const;

export type ListingCategory = (typeof LISTING_CATEGORIES)[number];

export const FOOD_USAGES = [
  "konsumsi_manusia",
  "olahan_lanjut",
  "pakan_atau_kompos",
] as const;

export type FoodUsage = (typeof FOOD_USAGES)[number];

export const FOOD_STORAGE_CONDITIONS = [
  "suhu_ruang",
  "chiller",
  "freezer",
] as const;

export type FoodStorageCondition = (typeof FOOD_STORAGE_CONDITIONS)[number];

export const FOOD_PACKAGING_CONDITIONS = [
  "tersegel",
  "repack",
  "curah",
] as const;

export type FoodPackagingCondition = (typeof FOOD_PACKAGING_CONDITIONS)[number];

export const FOOD_HALAL_STATUSES = [
  "halal",
  "non_halal",
  "tidak_diketahui",
] as const;

export type FoodHalalStatus = (typeof FOOD_HALAL_STATUSES)[number];

export const LISTING_TYPES = ["paid", "free"] as const;

export type ListingType = (typeof LISTING_TYPES)[number];

export const LISTING_STATUSES = ["active", "out_of_stock", "closed"] as const;

export type ListingStatus = (typeof LISTING_STATUSES)[number];

export const LISTING_PHOTO_MIME_TYPES = ["image/jpeg", "image/png"] as const;

export type ListingPhotoMimeType = (typeof LISTING_PHOTO_MIME_TYPES)[number];

export const LISTING_TITLE_MIN_LENGTH = 3;
export const LISTING_TITLE_MAX_LENGTH = 150;
export const LISTING_DESCRIPTION_MIN_LENGTH = 10;
export const LISTING_DESCRIPTION_MAX_LENGTH = 2000;
export const LISTING_UNIT_MIN_LENGTH = 1;
export const LISTING_UNIT_MAX_LENGTH = 30;
export const LISTING_STOCK_MIN = 1;
export const LISTING_STOCK_MAX = 1_000_000;
export const LISTING_PRICE_MIN = 1;
export const LISTING_PRICE_MAX = 1_000_000_000;
export const LISTING_PHOTO_MIN_COUNT = 1;
export const LISTING_PHOTO_MAX_COUNT = 5;
export const LISTING_PHOTO_MAX_SIZE_BYTES = 4 * 1024 * 1024;
export const FOOD_PICKUP_WINDOW_MIN_LENGTH = 3;
export const FOOD_PICKUP_WINDOW_MAX_LENGTH = 120;
export const FOOD_EXPIRES_MIN_LEAD_MINUTES = 60;
export const FOOD_EXPIRES_MIN_LEAD_MS =
  FOOD_EXPIRES_MIN_LEAD_MINUTES * 60 * 1000;

const REGION_ID_MAX_LENGTH = 16;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

const LISTING_STORAGE_KEY_REGEX =
  /^listings\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|png)$/u;

export const listingPhotoInputSchema = z.strictObject({
  storageKey: z
    .string()
    .trim()
    .regex(LISTING_STORAGE_KEY_REGEX, "Kunci penyimpanan foto tidak valid"),
  mimeType: z.enum(LISTING_PHOTO_MIME_TYPES, {
    message: "Format foto hanya boleh JPG atau PNG",
  }),
  sizeBytes: z
    .number()
    .int("Ukuran foto tidak valid")
    .min(1, "Ukuran foto tidak valid")
    .max(LISTING_PHOTO_MAX_SIZE_BYTES, "Ukuran foto maksimal 4 MB"),
});

export type ListingPhotoInput = z.infer<typeof listingPhotoInputSchema>;

const foodFieldsSchemaShape = {
  foodUsage: z
    .enum(FOOD_USAGES, {
      message: "Pilih peruntukan bahan sisa makanan",
    })
    .nullable()
    .optional(),
  foodExpiresAt: z.iso
    .datetime({
      offset: true,
      message: "Format tanggal & jam batas layak tidak valid",
    })
    .nullable()
    .optional(),
  foodStorageCondition: z
    .enum(FOOD_STORAGE_CONDITIONS, {
      message: "Pilih kondisi penyimpanan makanan",
    })
    .nullable()
    .optional(),
  foodPackagingCondition: z
    .enum(FOOD_PACKAGING_CONDITIONS, {
      message: "Pilih kondisi kemasan makanan",
    })
    .nullable()
    .optional(),
  foodHalalStatus: z
    .enum(FOOD_HALAL_STATUSES, {
      message: "Pilih status halal makanan",
    })
    .nullable()
    .optional(),
  foodPickupWindow: z
    .string()
    .trim()
    .min(
      FOOD_PICKUP_WINDOW_MIN_LENGTH,
      "Jadwal/batas pengambilan minimal 3 karakter",
    )
    .max(
      FOOD_PICKUP_WINDOW_MAX_LENGTH,
      "Jadwal/batas pengambilan maksimal 120 karakter",
    )
    .nullable()
    .optional(),
  foodSafetyConfirmed: z.boolean().nullable().optional(),
};

interface ListingValidationCandidate {
  category: ListingCategory;
  listingType: ListingType;
  pricePerUnit?: number | null;
  foodUsage?: FoodUsage | null;
  foodExpiresAt?: string | null;
  foodStorageCondition?: FoodStorageCondition | null;
  foodPackagingCondition?: FoodPackagingCondition | null;
  foodHalalStatus?: FoodHalalStatus | null;
  foodPickupWindow?: string | null;
  foodSafetyConfirmed?: boolean | null;
}

const validatePriceRule = (
  value: ListingValidationCandidate,
  ctx: z.RefinementCtx,
) => {
  if (value.listingType === "paid") {
    if (value.pricePerUnit === null || value.pricePerUnit === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["pricePerUnit"],
        message: "Harga per satuan wajib diisi untuk barang berbayar",
      });
    }

    return;
  }

  if (value.pricePerUnit !== null && value.pricePerUnit !== undefined) {
    ctx.addIssue({
      code: "custom",
      path: ["pricePerUnit"],
      message: "Barang gratis tidak boleh memiliki harga",
    });
  }
};

const validateNonFoodCategoryRules = (
  value: ListingValidationCandidate,
  ctx: z.RefinementCtx,
) => {
  const disallowedFields: {
    key: keyof ListingValidationCandidate;
    isPresent: boolean;
  }[] = [
    { key: "foodUsage", isPresent: value.foodUsage != null },
    { key: "foodExpiresAt", isPresent: value.foodExpiresAt != null },
    {
      key: "foodStorageCondition",
      isPresent: value.foodStorageCondition != null,
    },
    {
      key: "foodPackagingCondition",
      isPresent: value.foodPackagingCondition != null,
    },
    { key: "foodHalalStatus", isPresent: value.foodHalalStatus != null },
    { key: "foodPickupWindow", isPresent: value.foodPickupWindow != null },
    {
      key: "foodSafetyConfirmed",
      isPresent: value.foodSafetyConfirmed === true,
    },
  ];

  for (const field of disallowedFields) {
    if (field.isPresent) {
      ctx.addIssue({
        code: "custom",
        path: [field.key],
        message:
          "Informasi khusus makanan hanya diperbolehkan untuk kategori Bahan Sisa Makanan / Berlebih",
      });
    }
  }
};

const validateFoodCategoryRules = (
  value: ListingValidationCandidate,
  ctx: z.RefinementCtx,
) => {
  if (value.foodUsage === null || value.foodUsage === undefined) {
    ctx.addIssue({
      code: "custom",
      path: ["foodUsage"],
      message: "Peruntukan bahan sisa makanan wajib dipilih",
    });
  }

  if (value.foodExpiresAt === null || value.foodExpiresAt === undefined) {
    ctx.addIssue({
      code: "custom",
      path: ["foodExpiresAt"],
      message: "Batas waktu layak wajib diisi",
    });
  } else {
    const expiresAtMs = Date.parse(value.foodExpiresAt);
    const minAllowedMs = Date.now() + FOOD_EXPIRES_MIN_LEAD_MS;

    if (Number.isNaN(expiresAtMs) || expiresAtMs < minAllowedMs) {
      ctx.addIssue({
        code: "custom",
        path: ["foodExpiresAt"],
        message: "Batas waktu layak minimal 1 jam dari waktu sekarang",
      });
    }
  }

  if (
    value.foodStorageCondition === null ||
    value.foodStorageCondition === undefined
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["foodStorageCondition"],
      message: "Kondisi penyimpanan makanan wajib dipilih",
    });
  }

  if (
    value.foodPackagingCondition === null ||
    value.foodPackagingCondition === undefined
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["foodPackagingCondition"],
      message: "Kondisi kemasan makanan wajib dipilih",
    });
  }

  if (value.foodHalalStatus === null || value.foodHalalStatus === undefined) {
    ctx.addIssue({
      code: "custom",
      path: ["foodHalalStatus"],
      message: "Status halal makanan wajib dipilih",
    });
  }

  if (value.foodPickupWindow === null || value.foodPickupWindow === undefined) {
    ctx.addIssue({
      code: "custom",
      path: ["foodPickupWindow"],
      message: "Jadwal atau batas pengambilan wajib diisi",
    });
  }

  if (
    value.foodUsage === "konsumsi_manusia" &&
    value.foodSafetyConfirmed !== true
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["foodSafetyConfirmed"],
      message:
        "Deklarasi kelayakan dan higienitas wajib dicentang untuk makanan layak konsumsi manusia",
    });
  }
};

const validateListingBusinessRules = (
  value: ListingValidationCandidate,
  ctx: z.RefinementCtx,
) => {
  validatePriceRule(value, ctx);

  if (value.category === "bahan_sisa_makanan") {
    validateFoodCategoryRules(value, ctx);

    return;
  }

  validateNonFoodCategoryRules(value, ctx);
};

export const createListingSchema = z
  .strictObject({
    category: z.enum(LISTING_CATEGORIES, {
      message: "Pilih jenis barang",
    }),
    listingType: z.enum(LISTING_TYPES, {
      message: "Pilih tipe penawaran (jual atau gratis)",
    }),
    title: z
      .string()
      .trim()
      .min(LISTING_TITLE_MIN_LENGTH, "Nama barang minimal 3 karakter")
      .max(LISTING_TITLE_MAX_LENGTH, "Nama barang maksimal 150 karakter"),
    description: z
      .string()
      .trim()
      .min(
        LISTING_DESCRIPTION_MIN_LENGTH,
        "Deskripsi barang minimal 10 karakter",
      )
      .max(
        LISTING_DESCRIPTION_MAX_LENGTH,
        "Deskripsi barang maksimal 2000 karakter",
      ),
    stockQuantity: z
      .number({ message: "Jumlah stok wajib berupa angka" })
      .int("Jumlah stok harus berupa bilangan bulat")
      .min(LISTING_STOCK_MIN, "Jumlah stok minimal 1")
      .max(LISTING_STOCK_MAX, "Jumlah stok maksimal 1.000.000"),
    unit: z
      .string()
      .trim()
      .min(LISTING_UNIT_MIN_LENGTH, "Satuan barang wajib diisi")
      .max(LISTING_UNIT_MAX_LENGTH, "Satuan barang maksimal 30 karakter"),
    pricePerUnit: z
      .number({ message: "Harga per satuan wajib berupa angka" })
      .int("Harga per satuan harus berupa bilangan bulat (Rupiah)")
      .min(LISTING_PRICE_MIN, "Harga per satuan minimal Rp1")
      .max(LISTING_PRICE_MAX, "Harga per satuan maksimal Rp1.000.000.000")
      .nullable()
      .optional(),
    regencyId: z
      .string()
      .trim()
      .min(1, "Kota/kabupaten wajib dipilih")
      .max(REGION_ID_MAX_LENGTH, "Kota/kabupaten tidak valid"),
    districtId: z
      .string()
      .trim()
      .min(1, "Kecamatan wajib dipilih")
      .max(REGION_ID_MAX_LENGTH, "Kecamatan tidak valid"),
    photos: z
      .array(listingPhotoInputSchema)
      .min(LISTING_PHOTO_MIN_COUNT, "Unggah minimal 1 foto barang")
      .max(LISTING_PHOTO_MAX_COUNT, "Maksimal 5 foto barang"),
    ...foodFieldsSchemaShape,
  })
  .superRefine(validateListingBusinessRules);

export type CreateListingInput = z.infer<typeof createListingSchema>;

export const updateListingSchema = z
  .strictObject({
    listingId: z.string().trim().regex(UUID_REGEX, "ID postingan tidak valid"),
    expectedVersion: z
      .number({ message: "Versi postingan wajib berupa angka" })
      .int("Versi postingan tidak valid")
      .min(1, "Versi postingan tidak valid"),
    category: z.enum(LISTING_CATEGORIES, {
      message: "Pilih jenis barang",
    }),
    listingType: z.enum(LISTING_TYPES, {
      message: "Pilih tipe penawaran (jual atau gratis)",
    }),
    title: z
      .string()
      .trim()
      .min(LISTING_TITLE_MIN_LENGTH, "Nama barang minimal 3 karakter")
      .max(LISTING_TITLE_MAX_LENGTH, "Nama barang maksimal 150 karakter"),
    description: z
      .string()
      .trim()
      .min(
        LISTING_DESCRIPTION_MIN_LENGTH,
        "Deskripsi barang minimal 10 karakter",
      )
      .max(
        LISTING_DESCRIPTION_MAX_LENGTH,
        "Deskripsi barang maksimal 2000 karakter",
      ),
    stockQuantity: z
      .number({ message: "Jumlah stok wajib berupa angka" })
      .int("Jumlah stok harus berupa bilangan bulat")
      .min(0, "Jumlah stok tidak boleh negatif")
      .max(LISTING_STOCK_MAX, "Jumlah stok maksimal 1.000.000"),
    unit: z
      .string()
      .trim()
      .min(LISTING_UNIT_MIN_LENGTH, "Satuan barang wajib diisi")
      .max(LISTING_UNIT_MAX_LENGTH, "Satuan barang maksimal 30 karakter"),
    pricePerUnit: z
      .number({ message: "Harga per satuan wajib berupa angka" })
      .int("Harga per satuan harus berupa bilangan bulat (Rupiah)")
      .min(LISTING_PRICE_MIN, "Harga per satuan minimal Rp1")
      .max(LISTING_PRICE_MAX, "Harga per satuan maksimal Rp1.000.000.000")
      .nullable()
      .optional(),
    regencyId: z
      .string()
      .trim()
      .min(1, "Kota/kabupaten wajib dipilih")
      .max(REGION_ID_MAX_LENGTH, "Kota/kabupaten tidak valid"),
    districtId: z
      .string()
      .trim()
      .min(1, "Kecamatan wajib dipilih")
      .max(REGION_ID_MAX_LENGTH, "Kecamatan tidak valid"),
    photos: z
      .array(listingPhotoInputSchema)
      .min(LISTING_PHOTO_MIN_COUNT, "Unggah minimal 1 foto barang")
      .max(LISTING_PHOTO_MAX_COUNT, "Maksimal 5 foto barang"),
    ...foodFieldsSchemaShape,
  })
  .superRefine(validateListingBusinessRules);

export type UpdateListingInput = z.infer<typeof updateListingSchema>;

export const closeListingSchema = z.strictObject({
  listingId: z.string().trim().regex(UUID_REGEX, "ID postingan tidak valid"),
});

export type CloseListingInput = z.infer<typeof closeListingSchema>;
