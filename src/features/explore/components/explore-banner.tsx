import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

export const ExploreBanner = () => (
  <section
    aria-labelledby="explore-hero-heading"
    className="bg-primary text-primary-foreground relative w-full overflow-hidden rounded-t-[calc(1rem-1px)]"
  >
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <svg
        viewBox="0 0 1440 360"
        fill="none"
        preserveAspectRatio="none"
        className="size-full opacity-20"
      >
        <path
          d="M-60 290C180 180 420 340 720 220C1020 100 1220 260 1500 130V380H-60V290Z"
          fill="currentColor"
        />
      </svg>
    </div>

    <div className="relative grid w-full items-center gap-6 px-4 py-6 sm:px-6 sm:py-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-10 lg:px-8 lg:py-10">
      <div className="flex max-w-2xl flex-col gap-3 sm:gap-4">
        <h1
          id="explore-hero-heading"
          className="text-2xl leading-tight font-semibold tracking-tight text-balance sm:text-3xl lg:text-4xl"
        >
          Material surplus siap pakai untuk produksi UMKM
        </h1>

        <p className="text-primary-foreground/85 max-w-xl text-sm leading-relaxed sm:text-base">
          Temukan bahan sisa produksi, barang berlebih, dan barang bekas layak
          pakai dari pemasok terverifikasi di Kota Bandung dengan harga dan stok
          transparan.
        </p>

        <div className="mt-1 flex flex-wrap items-center gap-2.5 sm:gap-3">
          <a
            href="#katalog-material"
            className="bg-primary-foreground text-primary hover:bg-primary-foreground/90 focus-visible:ring-primary-foreground/60 inline-flex h-10 items-center gap-2 rounded-full px-5 text-sm font-semibold transition-colors outline-none focus-visible:ring-3"
          >
            <span>Mulai Jelajah</span>
            <ArrowRight className="size-4" aria-hidden="true" />
          </a>

          <Link
            href="/supplier/listings/new"
            className="border-primary-foreground/45 text-primary-foreground hover:bg-primary-foreground/10 focus-visible:ring-primary-foreground/60 inline-flex h-10 items-center rounded-full border px-5 text-sm font-medium transition-colors outline-none focus-visible:ring-3"
          >
            Jual / Bagikan Material
          </Link>
        </div>
      </div>

      <div className="relative mx-auto w-full max-w-md lg:mx-0 lg:max-w-none">
        <div className="relative aspect-16/8 w-full">
          <Image
            src="/images/explore/hero-materials.png"
            alt="Tumpukan material surplus berkualitas berupa kain katun roll, potongan kayu jati, dan lembaran kardus"
            fill
            preload
            sizes="(max-width: 1023px) 100vw, 42vw"
            className="object-contain object-center drop-shadow-[0_14px_24px_rgba(0,0,0,0.22)] lg:object-right"
          />
        </div>
      </div>
    </div>
  </section>
);
