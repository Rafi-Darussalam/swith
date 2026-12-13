"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { ArrowRight, MapPin, PackageSearch, Search, SlidersHorizontal } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger,
} from "@/components/ui/sheet";

type Listing = {
  id: string; title: string; category: string; listingType: "paid" | "free";
  stockQuantity: number; unit: string; pricePerUnit: number | null;
  location: { regencyName: string; districtName: string }; thumbnailUrl: string | null;
  supplier: { businessName: string; businessType: string; isVerified: boolean };
};
type Region = { id: string; name: string; districts: { id: string; name: string }[] };
type ListingResponse = { data: Listing[]; meta: { page: number; limit: number; total: number; totalPages: number } };

const CATEGORIES = [
  { value: "", label: "Semua kategori" },
  { value: "bahan_sisa_produksi", label: "Bahan sisa produksi" },
  { value: "barang_berlebih", label: "Barang berlebih" },
  { value: "barang_bekas_layak_pakai", label: "Barang bekas layak pakai" },
];
const money = (value: number | null) => value === null ? "Gratis" : new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);
const categoryLabel = (value: string) => CATEGORIES.find((item) => item.value === value)?.label ?? value.replaceAll("_", " ");

export function PublicListingsBrowser() {
  const [items, setItems] = useState<Listing[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [draftQuery, setDraftQuery] = useState("");
  const [category, setCategory] = useState("");
  const [type, setType] = useState("");
  const [regencyId, setRegencyId] = useState("");
  const [districtId, setDistrictId] = useState("");
  const [regions, setRegions] = useState<Region[]>([]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (nextPage: number, signal?: AbortSignal) => {
    setLoading(true); setError(null);
    const params = new URLSearchParams({ page: String(nextPage), limit: "20" });
    if (query) params.set("q", query);
    if (category) params.set("category", category);
    if (type) params.set("type", type);
    if (regencyId) params.set("regencyId", regencyId);
    if (districtId) params.set("districtId", districtId);
    try {
      const response = await fetch(`/api/v1/listings?${params.toString()}`, { cache: "no-store", signal });
      if (!response.ok) throw new Error("Katalog belum dapat dimuat. Coba lagi.");
      const payload = await response.json() as ListingResponse;
      if (!Array.isArray(payload.data) || !payload.meta) throw new Error("Respons katalog tidak sesuai format.");
      setItems(payload.data); setTotal(payload.meta.total); setTotalPages(payload.meta.totalPages); setPage(payload.meta.page);
    } catch (cause) {
      if (cause instanceof Error && cause.name === "AbortError") return;
      setError(cause instanceof Error ? cause.message : "Terjadi kesalahan.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [category, districtId, query, regencyId, type]);

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/v1/regions", { signal: controller.signal, cache: "force-cache" })
      .then(async (response) => { if (!response.ok) throw new Error("Wilayah tidak tersedia"); return response.json() as Promise<{ data: Region[] }>; })
      .then((payload) => setRegions(Array.isArray(payload.data) ? payload.data : []))
      .catch(() => setRegions([]));
    return () => controller.abort();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    void load(page, controller.signal);
    return () => controller.abort();
  }, [load, page]);

  const selectedRegency = regions.find((region) => region.id === regencyId);
  const activeFilters = [category, type, regencyId, districtId].filter(Boolean).length;
  const resetFilters = () => { setCategory(""); setType(""); setRegencyId(""); setDistrictId(""); setPage(1); };
  const submitSearch = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setQuery(draftQuery.trim()); setPage(1); };

  const filterControls = (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-4">
      <label className="grid gap-2 text-sm font-medium">
        Kategori
        <Select value={category} onValueChange={(value) => { setCategory(value === "all" ? "" : value ?? ""); setPage(1); }}>
          <SelectTrigger className="w-full"><SelectValue placeholder="Semua kategori" /></SelectTrigger>
          <SelectContent>{CATEGORIES.map((item) => <SelectItem key={item.value || "all"} value={item.value || "all"}>{item.label}</SelectItem>)}</SelectContent>
        </Select>
      </label>
      <label className="grid gap-2 text-sm font-medium">
        Jenis penawaran
        <Select value={type || "all"} onValueChange={(value) => { setType(value === "all" ? "" : value ?? ""); setPage(1); }}>
          <SelectTrigger className="w-full"><SelectValue placeholder="Semua jenis" /></SelectTrigger>
          <SelectContent><SelectItem value="all">Berbayar & gratis</SelectItem><SelectItem value="paid">Berbayar</SelectItem><SelectItem value="free">Gratis</SelectItem></SelectContent>
        </Select>
      </label>
      <label className="grid gap-2 text-sm font-medium">
        Kabupaten / kota
        <Select value={regencyId || "all"} onValueChange={(value) => { setRegencyId(value === "all" ? "" : value ?? ""); setDistrictId(""); setPage(1); }}>
          <SelectTrigger className="w-full"><SelectValue placeholder="Semua wilayah" /></SelectTrigger>
          <SelectContent><SelectItem value="all">Semua wilayah</SelectItem>{regions.map((region) => <SelectItem key={region.id} value={region.id}>{region.name}</SelectItem>)}</SelectContent>
        </Select>
      </label>
      <label className="grid gap-2 text-sm font-medium">
        Kecamatan
        <Select value={districtId || "all"} disabled={!selectedRegency} onValueChange={(value) => { setDistrictId(value === "all" ? "" : value ?? ""); setPage(1); }}>
          <SelectTrigger className="w-full"><SelectValue placeholder="Semua kecamatan" /></SelectTrigger>
          <SelectContent><SelectItem value="all">Semua kecamatan</SelectItem>{selectedRegency?.districts.map((district) => <SelectItem key={district.id} value={district.id}>{district.name}</SelectItem>)}</SelectContent>
        </Select>
      </label>
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pb-28 pt-7 sm:px-6 lg:px-8 lg:pb-16">
      <section className="mb-10 space-y-6">
        <div className="max-w-2xl space-y-3">
          <p className="text-primary text-xs font-semibold uppercase tracking-[0.14em]">Marketplace material sirkular</p>
          <h1 className="max-w-xl text-3xl font-semibold leading-tight tracking-tight sm:text-[2.65rem]">Temukan material yang masih punya nilai.</h1>
          <p className="text-muted-foreground max-w-xl text-sm leading-6">Jelajahi bahan surplus dan barang layak pakai dari pemasok di berbagai wilayah.</p>
        </div>
        <form onSubmit={submitSearch} className="flex w-full max-w-3xl items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="text-muted-foreground pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2" aria-hidden="true" />
            <Input id="listing-search" value={draftQuery} onChange={(event) => setDraftQuery(event.target.value)} placeholder="Cari bahan, produk, atau kebutuhan..." className="h-12 rounded-full pl-10" />
          </div>
          <Button type="submit" className="h-12 rounded-full px-5">Cari <ArrowRight className="size-4" /></Button>
        </form>
      </section>

      <section aria-labelledby="catalog-heading">
        <div className="mb-5 flex items-center justify-between gap-4">
          <div>
            <h2 id="catalog-heading" className="text-xl font-semibold tracking-tight">Semua barang</h2>
            <p className="text-muted-foreground mt-1 text-sm">{total.toLocaleString("id-ID")} hasil</p>
          </div>
          <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
            <SheetTrigger render={<Button variant="outline" className="h-10 rounded-full px-4" />}>
              <SlidersHorizontal className="size-4" /> Filter {activeFilters > 0 ? `(${activeFilters})` : ""}
            </SheetTrigger>
            <SheetContent side="bottom" className="max-h-[88dvh] rounded-t-2xl">
              <SheetHeader className="px-5 pt-5 text-left">
                <SheetTitle>Filter barang</SheetTitle>
                <SheetDescription>Persempit hasil berdasarkan kategori, penawaran, dan wilayah.</SheetDescription>
              </SheetHeader>
              <div className="overflow-y-auto px-5 py-4">{filterControls}</div>
              <SheetFooter className="border-t px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 sm:flex-row sm:justify-between">
                <Button variant="ghost" onClick={resetFilters}>Hapus filter</Button>
                <Button onClick={() => setFiltersOpen(false)}>Tampilkan {total.toLocaleString("id-ID")} hasil</Button>
              </SheetFooter>
            </SheetContent>
          </Sheet>
        </div>
        <div className="mb-6 hidden lg:block">
          {filterControls}
        </div>

        {error && <div role="alert" className="border-destructive/30 bg-destructive/5 rounded-xl border p-4 text-sm">
          <p className="font-medium">Katalog gagal dimuat</p><p className="text-muted-foreground mt-1">{error}</p>
          <Button variant="link" className="mt-2 h-auto p-0" onClick={() => void load(page)}>Coba lagi</Button>
        </div>}

        {loading ? (
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 8 }, (_, index) => <div key={index} className="animate-pulse space-y-3"><div className="aspect-square rounded-xl bg-muted" /><div className="h-4 w-4/5 rounded bg-muted" /><div className="h-4 w-2/5 rounded bg-muted" /></div>)}
          </div>
        ) : !error && items.length === 0 ? (
          <div className="flex flex-col items-center border-y px-6 py-16 text-center">
            <PackageSearch className="text-muted-foreground size-8" aria-hidden="true" />
            <h3 className="mt-4 font-semibold">Belum ada barang yang cocok</h3>
            <p className="text-muted-foreground mt-1 max-w-sm text-sm">Coba ubah kata kunci atau hapus beberapa filter.</p>
            <Button variant="link" onClick={() => { setDraftQuery(""); setQuery(""); resetFilters(); }} className="mt-3">Hapus pencarian dan filter</Button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4 xl:grid-cols-5">
            {items.map((item) => (
              <Link key={item.id} href={`/listings/${item.id}`} className="group min-w-0">
                <div className="bg-muted relative mb-3 aspect-square overflow-hidden rounded-xl">
                  {item.thumbnailUrl ? <Image src={item.thumbnailUrl} alt={item.title} fill unoptimized sizes="(max-width: 640px) 45vw, (max-width: 1024px) 30vw, 220px" className="object-cover transition-transform duration-300 group-hover:scale-[1.025]" /> :
                    <div className="text-muted-foreground flex h-full flex-col items-center justify-center gap-2"><PackageSearch className="size-7" /><span className="text-xs">Foto belum tersedia</span></div>}
                </div>
                <p className="line-clamp-2 min-h-10 text-sm leading-5 group-hover:underline group-hover:underline-offset-2">{item.title}</p>
                <p className="mt-1.5 text-sm font-semibold tabular-nums">{money(item.pricePerUnit)}{item.pricePerUnit !== null && <span className="text-muted-foreground font-normal"> / {item.unit}</span>}</p>
                <p className="text-muted-foreground mt-1 text-xs">{categoryLabel(item.category)} · {item.listingType === "free" ? "Gratis" : "Berbayar"}</p>
                <div className="text-muted-foreground mt-2 flex items-center gap-1 text-xs"><MapPin className="size-3.5 shrink-0" /><span className="truncate">{item.location.districtName}, {item.location.regencyName}</span></div>
                <p className="text-muted-foreground mt-1 truncate text-xs">{item.supplier.businessName || "Pemasok"}{item.supplier.isVerified ? " · Terverifikasi" : ""}</p>
              </Link>
            ))}
          </div>
        )}
        {!loading && totalPages > 1 && <nav aria-label="Pagination katalog" className="mt-10 flex items-center justify-center gap-3">
          <Button variant="outline" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>Sebelumnya</Button>
          <span className="text-muted-foreground text-sm tabular-nums">Halaman {page} dari {totalPages}</span>
          <Button variant="outline" disabled={page >= totalPages} onClick={() => setPage((value) => Math.min(totalPages, value + 1))}>Berikutnya</Button>
        </nav>}
      </section>
    </div>
  );
}
