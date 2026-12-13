"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, Mail } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";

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
import { authClient } from "@/lib/auth-client";
import type { LoginInput } from "@/shared/schemas/auth.schema";
import { loginSchema } from "@/shared/schemas/auth.schema";

export const LoginForm = () => {
  const [showPassword, setShowPassword] = useState(false);

  const {
    handleSubmit,
    register,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const handleLoginSubmit = async (data: LoginInput) => {
    const result = await authClient.signIn.email({
      email: data.email,
      password: data.password,
    });

    if (result.error) {
      toast.add({
        title: "Login gagal",
        description: "Email atau kata sandi tidak valid.",
        type: "error",
      });
      return;
    }

    toast.add({
      title: "Login berhasil",
      description: "Selamat datang kembali di Swith.",
      type: "success",
    });

    reset();
    window.location.assign("/");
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
                setShowPassword((previous) => !previous);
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
        Masuk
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
