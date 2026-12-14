import { z } from "zod";

export const LISTING_CATEGORIES = [
  "bahan_sisa_produksi",
  "barang_berlebih",
  "barang_bekas_layak_pakai",
] as const;

export type ListingCategory = (typeof LISTING_CATEGORIES)[number];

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
  })
  .superRefine((value, ctx) => {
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
  });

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
  })
  .superRefine((value, ctx) => {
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
  });

export type UpdateListingInput = z.infer<typeof updateListingSchema>;

export const closeListingSchema = z.strictObject({
  listingId: z.string().trim().regex(UUID_REGEX, "ID postingan tidak valid"),
});

export type CloseListingInput = z.infer<typeof closeListingSchema>;
