"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, Mail } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Separator } from "@/components/ui/separator";
import { toast } from "@/components/ui/toast";
import type { RegisterInput } from "@/shared/schemas/auth";
import { registerSchema } from "@/shared/schemas/auth";

export const RegisterForm = () => {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const {
    control,
    handleSubmit,
    register,
    reset,
    formState: { errors },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      email: "",
      password: "",
      confirmPassword: "",
      role: undefined,
    },
  });

  const handleRegisterSubmit = (data: RegisterInput) => {
    const roleLabel = data.role === "SUPPLIER" ? "Pemasok" : "Peminta";

    toast.add({
      title: "Pendaftaran berhasil (simulasi)",
      description: `Akun ${data.email} sebagai ${roleLabel} siap dibuat.`,
      type: "success",
    });

    reset();
  };

  return (
    <form
      className="space-y-5"
      noValidate
      onSubmit={(event) => {
        void handleSubmit(handleRegisterSubmit)(event);
      }}
    >
      <Field data-invalid={Boolean(errors.email)}>
        <FieldLabel htmlFor="register-email">Email</FieldLabel>
        <InputGroup>
          <InputGroupAddon align="inline-start">
            <Mail className="size-4" />
          </InputGroupAddon>
          <InputGroupInput
            aria-invalid={Boolean(errors.email)}
            autoComplete="email"
            id="register-email"
            placeholder="nama@email.com"
            type="email"
            {...register("email")}
          />
        </InputGroup>
        <FieldError errors={[errors.email]} />
      </Field>

      <Field data-invalid={Boolean(errors.password)}>
        <FieldLabel htmlFor="register-password">Kata Sandi</FieldLabel>
        <InputGroup>
          <InputGroupInput
            aria-invalid={Boolean(errors.password)}
            autoComplete="new-password"
            id="register-password"
            placeholder="Minimal 8 karakter"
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

      <Field data-invalid={Boolean(errors.confirmPassword)}>
        <FieldLabel htmlFor="register-confirm-password">
          Konfirmasi Kata Sandi
        </FieldLabel>
        <InputGroup>
          <InputGroupInput
            aria-invalid={Boolean(errors.confirmPassword)}
            autoComplete="new-password"
            id="register-confirm-password"
            placeholder="Ulangi kata sandi"
            type={showConfirmPassword ? "text" : "password"}
            {...register("confirmPassword")}
          />
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              aria-label={
                showConfirmPassword
                  ? "Sembunyikan konfirmasi kata sandi"
                  : "Tampilkan konfirmasi kata sandi"
              }
              onClick={() => {
                setShowConfirmPassword((prev) => !prev);
              }}
              size="icon-xs"
            >
              {showConfirmPassword ? (
                <EyeOff className="size-4" />
              ) : (
                <Eye className="size-4" />
              )}
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
        <FieldError errors={[errors.confirmPassword]} />
      </Field>

      <Field data-invalid={Boolean(errors.role)}>
        <FieldLabel>Pilih Peran</FieldLabel>
        <Controller
          control={control}
          name="role"
          render={({ field }) => {
            const handleRoleChange = (value: string) => {
              field.onChange(value);
            };

            return (
              <RadioGroup
                onValueChange={handleRoleChange}
                value={field.value ?? ""}
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="border-border bg-card hover:border-primary/60 has-data-checked:border-primary has-data-checked:bg-primary/5 flex items-start gap-3 rounded-lg border p-3.5 transition-colors">
                    <RadioGroupItem id="role-supplier" value="SUPPLIER" />
                    <Label htmlFor="role-supplier">
                      <div className="space-y-0.5">
                        <span className="text-foreground block text-sm font-medium">
                          Pemasok
                        </span>
                        <span className="text-muted-foreground block text-xs font-normal">
                          Salurkan atau jual barang berlebih
                        </span>
                      </div>
                    </Label>
                  </div>

                  <div className="border-border bg-card hover:border-primary/60 has-data-checked:border-primary has-data-checked:bg-primary/5 flex items-start gap-3 rounded-lg border p-3.5 transition-colors">
                    <RadioGroupItem id="role-requester" value="REQUESTER" />
                    <Label htmlFor="role-requester">
                      <div className="space-y-0.5">
                        <span className="text-foreground block text-sm font-medium">
                          Peminta
                        </span>
                        <span className="text-muted-foreground block text-xs font-normal">
                          Cari atau ajukan permintaan barang
                        </span>
                      </div>
                    </Label>
                  </div>
                </div>
              </RadioGroup>
            );
          }}
        />
        <FieldError errors={[errors.role]} />
      </Field>

      <Button className="w-full" size="lg" type="submit">
        Daftar Akun
      </Button>

      <Separator />

      <p className="text-muted-foreground text-center text-sm">
        Sudah punya akun?{" "}
        <Link
          className="text-primary font-medium underline-offset-4 hover:underline"
          href="/login"
        >
          Masuk
        </Link>
      </p>
    </form>
  );
};
