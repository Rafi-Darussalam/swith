export type DemoListingStatus = "active" | "out_of_stock" | "closed";
export type DemoListingType = "paid" | "free";
export type DemoListingCategory =
  | "bahan_sisa_produksi"
  | "barang_berlebih"
  | "barang_bekas_layak_pakai";

export interface DemoListing {
  id: string;
  title: string;
  category: DemoListingCategory;
  listingType: DemoListingType;
  description: string;
  stockQuantity: number;
  unit: string;
  pricePerUnit: number | null;
  regencyName: string;
  districtName: string;
  supplierName: string;
  supplierType: string;
  supplierVerified: boolean;
  status: DemoListingStatus;
  updatedAt: string;
  photos: string[];
}

export const CATEGORY_LABELS: Record<DemoListingCategory, string> = {
  bahan_sisa_produksi: "Bahan sisa produksi",
  barang_berlebih: "Barang berlebih",
  barang_bekas_layak_pakai: "Barang bekas layak pakai",
};

export const LISTING_STATUS_LABELS: Record<DemoListingStatus, string> = {
  active: "Aktif",
  out_of_stock: "Stok habis",
  closed: "Ditutup",
};

// Data contoh untuk rancangan UI. Belum terhubung ke API atau database.
export const DEMO_LISTINGS: DemoListing[] = [
  {
    id: "demo-tekstil-01",
    title: "Potongan kain katun sisa produksi",
    category: "bahan_sisa_produksi",
    listingType: "paid",
    description:
      "Potongan kain katun dari sisa produksi garmen. Warna dan ukuran bervariasi, cocok untuk kerajinan dan produk patchwork.",
    stockQuantity: 25,
    unit: "kg",
    pricePerUnit: 18000,
    regencyName: "Kota Bandung",
    districtName: "Cicendo",
    supplierName: "CV Sinar Tekstil",
    supplierType: "Pabrik",
    supplierVerified: true,
    status: "active",
    updatedAt: "2026-12-10",
    photos: [],
  },
  {
    id: "demo-kardus-02",
    title: "Kardus gelombang bekas kemasan",
    category: "barang_berlebih",
    listingType: "free",
    description:
      "Kardus bekas kemasan dalam kondisi kering dan masih kokoh. Ukuran campuran.",
    stockQuantity: 80,
    unit: "lembar",
    pricePerUnit: null,
    regencyName: "Kota Bandung",
    districtName: "Antapani",
    supplierName: "Gudang Sumber Niaga",
    supplierType: "Toko",
    supplierVerified: true,
    status: "active",
    updatedAt: "2026-12-09",
    photos: [],
  },
  {
    id: "demo-palet-03",
    title: "Palet kayu layak pakai",
    category: "barang_bekas_layak_pakai",
    listingType: "paid",
    description:
      "Palet kayu bekas penyimpanan. Struktur masih utuh dan dapat digunakan kembali setelah pemeriksaan.",
    stockQuantity: 12,
    unit: "unit",
    pricePerUnit: 45000,
    regencyName: "Kota Bandung",
    districtName: "Gedebage",
    supplierName: "CV Logistik Mandiri",
    supplierType: "Lainnya",
    supplierVerified: true,
    status: "active",
    updatedAt: "2026-12-08",
    photos: [],
  },
  {
    id: "demo-botol-04",
    title: "Botol kaca bening 500 ml",
    category: "barang_berlebih",
    listingType: "free",
    description:
      "Botol kaca bekas minuman yang sudah dipisahkan. Kondisi dan kebersihan perlu diperiksa sebelum digunakan kembali.",
    stockQuantity: 140,
    unit: "pcs",
    pricePerUnit: null,
    regencyName: "Kota Bandung",
    districtName: "Sukajadi",
    supplierName: "Dapur Rasa",
    supplierType: "UMKM",
    supplierVerified: false,
    status: "active",
    updatedAt: "2026-12-07",
    photos: [],
  },
  {
    id: "demo-besi-05",
    title: "Potongan besi hollow",
    category: "bahan_sisa_produksi",
    listingType: "paid",
    description:
      "Sisa potongan besi hollow dari pekerjaan bengkel. Panjang potongan bervariasi.",
    stockQuantity: 0,
    unit: "kg",
    pricePerUnit: 11000,
    regencyName: "Kota Bandung",
    districtName: "Kiaracondong",
    supplierName: "Bengkel Sinar Jaya",
    supplierType: "Bengkel",
    supplierVerified: true,
    status: "out_of_stock",
    updatedAt: "2026-12-06",
    photos: [],
  },
  {
    id: "demo-kayu-06",
    title: "Papan kayu sisa potongan",
    category: "bahan_sisa_produksi",
    listingType: "paid",
    description:
      "Papan kayu dari sisa pemotongan. Dijual sebagai satu lot, kondisi mengikuti foto pemeriksaan.",
    stockQuantity: 6,
    unit: "ikat",
    pricePerUnit: 30000,
    regencyName: "Kota Bandung",
    districtName: "Ujungberung",
    supplierName: "Meubel Karya",
    supplierType: "Pabrik",
    supplierVerified: true,
    status: "closed",
    updatedAt: "2026-12-05",
    photos: [],
  },
];

export const formatRupiah = (value: number | null) =>
  value === null
    ? "Gratis"
    : new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: "IDR",
        maximumFractionDigits: 0,
      }).format(value);
