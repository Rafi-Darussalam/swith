"use client";

import {
  AlertCircle,
  Loader2,
  PackageOpen,
  RefreshCw,
  SearchX,
} from "lucide-react";
import * as React from "react";

import {
  FilterDropdown,
  type FilterGroupConfig,
} from "@/components/shared/filter-dropdown";
import { ListingCard } from "@/components/shared/listing-card";
import { MobileFilterSheet } from "@/components/shared/mobile-filter-sheet";
import { SearchInput } from "@/components/shared/search-input";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/skeleton";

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

export default function ListingsEtalasePage() {
  const [query, setQuery] = React.useState("");
  const [category, setCategory] = React.useState("");
  const [listingTypes, setListingTypes] = React.useState<string[]>([]);
  const [city, setCity] = React.useState("");
  const [district, setDistrict] = React.useState("");
  const [filterDropdownState, setFilterDropdownState] = React.useState<
    "default" | "loading" | "error"
  >("default");
  const [mobileFilterState, setMobileFilterState] = React.useState<
    "default" | "loading" | "error"
  >("default");
  const [resultsState, setResultsState] = React.useState<
    | "success"
    | "loading"
    | "refetching"
    | "error"
    | "refetch-error"
    | "empty"
    | "filtered-empty"
  >("success");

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

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 py-10">
      <header className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <Badge variant="secondary">Etalase Komponen</Badge>
          <Badge variant="outline">/listings</Badge>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Komponen Halaman Listings
        </h1>
        <p className="text-muted-foreground text-sm">
          Etalase komponen fungsional dan state UI untuk halaman katalog publik{" "}
          <code>/listings</code> menggunakan komponen shadcn.
        </p>
      </header>

      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-medium">1. Search Input</h2>
            <p className="text-muted-foreground text-sm">
              Mencari listing berdasarkan nama atau deskripsi. Komposisi dari{" "}
              <code>InputGroup</code> shadcn.
            </p>
          </div>
          <Badge>Prioritas 1</Badge>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Interactive Playground</CardTitle>
            <CardDescription>
              Ketik kata kunci untuk melihat perubahan state secara langsung.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <SearchInput
              value={query}
              onValueChange={setQuery}
              placeholder="Cari nama atau deskripsi barang..."
              aria-label="Cari listing"
            />
            <p className="text-muted-foreground text-xs">
              Kata kunci aktif:{" "}
              <span className="text-foreground font-medium">
                {query ? `"${query}"` : "(kosong)"}
              </span>
            </p>
          </CardContent>
        </Card>

        <div className="grid gap-4 sm:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">State: Default (Kosong)</CardTitle>
              <CardDescription>
                Belum ada kata kunci yang dimasukkan.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <SearchInput
                defaultValue=""
                placeholder="Cari nama atau deskripsi barang..."
                aria-label="Contoh search input kosong"
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">
                State: Search Applied (Terisi)
              </CardTitle>
              <CardDescription>
                Berisi kata kunci dengan tombol hapus cepat.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <SearchInput
                defaultValue="Kardus bekas"
                placeholder="Cari nama atau deskripsi barang..."
                aria-label="Contoh search input terisi"
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">
                State: Sedang Memperbarui
              </CardTitle>
              <CardDescription>
                Menampilkan indikator pemuatan saat hasil diperbarui.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <SearchInput
                defaultValue="Plastik PET"
                isLoading
                placeholder="Cari nama atau deskripsi barang..."
                aria-label="Contoh search input loading"
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">State: Disabled</CardTitle>
              <CardDescription>
                Kontrol tidak dapat digunakan sementara.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <SearchInput
                defaultValue=""
                disabled
                placeholder="Cari nama atau deskripsi barang..."
                aria-label="Contoh search input disabled"
              />
            </CardContent>
          </Card>
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-medium">2. Nested Filter Dropdown</h2>
            <p className="text-muted-foreground text-sm">
              Semua filter (Kategori, Tipe Listing, Kota, Kecamatan, dan Reset)
              dalam satu tombol menggunakan <code>DropdownMenu</code> shadcn.
            </p>
          </div>
          <Badge>Prioritas 2</Badge>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Interactive Playground</CardTitle>
            <CardDescription>
              Kecamatan otomatis non-aktif jika Kota belum dipilih, dan otomatis
              ter-reset saat Kota berubah.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["default", "Default"],
                  ["loading", "Loading"],
                  ["error", "Error"],
                ] as const
              ).map(([key, label]) => (
                <Button
                  key={key}
                  type="button"
                  size="sm"
                  variant={filterDropdownState === key ? "default" : "outline"}
                  onClick={() => setFilterDropdownState(key)}
                >
                  {label}
                </Button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <FilterDropdown
                groups={filterGroups}
                onReset={handleResetFilters}
                activeCount={activeFilterCount}
                isLoading={filterDropdownState === "loading"}
                isError={filterDropdownState === "error"}
                onRetry={() => setFilterDropdownState("default")}
              />
            </div>
            <div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs">
              <span>
                Kategori:{" "}
                <strong className="text-foreground">
                  {category || "(semua)"}
                </strong>
              </span>
              <span>
                Tipe:{" "}
                <strong className="text-foreground">
                  {listingTypes.length > 0
                    ? listingTypes.join(", ")
                    : "(semua)"}
                </strong>
              </span>
              <span>
                Kota:{" "}
                <strong className="text-foreground">{city || "(semua)"}</strong>
              </span>
              <span>
                Kecamatan:{" "}
                <strong className="text-foreground">
                  {district || "(semua)"}
                </strong>
              </span>
            </div>
          </CardContent>
        </Card>
      </section>
      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-medium">3. Listing Item</h2>
            <p className="text-muted-foreground text-sm">
              Kartu item katalog sesuai kontrak <code>pages/listing.md</code>{" "}
              dan spacing/elevation design system.
            </p>
          </div>
          <Badge>Prioritas 3</Badge>
        </div>

        <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-3 lg:gap-5">
          <ListingCard
            id="demo-paid"
            href="#demo-paid"
            name="Kardus Bekas Lipat Bersih Siap Pakai"
            category="Kardus & Kertas"
            listingType="paid"
            pricePerUnit={2500}
            unit="kg"
            stock={120}
            city="Kota Semarang"
            district="Tembalang"
            imageUrl="https://images.unsplash.com/photo-1607166452427-7e4477079cb9?auto=format&fit=crop&w=800&q=80"
            isVerifiedSupplier
          />
          <ListingCard
            id="demo-free"
            href="#demo-free"
            name="Botol Plastik PET Bening Terpilah"
            category="Plastik"
            listingType="free"
            unit="karung"
            stock={15}
            city="Kota Surabaya"
            district="Gubeng"
            imageUrl="https://images.unsplash.com/photo-1595278069441-2cf29f8005a4?auto=format&fit=crop&w=800&q=80"
            isVerifiedSupplier={false}
          />
        </div>
      </section>
      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-medium">
              4. UI States (Data Fetching &amp; Results)
            </h2>
            <p className="text-muted-foreground text-sm">
              Simulasi state dari <code>pages/listing.md</code> bagian 4.1 &amp;
              4.3.
            </p>
          </div>
          <Badge>Prioritas 7</Badge>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              ["success", "Success"],
              ["loading", "Initial Loading"],
              ["refetching", "Background Refetch"],
              ["error", "Error"],
              ["refetch-error", "Refetch Error"],
              ["empty", "Empty"],
              ["filtered-empty", "Filtered Empty"],
            ] as const
          ).map(([key, label]) => (
            <Button
              key={key}
              type="button"
              size="sm"
              variant={resultsState === key ? "default" : "outline"}
              onClick={() => setResultsState(key)}
            >
              {label}
            </Button>
          ))}
        </div>

        {resultsState === "loading" && (
          <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-3 lg:gap-5">
            {[1, 2, 3].map((item) => (
              <Card key={item} className="w-full py-0 shadow-none">
                <CardContent className="p-4 md:p-5">
                  <Skeleton
                    shape="block"
                    height={240}
                    className="mb-4 rounded-lg"
                  />
                  <Skeleton
                    shape="line"
                    width="75%"
                    height={20}
                    className="mb-2"
                  />
                  <Skeleton
                    shape="line"
                    width="50%"
                    height={14}
                    className="mb-4"
                  />
                  <div className="flex items-center justify-between">
                    <Skeleton shape="line" width={96} height={24} />
                    <Skeleton
                      shape="block"
                      width={96}
                      height={36}
                      className="rounded-md"
                    />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {resultsState === "error" && (
          <Alert variant="destructive">
            <AlertCircle className="size-4" />
            <AlertTitle>Gagal memuat listing</AlertTitle>
            <AlertDescription className="flex items-center justify-between gap-4">
              <span>Terjadi kesalahan saat mengambil data katalog.</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setResultsState("success")}
              >
                <RefreshCw className="size-3.5" aria-hidden="true" />
                <span>Coba lagi</span>
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {resultsState === "empty" && (
          <Empty className="border border-solid">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <PackageOpen />
              </EmptyMedia>
              <EmptyTitle>Belum ada listing</EmptyTitle>
              <EmptyDescription>
                Saat ini belum ada barang yang tersedia di katalog.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}

        {resultsState === "filtered-empty" && (
          <Empty className="border border-solid">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <SearchX />
              </EmptyMedia>
              <EmptyTitle>Tidak ada hasil yang cocok</EmptyTitle>
              <EmptyDescription>
                Coba ubah kata kunci atau hapus sebagian filter yang aktif.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  handleResetFilters();
                  setResultsState("success");
                }}
              >
                Reset filter
              </Button>
            </EmptyContent>
          </Empty>
        )}

        {(resultsState === "success" ||
          resultsState === "refetching" ||
          resultsState === "refetch-error") && (
          <div className="flex flex-col gap-3">
            {resultsState === "refetching" && (
              <div className="text-muted-foreground flex items-center gap-2 text-xs">
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                <span>Memperbarui hasil...</span>
              </div>
            )}
            {resultsState === "refetch-error" && (
              <Alert variant="destructive">
                <AlertCircle className="size-4" />
                <AlertTitle>Pembaruan gagal</AlertTitle>
                <AlertDescription>
                  Menampilkan data sebelumnya. Gagal mengambil pembaruan
                  terbaru.
                </AlertDescription>
              </Alert>
            )}
            <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-3 lg:gap-5">
              <ListingCard
                id="demo-paid"
                href="#demo-paid"
                name="Kardus Bekas Lipat Bersih Siap Pakai"
                category="Kardus & Kertas"
                listingType="paid"
                pricePerUnit={2500}
                unit="kg"
                stock={120}
                city="Kota Semarang"
                district="Tembalang"
                imageUrl="https://images.unsplash.com/photo-1607166452427-7e4477079cb9?auto=format&fit=crop&w=800&q=80"
                isVerifiedSupplier
              />
            </div>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-medium">5. Mobile Filter Sheet</h2>
            <p className="text-muted-foreground text-sm">
              Panel filter untuk perangkat mobile menggunakan <code>Sheet</code>{" "}
              shadcn.
            </p>
          </div>
          <Badge>Prioritas 6</Badge>
        </div>

        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="text-base">Interactive Playground</CardTitle>
            <CardDescription>
              Klik tombol Filter untuk membuka bottom sheet (state Open), ubah
              pilihan filter, lalu klik Terapkan atau Reset.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["default", "Default"],
                  ["loading", "Loading"],
                  ["error", "Error"],
                ] as const
              ).map(([key, label]) => (
                <Button
                  key={key}
                  type="button"
                  size="sm"
                  variant={mobileFilterState === key ? "default" : "outline"}
                  onClick={() => setMobileFilterState(key)}
                >
                  {label}
                </Button>
              ))}
            </div>
            <div>
              <MobileFilterSheet
                groups={filterGroups}
                onReset={handleResetFilters}
                activeCount={activeFilterCount}
                isLoading={mobileFilterState === "loading"}
                isError={mobileFilterState === "error"}
                onRetry={() => setMobileFilterState("default")}
              />
            </div>
          </CardContent>
        </Card>
      </section>
    </main>
  );
}
