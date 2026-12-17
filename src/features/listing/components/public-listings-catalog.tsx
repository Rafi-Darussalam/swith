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
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/skeleton";
import {
  usePublicListings,
  usePublicRegions,
} from "@/features/listing/public-listings-client";
import {
  normalizePublicListingsFilters,
  type PublicListingsFilterInput,
} from "@/features/listing/public-listing-keys";

type CatalogFilterState = Required<
  Pick<PublicListingsFilterInput, "listingTypes" | "regencyId" | "districtId">
> &
  Pick<PublicListingsFilterInput, "category">;

const EMPTY_FILTERS: CatalogFilterState = {
  category: "",
  listingTypes: [],
  regencyId: "",
  districtId: "",
};

const CATEGORY_OPTIONS = [
  { value: "bahan_sisa_produksi", label: "Bahan Sisa Produksi" },
  { value: "barang_berlebih", label: "Barang Berlebih" },
  { value: "barang_bekas_layak_pakai", label: "Barang Bekas Layak Pakai" },
];

const TYPE_OPTIONS = [
  { value: "free", label: "Gratis" },
  { value: "paid", label: "Berbayar" },
];

const countActiveFilters = (filters: CatalogFilterState) =>
  (filters.category ? 1 : 0) +
  filters.listingTypes.length +
  (filters.regencyId ? 1 : 0) +
  (filters.districtId ? 1 : 0);

const LoadingGrid = () => (
  <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-3 lg:gap-5">
    {Array.from({ length: 6 }, (_, index) => (
      <div
        key={index}
        className="border-border flex flex-col gap-3 rounded-xl border p-3 sm:p-4"
      >
        <Skeleton className="h-[140px] w-full rounded-lg sm:h-[180px]" />
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-5 w-full" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-9 w-full" />
      </div>
    ))}
  </div>
);

const categoryLabel = (value: string) =>
  CATEGORY_OPTIONS.find((option) => option.value === value)?.label ?? value;

export const PublicListingsCatalog = () => {
  const [searchInput, setSearchInput] = React.useState("");
  const [appliedSearch, setAppliedSearch] = React.useState("");
  const [filters, setFilters] =
    React.useState<CatalogFilterState>(EMPTY_FILTERS);
  const [mobileDraft, setMobileDraft] =
    React.useState<CatalogFilterState>(EMPTY_FILTERS);
  const sentinelRef = React.useRef<HTMLDivElement>(null);
  const nextPageRequestRef = React.useRef(false);

  React.useEffect(() => {
    const timeout = window.setTimeout(() => {
      setAppliedSearch(searchInput.trim());
    }, 300);

    return () => window.clearTimeout(timeout);
  }, [searchInput]);

  const queryFilters = React.useMemo(
    () =>
      normalizePublicListingsFilters({
        ...filters,
        q: appliedSearch,
      }),
    [appliedSearch, filters],
  );

  const listingsQuery = usePublicListings(queryFilters);
  const {
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
  } = listingsQuery;
  const regionsQuery = usePublicRegions();
  const listings = React.useMemo(
    () => listingsQuery.data?.pages.flatMap((page) => page.data) ?? [],
    [listingsQuery.data],
  );

  const regions = regionsQuery.data ?? [];
  const getDistrictOptions = (regencyId: string) => {
    const regency = regions.find((item) => item.id === regencyId);

    return (
      regency?.districts.map((district) => ({
        value: district.id,
        label: district.name,
      })) ?? []
    );
  };

  const buildFilterGroups = (
    value: CatalogFilterState,
    setValue: React.Dispatch<React.SetStateAction<CatalogFilterState>>,
  ): FilterGroupConfig[] => [
    {
      id: "category",
      label: "Kategori",
      type: "single",
      options: CATEGORY_OPTIONS,
      value: value.category ?? "",
      onChange: (category) =>
        setValue((current) => ({
          ...current,
          category,
        })),
    },
    {
      id: "listing-type",
      label: "Tipe Listing",
      type: "multiple",
      options: TYPE_OPTIONS,
      value: value.listingTypes,
      onChange: (listingTypes) =>
        setValue((current) => ({
          ...current,
          listingTypes: listingTypes.filter(
            (type): type is "paid" | "free" =>
              type === "paid" || type === "free",
          ),
        })),
    },
    {
      id: "city",
      label: "Kota / Kabupaten",
      type: "single",
      options: regions.map((regency) => ({
        value: regency.id,
        label: regency.name,
      })),
      value: value.regencyId,
      onChange: (regencyId) =>
        setValue((current) => ({
          ...current,
          regencyId,
          districtId: "",
        })),
      disabled: regionsQuery.isPending || regionsQuery.isError,
      disabledHint: "Wilayah belum tersedia",
    },
    {
      id: "district",
      label: "Kecamatan",
      type: "single",
      options: getDistrictOptions(value.regencyId),
      value: value.districtId,
      onChange: (districtId) =>
        setValue((current) => ({
          ...current,
          districtId,
        })),
      disabled:
        !value.regencyId || regionsQuery.isPending || regionsQuery.isError,
      disabledHint: "Pilih kota dulu",
    },
  ];

  const desktopFilterGroups = buildFilterGroups(filters, setFilters);
  const mobileFilterGroups = buildFilterGroups(mobileDraft, setMobileDraft);
  const activeFilterCount = countActiveFilters(filters);
  const hasActiveFilters = activeFilterCount > 0 || appliedSearch !== "";

  const handleLoadNextPage = React.useCallback(
    async (retry = false) => {
      if (
        !hasNextPage ||
        isFetchingNextPage ||
        (!retry && isFetchNextPageError) ||
        nextPageRequestRef.current
      ) {
        return;
      }

      nextPageRequestRef.current = true;

      try {
        await fetchNextPage();
      } finally {
        nextPageRequestRef.current = false;
      }
    },
    [
      fetchNextPage,
      hasNextPage,
      isFetchingNextPage,
      isFetchNextPageError,
    ],
  );

  React.useEffect(() => {
    const sentinel = sentinelRef.current;

    if (
      sentinel === null ||
      !listingsQuery.hasNextPage ||
      listingsQuery.isFetchingNextPage ||
      listingsQuery.isFetchNextPageError
    ) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void handleLoadNextPage();
        }
      },
      { rootMargin: "600px 0px" },
    );

    observer.observe(sentinel);

    return () => observer.disconnect();
  }, [
    handleLoadNextPage,
    listingsQuery.hasNextPage,
    listingsQuery.isFetchingNextPage,
    listingsQuery.isFetchNextPageError,
  ]);

  const handleResetFilters = () => setFilters(EMPTY_FILTERS);
  const handleResetMobileDraft = () => setMobileDraft(EMPTY_FILTERS);

  if (listingsQuery.isPending && listingsQuery.data === undefined) {
    return (
      <main
        className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-4 pt-4 pb-24 md:px-6 md:py-6 lg:px-8"
      >
        <h1 className="text-lg font-semibold tracking-tight">Katalog</h1>
        <LoadingGrid />
      </main>
    );
  }

  if (listingsQuery.isError && listingsQuery.data === undefined) {
    return (
      <main
        className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-4 pt-4 pb-24 md:px-6 md:py-6 lg:px-8"
      >
        <h1 className="text-lg font-semibold tracking-tight">Katalog</h1>
        <Alert variant="destructive">
          <AlertCircle />
          <AlertTitle>Listing gagal dimuat</AlertTitle>
          <AlertDescription>{listingsQuery.error.message}</AlertDescription>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void listingsQuery.refetch()}
          >
            <RefreshCw aria-hidden="true" />
            Coba lagi
          </Button>
        </Alert>
      </main>
    );
  }

  const catalogEmpty = listings.length === 0;

  return (
    <main
      className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-4 pt-4 pb-24 md:px-6 md:py-6 lg:px-8"
    >
      <div className="flex items-center gap-2">
        <SearchInput
          value={searchInput}
          onValueChange={setSearchInput}
          placeholder="Cari barang atau deskripsi..."
          aria-label="Cari listing"
          maxLength={100}
          isLoading={
            searchInput.trim() !== appliedSearch ||
            (listingsQuery.isFetching && !listingsQuery.isFetchingNextPage)
          }
          className="flex-1"
        />
        <MobileFilterSheet
          groups={mobileFilterGroups}
          onReset={handleResetMobileDraft}
          onOpenChange={(open) => {
            if (open) {
              setMobileDraft(filters);
            }
          }}
          onApply={() => setFilters(mobileDraft)}
          activeCount={countActiveFilters(mobileDraft)}
          className="shrink-0 md:hidden"
        />
        <FilterDropdown
          groups={desktopFilterGroups}
          onReset={handleResetFilters}
          activeCount={activeFilterCount}
          className="hidden shrink-0 md:inline-flex"
        />
      </div>

      {regionsQuery.isError && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertTitle>Filter wilayah tidak tersedia</AlertTitle>
          <AlertDescription>{regionsQuery.error.message}</AlertDescription>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void regionsQuery.refetch()}
          >
            Coba lagi
          </Button>
        </Alert>
      )}

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-lg font-semibold tracking-tight">Katalog</h1>
          <span className="text-muted-foreground text-xs">
            {listings.length} item ditampilkan
          </span>
        </div>

        {listingsQuery.isRefetchError && (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertTitle>Pembaruan gagal</AlertTitle>
            <AlertDescription>
              Data yang sudah dimuat tetap tersedia.{" "}
              {listingsQuery.error.message}
            </AlertDescription>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void listingsQuery.refetch()}
            >
              Coba lagi
            </Button>
          </Alert>
        )}

        {catalogEmpty ? (
          <Empty className="border border-solid">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                {hasActiveFilters ? <SearchX /> : <PackageOpen />}
              </EmptyMedia>
              <EmptyTitle>
                {hasActiveFilters
                  ? "Tidak ada hasil yang cocok"
                  : "Belum ada listing tersedia"}
              </EmptyTitle>
              <EmptyDescription>
                {hasActiveFilters
                  ? "Coba ubah kata kunci atau reset filter yang aktif."
                  : "Listing publik akan muncul di sini saat tersedia."}
              </EmptyDescription>
            </EmptyHeader>
            {hasActiveFilters && (
              <EmptyContent>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSearchInput("");
                    setAppliedSearch("");
                    handleResetFilters();
                  }}
                >
                  Reset pencarian &amp; filter
                </Button>
              </EmptyContent>
            )}
          </Empty>
        ) : (
          <div
            className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-3 lg:gap-5"
          >
            {listings.map((item) => (
              <ListingCard
                key={item.id}
                id={item.id}
                href={`/listings/${item.id}`}
                name={item.title}
                category={categoryLabel(item.category)}
                listingType={item.listingType}
                pricePerUnit={item.pricePerUnit ?? undefined}
                unit={item.unit}
                stock={item.stockQuantity}
                city={item.location.regencyName}
                district={item.location.districtName}
                imageUrl={item.thumbnailUrl}
                isVerifiedSupplier={item.supplier.isVerified}
              />
            ))}
          </div>
        )}

        {!catalogEmpty && listingsQuery.isFetchingNextPage && (
          <div
            className="text-muted-foreground flex items-center justify-center gap-2 py-5 text-sm"
            role="status"
          >
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Memuat listing berikutnya...
          </div>
        )}

        {!catalogEmpty && listingsQuery.isFetchNextPageError && (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertTitle>Gagal memuat listing berikutnya</AlertTitle>
            <AlertDescription>
              {listingsQuery.error.message}
            </AlertDescription>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void handleLoadNextPage(true)}
            >
              Coba muat lagi
            </Button>
          </Alert>
        )}

        {listingsQuery.hasNextPage && !listingsQuery.isFetchNextPageError && (
          <>
            <div ref={sentinelRef} aria-hidden="true" className="h-px w-full" />
            <div className="flex justify-center">
              <Button
                type="button"
                variant="outline"
                onClick={() => void handleLoadNextPage()}
                disabled={listingsQuery.isFetchingNextPage}
              >
                Muat lebih banyak
              </Button>
            </div>
          </>
        )}

        {!listingsQuery.hasNextPage && !catalogEmpty && (
          <p className="text-muted-foreground py-5 text-center text-xs">
            Semua listing sudah ditampilkan.
          </p>
        )}
      </section>
    </main>
  );
};
