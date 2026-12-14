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

export const CATEGORY_LABELS: Record<ListingCategory, string> = {
  bahan_sisa_produksi: "Bahan Sisa Produksi",
  barang_berlebih: "Barang Berlebih",
  barang_bekas_layak_pakai: "Barang Bekas Layak Pakai",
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
