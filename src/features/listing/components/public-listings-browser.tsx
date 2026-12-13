"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { ArrowRight, MapPin, PackageSearch, Search } from "lucide-react";

type Listing = {
  id: string;
  title: string;
  category: string;
  listingType: "paid" | "free";
  stockQuantity: number;
  unit: string;
  pricePerUnit: number | null;
  location: { regencyName: string; districtName: string };
  thumbnailUrl: string | null;
  supplier: { businessName: string; businessType: string; isVerified: boolean };
};

type Region = { id: string; name: string; districts: { id: string; name: string }[] };

type ListingResponse = {
  data: Listing[];
  meta: { page: number; limit: number; total: number; totalPages: number };
};

const CATEGORIES = [
  { value: "", label: "Semua kategori" },
  { value: "bahan_sisa_produksi", label: "Bahan sisa produksi" },
  { value: "barang_berlebih", label: "Barang berlebih" },
  { value: "barang_bekas_layak_pakai", label: "Barang bekas layak pakai" },
];

const money = (value: number | null) =>
  value === null ? "Gratis" : new Intl.NumberFormat("id-ID", {
    style: "currency", currency: "IDR", maximumFractionDigits: 0,
  }).format(value);

const categoryLabel = (value: string) =>
  CATEGORIES.find((item) => item.value === value)?.label ?? value.replaceAll("_", " ");

export function PublicListingsBrowser() {
  const [items, setItems] = useState<Listing[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [type, setType] = useState("");
  const [regencyId, setRegencyId] = useState("");
  const [districtId, setDistrictId] = useState("");
  const [regions, setRegions] = useState<Region[]>([]);
  const [draftQuery, setDraftQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (nextPage: number, signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ page: String(nextPage), limit: "20" });
    if (query) params.set("q", query);
    if (category) params.set("category", category);
    if (type) params.set("type", type);
    if (regencyId) params.set("regencyId", regencyId);
    if (districtId) params.set("districtId", districtId);

    try {
      const response = await fetch(`/api/v1/listings?${params.toString()}`, {
        cache: "no-store",
        signal,
      });
      if (!response.ok) throw new Error("Katalog belum dapat dimuat. Coba lagi.");
      const payload = (await response.json()) as ListingResponse;
      if (!Array.isArray(payload.data) || !payload.meta) {
        throw new Error("Respons katalog tidak sesuai format.");
      }
      setItems(payload.data);
      setTotal(payload.meta.total);
      setTotalPages(payload.meta.totalPages);
      setPage(payload.meta.page);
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
  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setQuery(draftQuery.trim());
    setPage(1);
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pb-28 pt-7 sm:px-6 lg:px-8 lg:pb-16">
      <section className="mb-9 space-y-5">
        <div className="max-w-2xl space-y-2">
          <p className="text-primary text-xs font-semibold uppercase tracking-[0.16em]">Marketplace material sirkular</p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Temukan material yang masih bernilai.</h1>
          <p className="text-muted-foreground max-w-xl text-sm leading-6 sm:text-base">
            Jelajahi bahan surplus dan barang layak pakai dari berbagai wilayah.
          </p>
        </div>
        <form onSubmit={submitSearch} className="flex w-full max-w-3xl items-center gap-2 rounded-2xl border bg-card p-2 shadow-sm">
          <Search className="text-muted-foreground ml-2 size-5 shrink-0" aria-hidden="true" />
          <label className="sr-only" htmlFor="listing-search">Cari barang</label>
          <input
            id="listing-search"
            value={draftQuery}
            onChange={(event) => setDraftQuery(event.target.value)}
            placeholder="Cari bahan, produk, atau kebutuhan..."
            className="h-11 min-w-0 flex-1 bg-transparent px-2 text-sm outline-none placeholder:text-muted-foreground"
          />
          <button type="submit" className="bg-primary text-primary-foreground inline-flex h-11 items-center gap-2 rounded-xl px-4 text-sm font-medium transition-colors hover:opacity-90">
            Cari <ArrowRight className="size-4" aria-hidden="true" />
          </button>
        </form>
      </section>

      <section aria-labelledby="catalog-heading">
        <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="catalog-heading" className="text-xl font-semibold tracking-tight">Jelajahi barang</h2>
            <p className="text-muted-foreground mt-1 text-sm">{total.toLocaleString("id-ID")} barang tersedia</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="sr-only" htmlFor="listing-category">Kategori</label>
            <select id="listing-category" value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }} className="h-10 rounded-xl border bg-background px-3 text-sm">
              {CATEGORIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
            <label className="sr-only" htmlFor="listing-type">Jenis barang</label>
            <select id="listing-type" value={type} onChange={(event) => { setType(event.target.value); setPage(1); }} className="h-10 rounded-xl border bg-background px-3 text-sm">
              <option value="">Berbayar & gratis</option>
              <option value="paid">Berbayar</option>
              <option value="free">Gratis</option>
            </select>
            <label className="sr-only" htmlFor="listing-regency">Kabupaten/kota</label>
            <select id="listing-regency" value={regencyId} onChange={(event) => { setRegencyId(event.target.value); setDistrictId(""); setPage(1); }} className="h-10 rounded-xl border bg-background px-3 text-sm">
              <option value="">Semua wilayah</option>
              {regions.map((region) => <option key={region.id} value={region.id}>{region.name}</option>)}
            </select>
            <label className="sr-only" htmlFor="listing-district">Kecamatan</label>
            <select id="listing-district" value={districtId} disabled={!regencyId || !selectedRegency} onChange={(event) => { setDistrictId(event.target.value); setPage(1); }} className="h-10 rounded-xl border bg-background px-3 text-sm disabled:opacity-50">
              <option value="">Semua kecamatan</option>
              {selectedRegency?.districts.map((district) => <option key={district.id} value={district.id}>{district.name}</option>)}
            </select>
          </div>
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
            <p className="font-medium">Katalog gagal dimuat</p>
            <p className="text-muted-foreground mt-1">{error}</p>
            <button type="button" onClick={() => void load(page)} className="mt-3 text-sm font-semibold text-primary underline underline-offset-4">Coba lagi</button>
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {Array.from({ length: 10 }, (_, index) => <div key={index} className="animate-pulse space-y-3"><div className="aspect-square rounded-2xl bg-muted" /><div className="h-4 w-4/5 rounded bg-muted" /><div className="h-4 w-2/5 rounded bg-muted" /></div>)}
          </div>
        ) : !error && items.length === 0 ? (
          <div className="flex flex-col items-center rounded-2xl border border-dashed px-6 py-16 text-center">
            <PackageSearch className="text-muted-foreground size-8" aria-hidden="true" />
            <h3 className="mt-4 font-semibold">Belum ada barang yang cocok</h3>
            <p className="text-muted-foreground mt-1 max-w-sm text-sm">Coba ubah kata kunci atau hapus beberapa filter.</p>
            <button type="button" onClick={() => { setDraftQuery(""); setQuery(""); setCategory(""); setType(""); setRegencyId(""); setDistrictId(""); setPage(1); }} className="mt-4 text-sm font-semibold text-primary underline underline-offset-4">Hapus filter</button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4 xl:grid-cols-5">
            {items.map((item) => (
              <Link key={item.id} href={`/listings/${item.id}`} className="group min-w-0">
                <div className="bg-muted relative mb-3 aspect-square overflow-hidden rounded-2xl">
                  {item.thumbnailUrl ? (
                    <Image src={item.thumbnailUrl} alt={item.title} fill unoptimized sizes="(max-width: 640px) 45vw, (max-width: 1024px) 30vw, 220px" className="object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                  ) : (
                    <div className="text-muted-foreground flex h-full flex-col items-center justify-center gap-2"><PackageSearch className="size-8" /><span className="text-xs">Foto belum tersedia</span></div>
                  )}
                  <span className="absolute left-2 top-2 rounded-full bg-background/95 px-2.5 py-1 text-[11px] font-medium">{item.listingType === "free" ? "Gratis" : categoryLabel(item.category)}</span>
                </div>
                <p className="line-clamp-2 min-h-10 text-sm font-medium leading-5 group-hover:text-primary">{item.title}</p>
                <p className="mt-1 text-sm font-semibold tabular-nums">{money(item.pricePerUnit)}{item.pricePerUnit !== null ? <span className="text-muted-foreground font-normal"> / {item.unit}</span> : null}</p>
                <div className="text-muted-foreground mt-2 flex items-center gap-1 text-xs"><MapPin className="size-3.5 shrink-0" /> <span className="truncate">{item.location.districtName}, {item.location.regencyName}</span></div>
                <p className="text-muted-foreground mt-1 truncate text-xs">Stok {item.stockQuantity.toLocaleString("id-ID")} {item.unit}</p>
                <p className="text-muted-foreground mt-1 truncate text-xs">{item.supplier.businessName || "Pemasok"}{item.supplier.isVerified ? " · Terverifikasi" : ""}</p>
              </Link>
            ))}
          </div>
        )}

        {!loading && totalPages > 1 && (
          <nav aria-label="Pagination katalog" className="mt-10 flex items-center justify-center gap-3">
            <button type="button" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))} className="h-10 rounded-xl border px-4 text-sm disabled:opacity-40">Sebelumnya</button>
            <span className="text-muted-foreground text-sm tabular-nums">Halaman {page} dari {totalPages}</span>
            <button type="button" disabled={page >= totalPages} onClick={() => setPage((value) => Math.min(totalPages, value + 1))} className="h-10 rounded-xl border px-4 text-sm disabled:opacity-40">Berikutnya</button>
          </nav>
        )}
      </section>
    </div>
  );
}
