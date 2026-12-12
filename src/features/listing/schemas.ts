import { z } from "zod";

import {
  LISTING_MAX_PHOTOS,
  LISTING_MAX_PRICE,
  LISTING_MAX_STOCK,
  LISTING_MIN_PHOTOS,
  LISTING_MIN_STOCK,
  MAX_UPLOAD_BYTES,
} from "@/lib/constants";

export const LISTING_CATEGORIES = [
  "bahan_sisa_produksi",
  "barang_berlebih",
  "barang_bekas_layak_pakai",
] as const;

export const LISTING_TYPES = ["paid", "free"] as const;

export const listingPhotoInputSchema = z.strictObject({
  storageKey: z.string().trim().min(1, "Kunci foto wajib diisi").max(255),
  mimeType: z.enum(["image/jpeg", "image/png"], {
    message: "Foto barang hanya boleh berformat JPG atau PNG",
  }),
  sizeBytes: z
    .number()
    .int()
    .min(1, "Ukuran foto tidak valid")
    .max(MAX_UPLOAD_BYTES, "Ukuran foto maksimal 4 MB"),
});

export type ListingPhotoInput = z.infer<typeof listingPhotoInputSchema>;

const uniquePhotosSchema = z
  .array(listingPhotoInputSchema)
  .min(
    LISTING_MIN_PHOTOS,
    `Minimal ${LISTING_MIN_PHOTOS} foto barang wajib diunggah`
  )
  .max(LISTING_MAX_PHOTOS, `Maksimal ${LISTING_MAX_PHOTOS} foto barang`)
  .refine(
    (items) => new Set(items.map((item) => item.storageKey)).size === items.length,
    { message: "Daftar foto tidak boleh mengandung duplikat" }
  );

export const createListingSchema = z
  .strictObject({
    category: z.enum(LISTING_CATEGORIES, {
      message: "Pilih kategori barang yang valid",
    }),
    listingType: z.enum(LISTING_TYPES, {
      message: "Pilih jenis transaksi jual atau gratis",
    }),
    title: z
      .string()
      .trim()
      .min(3, "Nama barang minimal 3 karakter")
      .max(150, "Nama barang maksimal 150 karakter"),
    description: z
      .string()
      .trim()
      .min(10, "Deskripsi barang minimal 10 karakter")
      .max(3000, "Deskripsi barang maksimal 3000 karakter"),
    stockQuantity: z
      .number()
      .int("Jumlah stok harus bilangan bulat")
      .min(LISTING_MIN_STOCK, `Stok minimal ${LISTING_MIN_STOCK}`)
      .max(LISTING_MAX_STOCK, `Stok maksimal ${LISTING_MAX_STOCK}`),
    unit: z
      .string()
      .trim()
      .min(1, "Satuan barang wajib diisi")
      .max(30, "Satuan barang maksimal 30 karakter"),
    pricePerUnit: z
      .number()
      .int("Harga per satuan harus bilangan bulat")
      .min(1, "Harga per satuan minimal 1")
      .max(LISTING_MAX_PRICE, `Harga per satuan maksimal ${LISTING_MAX_PRICE}`)
      .nullable()
      .optional(),
    regencyId: z.string().trim().min(1, "Kota/kabupaten wajib dipilih").max(16),
    districtId: z.string().trim().min(1, "Kecamatan wajib dipilih").max(16),
    photos: uniquePhotosSchema,
  })
  .superRefine((data, ctx) => {
    if (data.listingType === "paid" && data.pricePerUnit == null) {
      ctx.addIssue({
        code: "custom",
        path: ["pricePerUnit"],
        message: "Harga per satuan wajib diisi untuk barang berbayar",
      });
    }

    if (data.listingType === "free" && data.pricePerUnit != null) {
      ctx.addIssue({
        code: "custom",
        path: ["pricePerUnit"],
        message: "Barang gratis tidak boleh memiliki harga per satuan",
      });
    }
  });

export type CreateListingInput = z.infer<typeof createListingSchema>;

export const updateListingSchema = z
  .strictObject({
    listingId: z.uuid("ID postingan tidak valid"),
    version: z.number().int().min(1).optional(),
    category: z.enum(LISTING_CATEGORIES).optional(),
    listingType: z.enum(LISTING_TYPES).optional(),
    title: z
      .string()
      .trim()
      .min(3, "Nama barang minimal 3 karakter")
      .max(150, "Nama barang maksimal 150 karakter")
      .optional(),
    description: z
      .string()
      .trim()
      .min(10, "Deskripsi barang minimal 10 karakter")
      .max(3000, "Deskripsi barang maksimal 3000 karakter")
      .optional(),
    stockQuantity: z
      .number()
      .int("Jumlah stok harus bilangan bulat")
      .min(0, "Stok tidak boleh negatif")
      .max(LISTING_MAX_STOCK, `Stok maksimal ${LISTING_MAX_STOCK}`)
      .optional(),
    unit: z
      .string()
      .trim()
      .min(1, "Satuan barang wajib diisi")
      .max(30, "Satuan barang maksimal 30 karakter")
      .optional(),
    pricePerUnit: z
      .number()
      .int("Harga per satuan harus bilangan bulat")
      .min(1, "Harga per satuan minimal 1")
      .max(LISTING_MAX_PRICE, `Harga per satuan maksimal ${LISTING_MAX_PRICE}`)
      .nullable()
      .optional(),
    regencyId: z.string().trim().min(1).max(16).optional(),
    districtId: z.string().trim().min(1).max(16).optional(),
    photos: uniquePhotosSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.stockQuantity !== undefined && data.version === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["version"],
        message: "Versi postingan wajib disertakan saat mengubah stok",
      });
    }

    if ((data.regencyId !== undefined) !== (data.districtId !== undefined)) {
      ctx.addIssue({
        code: "custom",
        path: ["districtId"],
        message: "Kota/kabupaten dan kecamatan harus diubah bersamaan",
      });
    }
  });

export type UpdateListingInput = z.infer<typeof updateListingSchema>;

export const closeListingSchema = z.strictObject({
  listingId: z.uuid("ID postingan tidak valid"),
});

export type CloseListingInput = z.infer<typeof closeListingSchema>;
