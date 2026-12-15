import type { PublicListingItem } from "@/features/listing/public-listings";
import type { ListingCategory } from "@/generated/prisma/enums";

export interface RegionDistrictOption {
  id: string;
  name: string;
}

export interface RegionOption {
  id: string;
  name: string;
  districts: RegionDistrictOption[];
}

export type ExploreListingCategory = ListingCategory | "bahan_sisa_makanan";

export type ExploreListingItem = Omit<PublicListingItem, "category"> & {
  category: ExploreListingCategory;
};

export const CATEGORY_LABELS: Record<ExploreListingCategory, string> = {
  bahan_sisa_produksi: "Bahan Sisa Produksi",
  barang_berlebih: "Barang Berlebih",
  barang_bekas_layak_pakai: "Barang Bekas Layak Pakai",
  bahan_sisa_makanan: "Bahan Sisa Makanan",
};

export const CATEGORY_OPTIONS: { value: ListingCategory; label: string }[] = [
  { value: "bahan_sisa_produksi", label: "Bahan Sisa Produksi" },
  { value: "barang_berlebih", label: "Barang Berlebih" },
  { value: "barang_bekas_layak_pakai", label: "Barang Bekas Layak Pakai" },
];

export const DUMMY_EXPLORE_LISTINGS: PublicListingItem[] = [
  {
    id: "dummy-listing-01",
    title: "Kain Katun Combed 30s Roll Surplus Pabrik",
    category: "bahan_sisa_produksi",
    listingType: "paid",
    stockQuantity: 240,
    unit: "meter",
    pricePerUnit: 18_500,
    location: {
      regencyName: "Kota Bandung",
      districtName: "Bandung Kulon",
    },
    thumbnailUrl: "/images/explore/fabric-rolls.jpg",
    supplier: {
      businessName: "CV Tekstil Bandung Jaya",
      businessType: "pabrik",
      isVerified: true,
    },
  },
  {
    id: "dummy-listing-02",
    title: "Potongan Kayu Jati Grade A Siap Olah",
    category: "bahan_sisa_produksi",
    listingType: "paid",
    stockQuantity: 180,
    unit: "kg",
    pricePerUnit: 45_000,
    location: {
      regencyName: "Kota Bandung",
      districtName: "Kiaracondong",
    },
    thumbnailUrl: "/images/explore/teak-wood.jpg",
    supplier: {
      businessName: "UD Kayu Priangan",
      businessType: "bengkel",
      isVerified: true,
    },
  },
  {
    id: "dummy-listing-03",
    title: "Kardus Kemasan Polos 30×20×15 cm Lipat Baru",
    category: "barang_berlebih",
    listingType: "paid",
    stockQuantity: 1500,
    unit: "pcs",
    pricePerUnit: 2800,
    location: {
      regencyName: "Kota Bandung",
      districtName: "Cicendo",
    },
    thumbnailUrl: "/images/explore/cardboard-boxes.jpg",
    supplier: {
      businessName: "PT Kemas Prima Bandung",
      businessType: "pabrik",
      isVerified: true,
    },
  },
  {
    id: "dummy-listing-04",
    title: "Biji Plastik PP Daur Ulang Grade B Bersih",
    category: "bahan_sisa_produksi",
    listingType: "free",
    stockQuantity: 85,
    unit: "kg",
    pricePerUnit: null,
    location: {
      regencyName: "Kota Bandung",
      districtName: "Buahbatu",
    },
    thumbnailUrl: "/images/explore/plastic-pellets.jpg",
    supplier: {
      businessName: "CV Sinar Plastik Bandung",
      businessType: "pabrik",
      isVerified: true,
    },
  },
  {
    id: "dummy-listing-05",
    title: "Kulit Sapi Sisa Potong Pull-Up Cokelat Tua",
    category: "barang_bekas_layak_pakai",
    listingType: "paid",
    stockQuantity: 45,
    unit: "kg",
    pricePerUnit: 62_000,
    location: {
      regencyName: "Kota Bandung",
      districtName: "Antapani",
    },
    thumbnailUrl: "/images/explore/leather-offcuts.jpg",
    supplier: {
      businessName: "Bengkel Kulit Cibaduyut",
      businessType: "bengkel",
      isVerified: true,
    },
  },
];

export const DUMMY_FOOD_EXPLORE_LISTINGS: ExploreListingItem[] = [
  {
    id: "dummy-food-01",
    title: "Roti Tawar & Croissant Surplus Bakery Hari Ini",
    category: "bahan_sisa_makanan",
    listingType: "paid",
    stockQuantity: 25,
    unit: "box",
    pricePerUnit: 15_000,
    location: {
      regencyName: "Kota Bandung",
      districtName: "Cicendo",
    },
    thumbnailUrl: "/images/explore/surplus-bakery.jpg",
    supplier: {
      businessName: "Artisan Bakery Braga",
      businessType: "toko",
      isVerified: true,
    },
  },
  {
    id: "dummy-food-02",
    title: "Sayur Segar Sortiran Restoran (Wortel, Brokoli, Sawi)",
    category: "bahan_sisa_makanan",
    listingType: "paid",
    stockQuantity: 40,
    unit: "kg",
    pricePerUnit: 8000,
    location: {
      regencyName: "Kota Bandung",
      districtName: "Coblong",
    },
    thumbnailUrl: "/images/explore/surplus-vegetables.jpg",
    supplier: {
      businessName: "Dapur Hijau Lembang",
      businessType: "toko",
      isVerified: true,
    },
  },
  {
    id: "dummy-food-03",
    title: "Ampas Tahu Segar Bahan Olahan & Pakan Ternak",
    category: "bahan_sisa_makanan",
    listingType: "free",
    stockQuantity: 60,
    unit: "kg",
    pricePerUnit: null,
    location: {
      regencyName: "Kota Bandung",
      districtName: "Bojongloa Kaler",
    },
    thumbnailUrl: "/images/explore/surplus-okara.jpg",
    supplier: {
      businessName: "Pabrik Tahu Cibuntu Jaya",
      businessType: "pabrik",
      isVerified: true,
    },
  },
  {
    id: "dummy-food-04",
    title: "Tepung Terigu Protein Sedang Kemasan Sak Berlebih",
    category: "bahan_sisa_makanan",
    listingType: "paid",
    stockQuantity: 100,
    unit: "kg",
    pricePerUnit: 11_500,
    location: {
      regencyName: "Kota Bandung",
      districtName: "Andir",
    },
    thumbnailUrl: "/images/explore/surplus-flour.jpg",
    supplier: {
      businessName: "CV Boga Priangan",
      businessType: "pabrik",
      isVerified: true,
    },
  },
  {
    id: "dummy-food-05",
    title: "Buah Sortiran Pasar Layak Olah (Mangga, Pisang, Pepaya)",
    category: "bahan_sisa_makanan",
    listingType: "free",
    stockQuantity: 35,
    unit: "kg",
    pricePerUnit: null,
    location: {
      regencyName: "Kota Bandung",
      districtName: "Sukajadi",
    },
    thumbnailUrl: "/images/explore/surplus-fruits.jpg",
    supplier: {
      businessName: "Segar Buah Nusantara",
      businessType: "toko",
      isVerified: true,
    },
  },
];

const RUPIAH_FORMATTER = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

const NUMBER_FORMATTER = new Intl.NumberFormat("id-ID");

export const formatRupiah = (amount: number) =>
  RUPIAH_FORMATTER.format(amount).replace(/\s/gu, "");

export const formatStockNumber = (quantity: number) =>
  NUMBER_FORMATTER.format(quantity);
