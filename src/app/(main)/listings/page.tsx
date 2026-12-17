"use client";

import { SearchX } from "lucide-react";
import * as React from "react";

import {
  FilterDropdown,
  type FilterGroupConfig,
} from "@/components/shared/filter-dropdown";
import {
  ListingCard,
  type ListingCardProps,
} from "@/components/shared/listing-card";
import { MobileFilterSheet } from "@/components/shared/mobile-filter-sheet";
import { SearchInput } from "@/components/shared/search-input";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";

const CATEGORY_OPTIONS = [
  { value: "kardus", label: "Kardus & Kertas" },
  { value: "plastik", label: "Plastik" },
  { value: "logam", label: "Logam & Besi" },
  { value: "elektronik", label: "Elektronik" },
];

const TYPE_OPTIONS = [
  { value: "free", label: "Gratis" },
  { value: "paid", label: "Berbayar" },
];

const CITY_OPTIONS = [
  { value: "semarang", label: "Kota Semarang" },
  { value: "surabaya", label: "Kota Surabaya" },
  { value: "bandung", label: "Kota Bandung" },
];

const DISTRICTS_BY_CITY: Record<string, { value: string; label: string }[]> = {
  semarang: [
    { value: "tembalang", label: "Tembalang" },
    { value: "banyumanik", label: "Banyumanik" },
    { value: "semarang-tengah", label: "Semarang Tengah" },
  ],
  surabaya: [
    { value: "gubeng", label: "Gubeng" },
    { value: "wonokromo", label: "Wonokromo" },
  ],
  bandung: [
    { value: "coblong", label: "Coblong" },
    { value: "cicendo", label: "Cicendo" },
  ],
};

type DemoListing = Omit<ListingCardProps, "className" | "href"> & {
  categoryKey: string;
  cityKey: string;
  districtKey: string;
};

const DEMO_LISTINGS: DemoListing[] = [
  {
    id: "1",
    name: "Kardus Bekas Lipat Bersih Siap Pakai",
    category: "Kardus & Kertas",
    categoryKey: "kardus",
    listingType: "paid",
    pricePerUnit: 2500,
    unit: "kg",
    stock: 120,
    city: "Kota Semarang",
    cityKey: "semarang",
    district: "Tembalang",
    districtKey: "tembalang",
    imageUrl:
      "https://images.unsplash.com/photo-1607166452427-7e4477079cb9?auto=format&fit=crop&w=800&q=80",
    isVerifiedSupplier: true,
  },
  {
    id: "2",
    name: "Botol Plastik PET Bening Terpilah",
    category: "Plastik",
    categoryKey: "plastik",
    listingType: "free",
    unit: "karung",
    stock: 15,
    city: "Kota Surabaya",
    cityKey: "surabaya",
    district: "Gubeng",
    districtKey: "gubeng",
    imageUrl:
      "https://images.unsplash.com/photo-1595278069441-2cf29f8005a4?auto=format&fit=crop&w=800&q=80",
    isVerifiedSupplier: false,
  },
  {
    id: "3",
    name: "Potongan Besi & Baja Ringan Sisa Proyek",
    category: "Logam & Besi",
    categoryKey: "logam",
    listingType: "paid",
    pricePerUnit: 6500,
    unit: "kg",
    stock: 85,
    city: "Kota Bandung",
    cityKey: "bandung",
    district: "Coblong",
    districtKey: "coblong",
    imageUrl:
      "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=800&q=80",
    isVerifiedSupplier: true,
  },
];

export default function ListingsPage() {
  const [query, setQuery] = React.useState("");
  const [category, setCategory] = React.useState("");
  const [listingTypes, setListingTypes] = React.useState<string[]>([]);
  const [city, setCity] = React.useState("");
  const [district, setDistrict] = React.useState("");

  const handleCityChange = (nextCity: string) => {
    setCity(nextCity);
    setDistrict("");
  };

  const handleResetFilters = () => {
    setCategory("");
    setListingTypes([]);
    setCity("");
    setDistrict("");
  };

  const activeFilterCount =
    (category ? 1 : 0) +
    listingTypes.length +
    (city ? 1 : 0) +
    (district ? 1 : 0);

  const filterGroups: FilterGroupConfig[] = [
    {
      id: "category",
      label: "Kategori",
      type: "single",
      options: CATEGORY_OPTIONS,
      value: category,
      onChange: setCategory,
    },
    {
      id: "listing-type",
      label: "Tipe Listing",
      type: "multiple",
      options: TYPE_OPTIONS,
      value: listingTypes,
      onChange: setListingTypes,
    },
    {
      id: "city",
      label: "Kota / Kabupaten",
      type: "single",
      options: CITY_OPTIONS,
      value: city,
      onChange: handleCityChange,
    },
    {
      id: "district",
      label: "Kecamatan",
      type: "single",
      options: city ? (DISTRICTS_BY_CITY[city] ?? []) : [],
      value: district,
      onChange: setDistrict,
      disabled: !city,
      disabledHint: "Pilih kota dulu",
    },
  ];

  const normalizedQuery = query.trim().toLowerCase();
  const filteredListings = DEMO_LISTINGS.filter((item) => {
    if (
      normalizedQuery &&
      !item.name.toLowerCase().includes(normalizedQuery) &&
      !item.category.toLowerCase().includes(normalizedQuery)
    ) {
      return false;
    }
    if (category && item.categoryKey !== category) {
      return false;
    }
    if (listingTypes.length > 0 && !listingTypes.includes(item.listingType)) {
      return false;
    }
    if (city && item.cityKey !== city) {
      return false;
    }
    if (district && item.districtKey !== district) {
      return false;
    }
    return true;
  });

  return (
    <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-4 pt-4 pb-24 md:px-6 md:py-6 lg:px-8">
      <div className="flex items-center gap-2">
        <SearchInput
          value={query}
          onValueChange={setQuery}
          placeholder="Cari barang atau kategori..."
          aria-label="Cari listing"
          className="flex-1"
        />
        <MobileFilterSheet
          groups={filterGroups}
          onReset={handleResetFilters}
          activeCount={activeFilterCount}
          className="shrink-0 md:hidden"
        />
        <FilterDropdown
          groups={filterGroups}
          onReset={handleResetFilters}
          activeCount={activeFilterCount}
          className="hidden shrink-0 md:inline-flex"
        />
      </div>

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h1 className="text-lg font-semibold tracking-tight">Katalog</h1>
          <span className="text-muted-foreground text-xs">
            {filteredListings.length} hasil
          </span>
        </div>

        {filteredListings.length === 0 ? (
          <Empty className="border border-solid">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <SearchX />
              </EmptyMedia>
              <EmptyTitle>Tidak ada hasil yang cocok</EmptyTitle>
              <EmptyDescription>
                Coba ubah kata kunci atau reset filter yang aktif.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setQuery("");
                  handleResetFilters();
                }}
              >
                Reset pencarian &amp; filter
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-3 lg:gap-5">
            {filteredListings.map((item) => (
              <ListingCard key={item.id} {...item} />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
