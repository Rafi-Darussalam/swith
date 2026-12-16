import { z } from "zod";

import {
  DUMMY_EXPLORE_LISTINGS,
  DUMMY_FOOD_EXPLORE_LISTINGS,
  type ExploreListingCategory,
} from "@/features/explore/dummy-listings";
import type { PublicListingDetail } from "@/features/listing/public-listing-detail";
import type { BusinessType } from "@/generated/prisma/enums";
import { LISTING_CATEGORIES, LISTING_TYPES } from "@/shared/schemas/listing";

export type ExploreListingDetail = Omit<PublicListingDetail, "category"> & {
  category: ExploreListingCategory;
};

export const BUSINESS_TYPE_LABELS: Record<BusinessType, string> = {
  pabrik: "Pabrik",
  toko: "Toko",
  bengkel: "Bengkel",
  lainnya: "Lainnya",
};

export const publicListingDetailResponseSchema = z.object({
  data: z.object({
    id: z.string(),
    title: z.string(),
    category: z.enum(LISTING_CATEGORIES),
    listingType: z.enum(LISTING_TYPES),
    description: z.string(),
    stockQuantity: z.number(),
    unit: z.string(),
    pricePerUnit: z.number().nullable(),
    location: z.object({
      regencyName: z.string(),
      districtName: z.string(),
    }),
    photos: z.array(z.string()),
    supplier: z.object({
      businessName: z.string(),
      businessType: z.enum(["pabrik", "toko", "bengkel", "lainnya"]),
      regencyName: z.string(),
      districtName: z.string(),
      isVerified: z.boolean(),
    }),
  }),
});

const DUMMY_DESCRIPTIONS: Record<string, string> = {
  "dummy-listing-01":
    "Kain katun combed 30s kualitas ekspor hasil surplus produksi garmen. Warna solid merata, tekstur halus, tidak berlubang, dan tersimpan rapi dalam gulungan kering di gudang pabrik. Cocok untuk konveksi kaos, totebag, maupun kebutuhan produksi UMKM tekstil.",
  "dummy-listing-02":
    "Potongan kayu jati Grade A sisa produksi furnitur dalam kondisi kering oven (kiln-dried). Serat padat dan minim mata kayu, siap diolah kembali untuk kerajinan, talenan, bingkai, atau komponen mebel kecil.",
  "dummy-listing-03":
    "Kardus kemasan polos ukuran 30×20×15 cm tipe single-wall B-flute dalam kondisi baru dan terlipat rapi. Merupakan stok berlebih dari perubahan desain kemasan. Siap pakai untuk pengiriman produk UMKM.",
  "dummy-listing-04":
    "Biji plastik PP daur ulang Grade B hasil sortiran bersih dan bebas kontaminasi logam. Diberikan secara gratis bagi UMKM atau pengrajin yang membutuhkan bahan baku cetak injeksi maupun ekstrusi.",
  "dummy-listing-05":
    "Kulit sapi asli sisa potong jenis pull-up warna cokelat tua dengan ketebalan rata-rata 1,4–1,6 mm. Ukuran potongan bervariasi dan sangat layak untuk pembuatan dompet, gantungan kunci, strap jam, atau aksesoris kulit.",
  "dummy-food-01":
    "Roti tawar dan croissant surplus produksi bakery hari ini. Dikemas higienis dalam box food-grade, masih empuk dan layak konsumsi maupun diolah menjadi puding roti, crouton, atau tepung roti.",
  "dummy-food-02":
    "Sayuran segar hasil sortiran ukuran dari dapur restoran (wortel, brokoli, dan sawi). Kualitas tetap segar, disimpan di chiller, cocok untuk katering, usaha kuliner, atau pengolahan bahan makanan.",
  "dummy-food-03":
    "Ampas tahu segar hasil produksi harian pabrik tahu. Masih hangat dan bersih, dibagikan gratis untuk dimanfaatkan sebagai bahan olahan tempe gembus, camilan, atau campuran pakan ternak.",
  "dummy-food-04":
    "Tepung terigu protein sedang dalam kemasan sak berlebih dari stok produksi roti. Kemasan masih tersegel rapat, disimpan di ruang kering, dan tanggal kedaluwarsa masih panjang.",
  "dummy-food-05":
    "Buah-buahan segar sortiran pasar (mangga, pisang, pepaya) yang kulit luarnya kurang mulus namun daging buahnya tetap manis dan layak olah. Cocok untuk jus, selai, keripik buah, atau bahan kue.",
};

export const getDummyListingDetail = (
  id: string,
): ExploreListingDetail | null => {
  const allDummy = [...DUMMY_EXPLORE_LISTINGS, ...DUMMY_FOOD_EXPLORE_LISTINGS];
  const matched = allDummy.find((item) => item.id === id);

  if (matched === undefined) {
    return null;
  }

  return {
    id: matched.id,
    title: matched.title,
    category: matched.category,
    listingType: matched.listingType,
    description:
      DUMMY_DESCRIPTIONS[matched.id] ??
      `${matched.title} tersedia dalam kondisi layak pakai dari pemasok terverifikasi di ${matched.location.districtName}, ${matched.location.regencyName}.`,
    stockQuantity: matched.stockQuantity,
    unit: matched.unit,
    pricePerUnit: matched.pricePerUnit,
    location: matched.location,
    photos: matched.thumbnailUrl ? [matched.thumbnailUrl] : [],
    supplier: {
      businessName: matched.supplier.businessName,
      businessType: matched.supplier.businessType,
      regencyName: matched.location.regencyName,
      districtName: matched.location.districtName,
      isVerified: matched.supplier.isVerified,
    },
  };
};

export const formatLocationLabel = (
  districtName: string,
  regencyName: string,
) => {
  if (districtName !== "" && regencyName !== "") {
    return `${districtName}, ${regencyName}`;
  }

  return regencyName || districtName || "Lokasi tidak dicantumkan";
};
