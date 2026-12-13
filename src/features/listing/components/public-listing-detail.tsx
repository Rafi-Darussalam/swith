"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, BadgeCheck, MapPin, Package, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";

type Detail = {
  id: string; title: string; category: string; listingType: "paid" | "free";
  description: string; stockQuantity: number; unit: string; pricePerUnit: number | null;
  location: { regencyName: string; districtName: string }; photos: string[];
  supplier: { businessName: string; businessType: string; regencyName: string; districtName: string; isVerified: boolean };
};

const money = (value: number | null) => value === null ? "Gratis" : new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);

export function PublicListingDetail({ id }: { id: string }) {
  const [item, setItem] = useState<Detail | null>(null);
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const response = await fetch(`/api/v1/listings/${encodeURIComponent(id)}`, { cache: "no-store", signal: controller.signal });
        if (response.status === 404) throw new Error("Barang tidak ditemukan atau sudah tidak tersedia.");
        if (!response.ok) throw new Error("Detail barang belum dapat dimuat.");
        const payload = await response.json() as { data?: Detail };
        if (!payload.data?.id) throw new Error("Respons detail barang tidak valid.");
        setItem(payload.data);
        setSelectedPhoto(payload.data.photos[0] ?? null);
      } catch (cause) {
        if (cause instanceof Error && cause.name === "AbortError") return;
        setError(cause instanceof Error ? cause.message : "Terjadi kesalahan.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void load();
    return () => controller.abort();
  }, [id]);

  if (loading) return <div className="mx-auto max-w-6xl animate-pulse px-4 py-8"><div className="mb-6 h-5 w-28 rounded bg-muted" /><div className="grid gap-8 md:grid-cols-2"><div className="aspect-square rounded-2xl bg-muted" /><div className="space-y-4"><div className="h-8 w-4/5 rounded bg-muted" /><div className="h-5 w-2/5 rounded bg-muted" /><div className="h-32 rounded-2xl bg-muted" /></div></div></div>;

  if (error || !item) return <div className="mx-auto max-w-3xl px-4 py-20 text-center"><Package className="text-muted-foreground mx-auto size-9" /><h1 className="mt-4 text-xl font-semibold">Barang tidak tersedia</h1><p className="text-muted-foreground mt-2 text-sm">{error ?? "Barang tidak ditemukan."}</p><Link href="/listings" className="mt-6 inline-flex text-sm font-semibold text-primary underline underline-offset-4">Kembali ke katalog</Link></div>;

  return (
    <main className="mx-auto max-w-6xl px-4 pb-28 pt-7 sm:px-6 lg:px-8 lg:pb-16">
      <Link href="/listings" className="text-muted-foreground mb-6 inline-flex items-center gap-2 text-sm hover:text-foreground"><ArrowLeft className="size-4" /> Kembali ke katalog</Link>
      <div className="grid gap-8 md:grid-cols-[minmax(0,1.1fr)_minmax(320px,0.9fr)] md:gap-12">
        <section>
          <div className="bg-muted relative aspect-square overflow-hidden rounded-2xl">
            {selectedPhoto ? <Image src={selectedPhoto} alt={item.title} fill unoptimized sizes="(max-width: 768px) 100vw, 55vw" className="object-cover" /> : <div className="text-muted-foreground flex h-full items-center justify-center"><Package className="size-12" /></div>}
          </div>
          {item.photos.length > 1 && <div className="mt-3 grid grid-cols-4 gap-3">{item.photos.map((photo, index) => <Button key={photo} type="button" variant="ghost" size="icon" onClick={() => setSelectedPhoto(photo)} aria-label={`Lihat foto ${index + 1} dari ${item.photos.length}`} aria-pressed={selectedPhoto === photo} className={`bg-muted relative aspect-square h-auto w-full overflow-hidden rounded-xl border-2 p-0 ${selectedPhoto === photo ? "border-primary" : "border-transparent"}`}><Image src={photo} alt={`${item.title}, foto ${index + 1}`} fill unoptimized sizes="25vw" className="object-cover" /></Button>)}</div>}
        </section>
        <section className="min-w-0">
          <div className="flex flex-wrap gap-2"><span className="rounded-full bg-muted px-3 py-1 text-xs font-medium">{item.listingType === "free" ? "Barang gratis" : "Barang berbayar"}</span><span className="rounded-full bg-muted px-3 py-1 text-xs">{item.category.replaceAll("_", " ")}</span></div>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight sm:text-3xl">{item.title}</h1>
          <p className="mt-3 text-2xl font-semibold tabular-nums">{money(item.pricePerUnit)}{item.pricePerUnit !== null && <span className="text-muted-foreground text-sm font-normal"> / {item.unit}</span>}</p>
          <div className="mt-6 grid grid-cols-2 gap-3">
            <div className="rounded-xl border p-4"><p className="text-muted-foreground text-xs">Stok tersedia</p><p className="mt-1 font-semibold">{item.stockQuantity.toLocaleString("id-ID")} {item.unit}</p></div>
            <div className="rounded-xl border p-4"><p className="text-muted-foreground text-xs">Lokasi barang</p><p className="mt-1 text-sm font-semibold">{item.location.districtName}, {item.location.regencyName}</p></div>
          </div>
          <div className="mt-7 border-t pt-6"><h2 className="font-semibold">Deskripsi</h2><p className="text-muted-foreground mt-2 whitespace-pre-wrap text-sm leading-6">{item.description}</p></div>
          <div className="mt-7 rounded-2xl border p-4 sm:p-5">
            <div className="flex items-start gap-3"><div className="bg-muted flex size-11 shrink-0 items-center justify-center rounded-full"><Package className="size-5" /></div><div className="min-w-0"><p className="font-semibold">{item.supplier.businessName || "Pemasok"}</p><p className="text-muted-foreground mt-0.5 text-sm">{item.supplier.businessType}</p>{item.supplier.isVerified && <span className="text-primary mt-2 inline-flex items-center gap-1 text-xs font-medium"><BadgeCheck className="size-4" /> Pemasok terverifikasi</span>}</div></div>
            <div className="text-muted-foreground mt-4 flex items-center gap-2 border-t pt-4 text-sm"><MapPin className="size-4" /> {item.supplier.districtName}, {item.supplier.regencyName}</div>
          </div>
          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <Link href="/login" className="bg-primary text-primary-foreground inline-flex h-12 flex-1 items-center justify-center rounded-xl px-5 text-sm font-semibold hover:opacity-90">Masuk untuk melanjutkan</Link>
            <Link href="/register" className="inline-flex h-12 items-center justify-center rounded-xl border px-5 text-sm font-semibold">Buat akun</Link>
          </div>
          <p className="text-muted-foreground mt-3 flex items-start gap-2 text-xs leading-5"><ShieldCheck className="mt-0.5 size-4 shrink-0" /> Informasi pemasok dan ketersediaan ditampilkan berdasarkan data listing yang tersedia.</p>
        </section>
      </div>
    </main>
  );
}
