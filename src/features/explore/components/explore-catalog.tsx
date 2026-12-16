"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  Loader2,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { FoodSurplusSection } from "@/features/explore/components/food-surplus-section";
import { ListingCard } from "@/features/explore/components/listing-card";
import {
  CATEGORY_LABELS,
  CATEGORY_OPTIONS,
  DUMMY_EXPLORE_LISTINGS,
  type RegionOption,
} from "@/features/explore/dummy-listings";
import {
  buildExploreLocationKey,
  clearExploreScrollState,
  consumeExploreScrollState,
  saveExploreScrollState,
} from "@/features/explore/explore-scroll";
import {
  ALL_VALUE,
  type CategoryFilterValue,
  type TypeFilterValue,
  filterDummyListings,
} from "@/features/explore/explore-utils";
import {
  REGIONS_GC_TIME_MS,
  fetchPublicListingsPage,
  fetchRegions,
  getNextListingsPageParam,
} from "@/features/explore/queries/fetchers";
import {
  type ExploreListingsFilterParams,
  exploreQueryKeys,
} from "@/features/explore/queries/keys";
import type { PublicListingItem } from "@/features/listing/public-listings";
import { cn } from "@/lib/utils";

const MAX_SEARCH_LENGTH = 100;
const INTERSECTION_ROOT_MARGIN = "300px 0px";

const TYPE_OPTIONS: { value: TypeFilterValue; label: string }[] = [
  { value: "all", label: "Semua" },
  { value: "paid", label: "Berbayar" },
  { value: "free", label: "Gratis" },
];

interface FlatDistrictOption {
  id: string;
  name: string;
  regencyId: string;
  regencyName: string;
}

const parseTypeParam = (value: string | null): TypeFilterValue => {
  if (value === "paid" || value === "free") {
    return value;
  }

  return ALL_VALUE;
};

const parseCategoryParam = (value: string | null): CategoryFilterValue => {
  if (
    value === "bahan_sisa_produksi" ||
    value === "barang_berlebih" ||
    value === "barang_bekas_layak_pakai"
  ) {
    return value;
  }

  return ALL_VALUE;
};

const parsePageParam = (value: string | null) => {
  if (value === null) {
    return 1;
  }

  const parsed = Number.parseInt(value, 10);

  if (Number.isNaN(parsed) || parsed < 1) {
    return 1;
  }

  return parsed;
};

const getCategoryTriggerLabel = (category: CategoryFilterValue) => {
  if (category === ALL_VALUE) {
    return "Semua Kategori";
  }

  return CATEGORY_LABELS[category];
};

const getRegencyLabel = (regions: RegionOption[], regencyId: string) => {
  if (regencyId === ALL_VALUE) {
    return regions.length === 1 ? regions[0].name : "Kota / Kabupaten";
  }

  const found = regions.find((region) => region.id === regencyId);

  return found?.name ?? "Kota / Kabupaten";
};

const getDistrictLabel = (
  districts: FlatDistrictOption[],
  districtId: string,
) => {
  if (districtId === ALL_VALUE) {
    return "Semua Kecamatan";
  }

  const found = districts.find((district) => district.id === districtId);

  return found?.name ?? "Semua Kecamatan";
};

export const ExploreCatalog = () => {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const appliedQuery = (searchParams.get("q") ?? "").slice(
    0,
    MAX_SEARCH_LENGTH,
  );
  const typeFilter = parseTypeParam(searchParams.get("type"));
  const categoryFilter = parseCategoryParam(searchParams.get("category"));
  const regencyId = searchParams.get("regencyId") ?? ALL_VALUE;
  const districtId = searchParams.get("districtId") ?? ALL_VALUE;
  const foodPage = parsePageParam(searchParams.get("foodPage"));
  const currentLocationKey = buildExploreLocationKey(
    pathname,
    searchParams.toString(),
  );

  const [searchInput, setSearchInput] = useState<string | null>(null);
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);

  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);
  const isRequestingNextPageRef = useRef(false);

  const searchDraft = searchInput ?? appliedQuery;

  const listingFilters = useMemo<ExploreListingsFilterParams>(
    () => ({
      q: appliedQuery.trim(),
      type: typeFilter,
      category: categoryFilter,
      regencyId,
      districtId,
    }),
    [appliedQuery, categoryFilter, districtId, regencyId, typeFilter],
  );

  const regionsQuery = useQuery({
    queryKey: exploreQueryKeys.regions(),
    queryFn: ({ signal }) => fetchRegions(signal),
    staleTime: Infinity,
    gcTime: REGIONS_GC_TIME_MS,
  });

  const listingsQuery = useInfiniteQuery({
    queryKey: exploreQueryKeys.listings.infinite(listingFilters),
    queryFn: ({ pageParam, signal }) =>
      fetchPublicListingsPage(listingFilters, pageParam, signal),
    initialPageParam: 1,
    getNextPageParam: getNextListingsPageParam,
  });

  const regions = useMemo(() => regionsQuery.data ?? [], [regionsQuery.data]);
  const isLoadingRegions = regionsQuery.isPending;

  const {
    data: listingsPagesData,
    error: listingsQueryError,
    fetchNextPage,
    hasNextPage,
    isError: isListingsError,
    isFetchNextPageError,
    isFetchingNextPage,
    isPending: isLoadingListings,
    refetch: refetchListings,
  } = listingsQuery;

  const apiListings = useMemo(() => {
    const seenIds = new Set<string>();
    const items: PublicListingItem[] = [];

    for (const pageData of listingsPagesData?.pages ?? []) {
      for (const item of pageData.data) {
        if (!seenIds.has(item.id)) {
          seenIds.add(item.id);
          items.push(item);
        }
      }
    }

    return items;
  }, [listingsPagesData]);

  const apiTotal = listingsPagesData?.pages[0]?.meta.total ?? 0;
  const loadedPageCount = listingsPagesData?.pages.length ?? 0;
  const isInitialLoadError = isListingsError && apiListings.length === 0;
  const listingsErrorMessage =
    listingsQueryError instanceof Error
      ? listingsQueryError.message
      : "Tidak dapat terhubung ke layanan katalog. Periksa koneksi atau coba lagi.";

  const updateQueryParams = (updates: Record<string, string | null>) => {
    clearExploreScrollState();

    const nextParams = new URLSearchParams(searchParams.toString());
    nextParams.delete("page");

    for (const [key, value] of Object.entries(updates)) {
      if (value === null || value === "" || value === ALL_VALUE) {
        nextParams.delete(key);
      } else {
        nextParams.set(key, value);
      }
    }

    const queryString = nextParams.toString();
    const nextUrl =
      queryString === "" ? pathname : `${pathname}?${queryString}`;

    router.replace(nextUrl, { scroll: false });
  };

  useEffect(() => {
    if (!isFetchingNextPage) {
      isRequestingNextPageRef.current = false;
    }
  }, [isFetchingNextPage]);

  useEffect(() => {
    if (
      !hasNextPage ||
      isLoadingListings ||
      isFetchNextPageError ||
      typeof IntersectionObserver === "undefined"
    ) {
      return;
    }

    const sentinelElement = loadMoreSentinelRef.current;

    if (sentinelElement === null) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const [entry] = entries;

        if (!entry?.isIntersecting) {
          return;
        }

        if (
          isRequestingNextPageRef.current ||
          !hasNextPage ||
          isFetchingNextPage ||
          isFetchNextPageError
        ) {
          return;
        }

        isRequestingNextPageRef.current = true;
        void fetchNextPage().finally(() => {
          isRequestingNextPageRef.current = false;
        });
      },
      { rootMargin: INTERSECTION_ROOT_MARGIN },
    );

    observer.observe(sentinelElement);

    return () => {
      observer.disconnect();
    };
  }, [
    fetchNextPage,
    hasNextPage,
    isFetchNextPageError,
    isFetchingNextPage,
    isLoadingListings,
  ]);

  useEffect(() => {
    if (isLoadingListings) {
      return;
    }

    const savedScrollY = consumeExploreScrollState(currentLocationKey);

    if (savedScrollY === null) {
      return;
    }

    const frameId = window.requestAnimationFrame(() => {
      window.scrollTo({ top: savedScrollY, behavior: "instant" });
    });

    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [currentLocationKey, isLoadingListings]);

  const allDistricts = useMemo(() => {
    const items: FlatDistrictOption[] = [];

    for (const region of regions) {
      for (const district of region.districts) {
        items.push({
          id: district.id,
          name: district.name,
          regencyId: region.id,
          regencyName: region.name,
        });
      }
    }

    return items;
  }, [regions]);

  const availableDistricts = useMemo(() => {
    if (regencyId === ALL_VALUE) {
      return allDistricts;
    }

    return allDistricts.filter((district) => district.regencyId === regencyId);
  }, [allDistricts, regencyId]);

  const selectedRegency = useMemo(
    () => regions.find((region) => region.id === regencyId) ?? null,
    [regions, regencyId],
  );

  const selectedDistrict = useMemo(
    () => allDistricts.find((district) => district.id === districtId) ?? null,
    [allDistricts, districtId],
  );

  const matchingDummyListings = useMemo(
    () =>
      filterDummyListings(
        DUMMY_EXPLORE_LISTINGS,
        appliedQuery,
        typeFilter,
        categoryFilter,
        selectedRegency?.name ?? null,
        selectedDistrict?.name ?? null,
      ),
    [
      appliedQuery,
      categoryFilter,
      selectedDistrict?.name,
      selectedRegency?.name,
      typeFilter,
    ],
  );

  const visibleListings = useMemo(
    () => [...apiListings, ...matchingDummyListings],
    [apiListings, matchingDummyListings],
  );

  const totalCombinedCount = apiTotal + matchingDummyListings.length;
  const hasMultipleRegencies = regions.length > 1;

  const activeFilterCount =
    (typeFilter === ALL_VALUE ? 0 : 1) +
    (categoryFilter === ALL_VALUE ? 0 : 1) +
    (regencyId === ALL_VALUE ? 0 : 1) +
    (districtId === ALL_VALUE ? 0 : 1);

  const hasAnyFilter = activeFilterCount > 0 || appliedQuery !== "";

  const handleSaveExplorePosition = () => {
    saveExploreScrollState(currentLocationKey, window.scrollY);
  };

  const handleSearchSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = searchDraft.trim();

    setSearchInput(null);
    updateQueryParams({ q: trimmed, foodPage: null });
  };

  const handleClearSearch = () => {
    setSearchInput(null);
    updateQueryParams({ q: null, foodPage: null });
  };

  const handleSelectType = (nextType: TypeFilterValue) => {
    updateQueryParams({ type: nextType, foodPage: null });
  };

  const handleSelectCategory = (nextCategory: string | null) => {
    updateQueryParams({ category: nextCategory });
  };

  const handleSelectRegency = (nextRegency: string | null) => {
    updateQueryParams({
      regencyId: nextRegency,
      districtId: null,
      foodPage: null,
    });
  };

  const handleSelectDistrict = (nextDistrict: string | null) => {
    const resolved = nextDistrict ?? ALL_VALUE;
    let resolvedRegency: string | null =
      regencyId === ALL_VALUE ? null : regencyId;

    if (resolved !== ALL_VALUE && resolvedRegency === null) {
      const matched = allDistricts.find((item) => item.id === resolved);

      if (matched !== undefined) {
        resolvedRegency = matched.regencyId;
      }
    }

    updateQueryParams({
      regencyId: resolvedRegency,
      districtId: resolved,
      foodPage: null,
    });
  };

  const handleResetFilters = () => {
    clearExploreScrollState();
    setSearchInput(null);
    router.replace(pathname, { scroll: false });
  };

  const handleLoadMoreClick = () => {
    if (isRequestingNextPageRef.current || !hasNextPage || isFetchingNextPage) {
      return;
    }

    isRequestingNextPageRef.current = true;
    void fetchNextPage().finally(() => {
      isRequestingNextPageRef.current = false;
    });
  };

  const handleFoodPageChange = (nextPage: number, foodTotalPages: number) => {
    const clampedPage = Math.max(1, Math.min(foodTotalPages, nextPage));

    updateQueryParams({
      foodPage: clampedPage <= 1 ? null : String(clampedPage),
    });

    const sectionElement = document.querySelector(
      "#katalog-bahan-makanan-sisa",
    );

    sectionElement?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  let catalogContent: React.ReactNode;

  if (isLoadingListings) {
    catalogContent = (
      <div
        aria-busy="true"
        aria-label="Memuat daftar material"
        className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
      >
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} className="aspect-4/5 w-full rounded-xl" />
        ))}
      </div>
    );
  } else if (visibleListings.length === 0) {
    catalogContent = (
      <div className="border-border bg-muted/30 flex flex-col items-center justify-center gap-3 rounded-xl border px-6 py-14 text-center">
        <p className="text-foreground text-base font-semibold">
          Tidak ada barang yang sesuai
        </p>
        <p className="text-muted-foreground max-w-md text-sm">
          Coba ubah kata kunci pencarian atau hapus beberapa filter kategori dan
          kecamatan untuk melihat barang lainnya di Kota Bandung.
        </p>
        <Button type="button" variant="outline" onClick={handleResetFilters}>
          <RotateCcw className="size-4" aria-hidden="true" />
          <span>Reset filter</span>
        </Button>
      </div>
    );
  } else {
    catalogContent = (
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {visibleListings.map((listing) => (
          <ListingCard
            key={listing.id}
            listing={listing}
            onNavigate={handleSaveExplorePosition}
          />
        ))}
      </div>
    );
  }

  let infiniteScrollFooter: React.ReactNode = null;

  if (!isLoadingListings && visibleListings.length > 0) {
    if (isFetchingNextPage) {
      infiniteScrollFooter = (
        <div
          role="status"
          aria-live="polite"
          className="text-muted-foreground mt-2 flex items-center justify-center gap-2 py-4 text-sm"
        >
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          <span>Memuat material lainnya...</span>
        </div>
      );
    } else if (isFetchNextPageError) {
      infiniteScrollFooter = (
        <Alert variant="destructive" className="mt-2">
          <AlertCircle className="size-4" aria-hidden="true" />
          <AlertTitle>Gagal memuat halaman berikutnya</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>{listingsErrorMessage}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleLoadMoreClick}
            >
              Coba muat lagi
            </Button>
          </AlertDescription>
        </Alert>
      );
    } else if (hasNextPage) {
      infiniteScrollFooter = (
        <div className="mt-2 flex flex-col items-center gap-3 pt-2">
          <div
            ref={loadMoreSentinelRef}
            aria-hidden="true"
            className="h-1 w-full"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleLoadMoreClick}
          >
            Muat lebih banyak
          </Button>
        </div>
      );
    } else if (loadedPageCount > 1) {
      infiniteScrollFooter = (
        <p className="text-muted-foreground mt-2 pt-2 text-center text-xs sm:text-[13px]">
          Semua material telah ditampilkan
        </p>
      );
    }
  }

  return (
    <section
      id="katalog-material"
      aria-label="Katalog material surplus"
      className="flex w-full flex-col gap-4 px-4 pt-5 pb-10 sm:gap-5 sm:px-6 sm:pt-6 sm:pb-12 lg:px-8"
    >
      <div className="flex flex-col gap-3">
        <form
          onSubmit={handleSearchSubmit}
          role="search"
          aria-label="Cari material surplus"
          className="flex w-full items-center gap-2"
        >
          <div className="relative flex-1">
            <Label htmlFor="explore-search-input" className="sr-only">
              Cari material atau produk
            </Label>
            <Search
              className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
              aria-hidden="true"
            />
            <Input
              id="explore-search-input"
              type="search"
              maxLength={MAX_SEARCH_LENGTH}
              value={searchDraft}
              onChange={(event) => {
                setSearchInput(event.target.value);
              }}
              placeholder="Cari kain, kayu, kardus, atau material di Kota Bandung..."
              className="h-10 pr-9 pl-9"
            />
            {searchDraft !== "" ? (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Hapus kata pencarian"
                className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2.5 flex size-6 -translate-y-1/2 items-center justify-center rounded-md transition-colors"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <Button
            type="submit"
            size="lg"
            aria-label="Cari material"
            className="h-10 px-4"
          >
            <Search className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">Cari</span>
          </Button>

          <Sheet open={isMobileFilterOpen} onOpenChange={setIsMobileFilterOpen}>
            <SheetTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="icon-lg"
                  aria-label="Buka filter kategori dan kecamatan"
                  className="relative sm:hidden"
                />
              }
            >
              <SlidersHorizontal className="size-4" aria-hidden="true" />
              {activeFilterCount > 0 ? (
                <span className="bg-primary text-primary-foreground absolute -top-1.5 -right-1.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1 text-xs leading-none font-semibold">
                  {activeFilterCount}
                </span>
              ) : null}
            </SheetTrigger>

            <SheetContent side="bottom" className="rounded-t-2xl">
              <SheetHeader>
                <SheetTitle>Filter Material</SheetTitle>
                <SheetDescription>
                  Saring katalog berdasarkan kategori dan kecamatan di Kota
                  Bandung.
                </SheetDescription>
              </SheetHeader>

              <div className="flex flex-col gap-4 px-4">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="mobile-category-select">Kategori</Label>
                  <Select
                    value={categoryFilter}
                    onValueChange={handleSelectCategory}
                  >
                    <SelectTrigger
                      id="mobile-category-select"
                      className="w-full"
                    >
                      <SelectValue>
                        {getCategoryTriggerLabel(categoryFilter)}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL_VALUE}>Semua Kategori</SelectItem>
                      {CATEGORY_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {hasMultipleRegencies ? (
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="mobile-regency-select">
                      Kota / Kabupaten
                    </Label>
                    <Select
                      value={regencyId}
                      onValueChange={handleSelectRegency}
                      disabled={isLoadingRegions}
                    >
                      <SelectTrigger
                        id="mobile-regency-select"
                        className="w-full"
                      >
                        <SelectValue>
                          {isLoadingRegions
                            ? "Memuat wilayah..."
                            : getRegencyLabel(regions, regencyId)}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={ALL_VALUE}>Semua Wilayah</SelectItem>
                        {regions.map((region) => (
                          <SelectItem key={region.id} value={region.id}>
                            {region.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : null}

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="mobile-district-select">
                    Kecamatan (Kota Bandung)
                  </Label>
                  <Select
                    value={districtId}
                    onValueChange={handleSelectDistrict}
                    disabled={
                      isLoadingRegions || availableDistricts.length === 0
                    }
                  >
                    <SelectTrigger
                      id="mobile-district-select"
                      className="w-full"
                    >
                      <SelectValue>
                        {isLoadingRegions
                          ? "Memuat kecamatan..."
                          : getDistrictLabel(allDistricts, districtId)}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL_VALUE}>Semua Kecamatan</SelectItem>
                      {availableDistricts.map((district) => (
                        <SelectItem key={district.id} value={district.id}>
                          {hasMultipleRegencies && regencyId === ALL_VALUE
                            ? `${district.name} (${district.regencyName})`
                            : district.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <SheetFooter className="flex-row gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleResetFilters}
                  className="flex-1"
                >
                  Reset Filter
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    setIsMobileFilterOpen(false);
                  }}
                  className="flex-1"
                >
                  Terapkan
                </Button>
              </SheetFooter>
            </SheetContent>
          </Sheet>
        </form>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
            <div
              role="group"
              aria-label="Filter tipe penawaran"
              className="flex shrink-0 items-center gap-1.5"
            >
              {TYPE_OPTIONS.map((option) => {
                const isActive = typeFilter === option.value;

                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => {
                      handleSelectType(option.value);
                    }}
                    className={cn(
                      "focus-visible:ring-ring/50 inline-flex h-8 shrink-0 items-center rounded-full border px-3.5 text-xs font-medium transition-colors outline-none focus-visible:ring-3 sm:h-9 sm:text-sm",
                      isActive
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background text-foreground hover:bg-muted",
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            <div className="hidden items-center gap-2 sm:flex">
              <Select
                value={categoryFilter}
                onValueChange={handleSelectCategory}
              >
                <SelectTrigger
                  aria-label="Filter kategori"
                  className="h-9 rounded-full px-3.5"
                >
                  <SelectValue>
                    {getCategoryTriggerLabel(categoryFilter)}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_VALUE}>Semua Kategori</SelectItem>
                  {CATEGORY_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {hasMultipleRegencies ? (
                <Select
                  value={regencyId}
                  onValueChange={handleSelectRegency}
                  disabled={isLoadingRegions}
                >
                  <SelectTrigger
                    aria-label="Filter kota atau kabupaten"
                    className="h-9 rounded-full px-3.5"
                  >
                    <SelectValue>
                      {isLoadingRegions
                        ? "Memuat wilayah..."
                        : getRegencyLabel(regions, regencyId)}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_VALUE}>Semua Wilayah</SelectItem>
                    {regions.map((region) => (
                      <SelectItem key={region.id} value={region.id}>
                        {region.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <span className="border-border bg-muted/60 text-muted-foreground inline-flex h-9 items-center rounded-full border px-3.5 text-sm font-medium">
                  Kota Bandung
                </span>
              )}

              <Select
                value={districtId}
                onValueChange={handleSelectDistrict}
                disabled={isLoadingRegions || availableDistricts.length === 0}
              >
                <SelectTrigger
                  aria-label="Filter kecamatan"
                  className="h-9 rounded-full px-3.5"
                >
                  <SelectValue>
                    {isLoadingRegions
                      ? "Memuat kecamatan..."
                      : getDistrictLabel(allDistricts, districtId)}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_VALUE}>Semua Kecamatan</SelectItem>
                  {availableDistricts.map((district) => (
                    <SelectItem key={district.id} value={district.id}>
                      {hasMultipleRegencies && regencyId === ALL_VALUE
                        ? `${district.name} (${district.regencyName})`
                        : district.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:hidden">
              {CATEGORY_OPTIONS.map((option) => {
                const isActive = categoryFilter === option.value;

                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => {
                      handleSelectCategory(isActive ? ALL_VALUE : option.value);
                    }}
                    className={cn(
                      "focus-visible:ring-ring/50 inline-flex h-8 shrink-0 items-center rounded-full border px-3 text-xs font-medium transition-colors outline-none focus-visible:ring-3",
                      isActive
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            {hasAnyFilter ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleResetFilters}
                className="text-muted-foreground hover:text-foreground shrink-0 rounded-full"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                <span>Reset</span>
              </Button>
            ) : null}
          </div>

          <p className="numeric text-muted-foreground text-xs sm:text-[13px]">
            {isLoadingListings
              ? "Memuat material..."
              : `Menampilkan ${visibleListings.length} dari ${totalCombinedCount} material · Terbaru`}
          </p>
        </div>
      </div>

      {isInitialLoadError ? (
        <Alert variant="destructive">
          <AlertCircle className="size-4" aria-hidden="true" />
          <AlertTitle>Gagal memuat data terbaru</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>{listingsErrorMessage}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void refetchListings();
              }}
            >
              Coba lagi
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {catalogContent}

      {infiniteScrollFooter}

      <FoodSurplusSection
        appliedQuery={appliedQuery}
        typeFilter={typeFilter}
        regencyId={regencyId}
        districtId={districtId}
        selectedRegencyName={selectedRegency?.name ?? null}
        selectedDistrictName={selectedDistrict?.name ?? null}
        page={foodPage}
        onPageChange={handleFoodPageChange}
        onResetFilters={handleResetFilters}
        onListingNavigate={handleSaveExplorePosition}
      />
    </section>
  );
};
