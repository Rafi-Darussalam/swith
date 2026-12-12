import Image from "next/image";
import Link from "next/link";

import { RegisterForm } from "@/features/auth/components/register-form";

export default function RegisterPage() {
  return (
    <main className="bg-background flex min-h-screen flex-col lg:grid lg:grid-cols-2">
      <section className="text-primary-foreground relative hidden min-h-screen flex-col justify-between overflow-hidden p-12 lg:flex">
        <Image
          alt="Ilustrasi berbagi dan menyalurkan barang di Swith"
          className="object-cover"
          fill
          preload
          sizes="(max-width: 1024px) 100vw, 50vw"
          src="/images/auth-banner.jpeg"
        />

        <div
          aria-hidden="true"
          className="from-foreground/80 via-foreground/25 absolute inset-x-0 top-0 h-48 bg-linear-to-b to-transparent [mask-image:linear-gradient(to_bottom,black_15%,transparent)] backdrop-blur-xs"
        />
        <div
          aria-hidden="true"
          className="from-foreground/90 via-foreground/45 absolute inset-x-0 bottom-0 h-96 bg-linear-to-t to-transparent [mask-image:linear-gradient(to_top,black_20%,transparent)] backdrop-blur-sm"
        />

        <div className="relative z-10">
          <Link className="inline-block" href="/">
            <Image
              alt="Swith"
              className="brightness-0 invert"
              height={32}
              src="/logo/02-swith-logo-horizontal.svg"
              width={120}
            />
          </Link>
        </div>

        <div className="relative z-10 max-w-md space-y-2">
          <h1 className="text-primary-foreground text-2xl font-bold tracking-tight sm:text-3xl lg:text-4xl">
            Mulai Berbagi &amp; Menemukan
          </h1>
          <p className="text-primary-foreground/85 text-sm leading-relaxed sm:text-base">
            Daftar sebagai Pemasok untuk menyalurkan barang layak pakai, atau
            sebagai Peminta untuk memenuhi kebutuhan Anda.
          </p>
        </div>
      </section>

      <section className="flex flex-1 items-center justify-center p-6 sm:p-10 lg:p-12">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden">
            <Link className="inline-block" href="/">
              <Image
                alt="Swith"
                height={32}
                src="/logo/02-swith-logo-horizontal.svg"
                width={120}
              />
            </Link>
          </div>

          <div className="space-y-1 text-center lg:text-left">
            <h2 className="text-foreground text-2xl font-semibold">
              Buat Akun Baru
            </h2>
            <p className="text-muted-foreground text-sm">
              Lengkapi data di bawah ini untuk mendaftar ke Swith.
            </p>
          </div>

          <RegisterForm />
        </div>
      </section>
    </main>
  );
}
