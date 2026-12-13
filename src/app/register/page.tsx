import Image from "next/image";
import Link from "next/link";

import { RegisterForm } from "@/features/auth/components/register-form";

export default function RegisterPage() {
  return (
    <main className="bg-background grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(440px,0.9fr)]">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-primary p-10 text-primary-foreground lg:flex xl:p-16">
        <Link href="/" aria-label="Swith, ke beranda" className="relative z-10 inline-flex w-fit rounded-sm">
          <Image alt="Swith" src="/logo/02-swith-logo-horizontal.svg" width={138} height={45} className="brightness-0 invert" priority />
        </Link>
        <div className="relative z-10 max-w-lg pb-10">
          <p className="text-primary-foreground/70 text-xs font-semibold uppercase tracking-[0.18em]">Mulai bersama Swith</p>
          <h1 className="mt-4 text-4xl font-semibold leading-tight tracking-tight xl:text-5xl">Temukan peluang dari material yang tersisa.</h1>
          <p className="text-primary-foreground/80 mt-5 max-w-md text-base leading-7">Bergabung sebagai Pemasok untuk menawarkan barang, atau sebagai Peminta untuk menemukan material yang dibutuhkan.</p>
        </div>
        <p className="text-primary-foreground/60 relative z-10 text-xs">Swith · Marketplace untuk material dan barang layak pakai</p>
      </section>
      <section className="flex min-h-dvh items-center justify-center px-5 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <Link href="/" aria-label="Swith, ke beranda" className="mb-10 inline-flex lg:hidden">
            <Image alt="Swith" src="/logo/02-swith-logo-horizontal.svg" width={124} height={40} priority />
          </Link>
          <div className="mb-7">
            <p className="text-primary text-xs font-semibold uppercase tracking-[0.16em]">Buat akun</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight">Gabung dengan Swith</h2>
            <p className="text-muted-foreground mt-2 text-sm leading-6">Pilih peran dan daftarkan akun untuk mulai menggunakan marketplace.</p>
          </div>
          <RegisterForm />
        </div>
      </section>
    </main>
  );
}
