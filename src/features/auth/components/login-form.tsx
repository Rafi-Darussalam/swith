"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, Mail } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Separator } from "@/components/ui/separator";
import { toast } from "@/components/ui/toast";
import type { LoginInput } from "@/shared/schemas/auth.schema";
import { loginSchema } from "@/shared/schemas/auth.schema";

const getLoginErrorMessage = (status: number) => {
  if (status === 429) {
    return "Terlalu banyak percobaan login. Silakan coba lagi nanti.";
  }

  if (status === 503) {
    return "Layanan sedang tidak tersedia. Silakan coba lagi beberapa saat.";
  }

  return "Email atau kata sandi tidak valid.";
};

const meResponseSchema = z.object({
  data: z.object({
    redirectPath: z.string(),
  }),
});

type MeResponse = z.infer<typeof meResponseSchema>;

const getRedirectPath = (payload: MeResponse) => {
  const path = payload.data.redirectPath;

  return path.startsWith("/") && !path.startsWith("//") ? path : null;
};

export const LoginForm = () => {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);

  const {
    handleSubmit,
    register,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const handleLoginSubmit = async (data: LoginInput) => {
    try {
      const response = await fetch("/api/auth/sign-in/email", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({
          email: data.email,
          password: data.password,
        }),
      });

      if (!response.ok) {
        toast.add({
          title: "Login gagal",
          description: getLoginErrorMessage(response.status),
          type: "error",
        });

        return;
      }

      const meUrl = new URL("/api/v1/me", window.location.origin);

      const callbackUrl = new URLSearchParams(window.location.search).get(
        "callbackUrl",
      );

      if (callbackUrl !== null) {
        meUrl.searchParams.set("callbackUrl", callbackUrl);
      }

      const meResponse = await fetch(meUrl, {
        credentials: "same-origin",
        cache: "no-store",
      });

      if (!meResponse.ok) {
        toast.add({
          title: "Login berhasil, tetapi profil sesi gagal dimuat",
          description: "Muat ulang halaman untuk melanjutkan.",
          type: "error",
        });

        return;
      }

      const mePayload: unknown = await meResponse.json();
      const parsedMeResponse = meResponseSchema.safeParse(mePayload);

      if (!parsedMeResponse.success) {
        toast.add({
          title: "Login berhasil, tetapi tujuan halaman tidak tersedia",
          description: "Muat ulang halaman untuk melanjutkan.",
          type: "error",
        });

        return;
      }

      const redirectPath = getRedirectPath(parsedMeResponse.data);

      if (redirectPath === null) {
        toast.add({
          title: "Login berhasil, tetapi tujuan halaman tidak tersedia",
          description: "Muat ulang halaman untuk melanjutkan.",
          type: "error",
        });

        return;
      }

      router.replace(redirectPath);
      router.refresh();
    } catch {
      toast.add({
        title: "Login gagal",
        description:
          "Tidak dapat terhubung ke layanan. Silakan coba lagi nanti.",
        type: "error",
      });
    }
  };

  return (
    <form
      className="space-y-5"
      noValidate
      onSubmit={(event) => {
        void handleSubmit(handleLoginSubmit)(event);
      }}
    >
      <Field data-invalid={Boolean(errors.email)}>
        <FieldLabel htmlFor="login-email">Email</FieldLabel>
        <InputGroup>
          <InputGroupAddon align="inline-start">
            <Mail className="size-4" />
          </InputGroupAddon>
          <InputGroupInput
            aria-invalid={Boolean(errors.email)}
            autoComplete="email"
            id="login-email"
            placeholder="nama@email.com"
            type="email"
            {...register("email")}
          />
        </InputGroup>
        <FieldError errors={[errors.email]} />
      </Field>

      <Field data-invalid={Boolean(errors.password)}>
        <FieldLabel htmlFor="login-password">Kata Sandi</FieldLabel>
        <InputGroup>
          <InputGroupInput
            aria-invalid={Boolean(errors.password)}
            autoComplete="current-password"
            id="login-password"
            placeholder="Masukkan kata sandi"
            type={showPassword ? "text" : "password"}
            {...register("password")}
          />
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              aria-label={
                showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"
              }
              onClick={() => {
                setShowPassword((prev) => !prev);
              }}
              size="icon-xs"
              type="button"
            >
              {showPassword ? (
                <EyeOff className="size-4" />
              ) : (
                <Eye className="size-4" />
              )}
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
        <FieldError errors={[errors.password]} />
      </Field>

      <Button
        className="w-full"
        disabled={isSubmitting}
        size="lg"
        type="submit"
      >
        {isSubmitting ? "Memproses..." : "Masuk"}
      </Button>

      <Separator />

      <p className="text-muted-foreground text-center text-sm">
        Belum punya akun?{" "}
        <Link
          className="text-primary font-medium underline-offset-4 hover:underline"
          href="/register"
        >
          Daftar
        </Link>
      </p>
    </form>
  );
};
