import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

export const ExploreCtaBanner = () => (
  <section
    aria-labelledby="explore-cta-heading"
    className="w-full px-4 pb-10 sm:px-6 sm:pb-12 lg:px-8"
  >
    <div className="bg-primary text-primary-foreground relative overflow-hidden rounded-3xl">
      <Image
        src="/images/explore/cta-circular-bg.jpg"
        alt=""
        aria-hidden
        fill
        unoptimized
        sizes="(max-width: 1280px) 100vw, 1280px"
        className="object-cover object-center"
      />

      <div
        aria-hidden
        className="from-primary/95 via-primary/85 to-primary/45 absolute inset-0 bg-linear-to-r"
      />
      <div
        aria-hidden
        className="from-primary/60 via-transparent to-primary/30 absolute inset-0 bg-linear-to-t sm:hidden"
      />

      <div className="relative flex flex-col items-start justify-between gap-6 px-6 py-10 sm:px-10 sm:py-12 lg:flex-row lg:items-center lg:gap-10 lg:px-14 lg:py-14">
        <div className="flex max-w-2xl flex-col gap-3">
          <span className="border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground w-fit rounded-full border px-3 py-1 text-xs font-medium backdrop-blur-xs">
            Untuk Pemasok &amp; Pelaku UMKM
          </span>

          <h2
            id="explore-cta-heading"
            className="text-2xl leading-tight font-semibold tracking-tight text-balance sm:text-3xl"
          >
            Punya material surplus atau bahan pangan berlebih?
          </h2>

          <p className="text-primary-foreground/90 max-w-xl text-sm leading-relaxed sm:text-base">
            Jangan biarkan bahan layak pakai terbuang percuma. Jual atau bagikan
            langsung kepada UMKM terverifikasi di Kota Bandung dengan proses
            yang cepat dan transparan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 lg:shrink-0">
          <Link
            href="/supplier/listings/new"
            className="bg-primary-foreground text-primary hover:bg-primary-foreground/90 focus-visible:ring-primary-foreground/60 inline-flex h-11 items-center gap-2 rounded-full px-6 text-sm font-semibold shadow-xs transition-colors outline-none focus-visible:ring-3"
          >
            <span>Mulai Pasang Listing</span>
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>

          <Link
            href="/register"
            className="border-primary-foreground/45 bg-primary-foreground/10 text-primary-foreground hover:bg-primary-foreground/20 focus-visible:ring-primary-foreground/60 inline-flex h-11 items-center rounded-full border px-6 text-sm font-medium backdrop-blur-xs transition-colors outline-none focus-visible:ring-3"
          >
            Daftar Sebagai Pemasok
          </Link>
        </div>
      </div>
    </div>
  </section>
);
