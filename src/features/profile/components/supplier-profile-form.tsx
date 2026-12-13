"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, CheckCircle2, Clock, Phone } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";

import { FileUploadField } from "@/components/shared/file-upload-field";
import type { UploadedFileItem } from "@/components/shared/file-upload-field";
import { StatusBadge } from "@/components/shared/status-badge";
import type { VerificationStatus } from "@/components/shared/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { submitSupplierProfileAction } from "@/modules/profile/actions";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { SupplierProfileView } from "@/modules/profile/profile-service";
import {
  SUPPLIER_BUSINESS_TYPES,
  supplierProfileSchema,
} from "@/shared/schemas/profile";
import type { SupplierProfileInput } from "@/shared/schemas/profile";

import { RegionSelectFields } from "./region-select-fields";

const BUSINESS_TYPE_LABELS: Record<
  (typeof SUPPLIER_BUSINESS_TYPES)[number],
  string
> = {
  pabrik: "Pabrik",
  toko: "Toko",
  bengkel: "Bengkel",
  lainnya: "Lainnya",
};

const SUPPLIER_SERVER_FIELDS = [
  "name",
  "businessType",
  "regencyId",
  "districtId",
  "whatsapp",
  "verificationFileIds",
  "payoutChannel",
  "payoutAccountNumber",
  "payoutAccountHolder",
] as const satisfies readonly (keyof SupplierProfileInput)[];

interface SupplierProfileFormProps {
  profile: SupplierProfileView;
  status: VerificationStatus;
}

const getSupplierSubmission = (
  profile: SupplierProfileView,
  status: VerificationStatus
) =>
  status === "verified"
    ? (profile.activeProfile ?? profile.latestSubmission)
    : (profile.latestSubmission ?? profile.activeProfile);

interface SupplierProfileNoticesProps {
  status: VerificationStatus;
  rejectionReason?: string | null;
  submitSuccess: boolean;
  submitError: string | null;
}

const SupplierProfileNotices = ({
  status,
  rejectionReason,
  submitSuccess,
  submitError,
}: SupplierProfileNoticesProps) => (
  <>
    {status === "pending" && (
      <Alert>
        <Clock className="size-4" />
        <AlertTitle>Menunggu Verifikasi Admin</AlertTitle>
        <AlertDescription>
          Profil sedang ditinjau dan tidak dapat diubah hingga Admin
          memberikan keputusan.
        </AlertDescription>
      </Alert>
    )}

    {status === "rejected" && (
      <Alert variant="destructive">
        <AlertCircle className="size-4" />
        <AlertTitle>Pengajuan Ditolak</AlertTitle>
        <AlertDescription>
          {rejectionReason ??
            "Berkas pendukung kurang jelas. Silakan perbaiki dan kirim ulang."}
        </AlertDescription>
      </Alert>
    )}

    {status === "verified" && (
      <Alert>
        <CheckCircle2 className="text-primary size-4" />
        <AlertTitle>Akun Terverifikasi</AlertTitle>
        <AlertDescription>
          Profil ini tetap menjadi profil aktif. Pengajuan revisi profil
          (US-105) belum tersedia pada backend saat ini, sehingga data
          terverifikasi tetap hanya-baca sampai alur revisi diintegrasikan.
        </AlertDescription>
      </Alert>
    )}

    {submitError !== null && (
      <Alert variant="destructive" role="alert">
        <AlertTitle>Pengajuan gagal dikirim</AlertTitle>
        <AlertDescription>{submitError}</AlertDescription>
      </Alert>
    )}

    {submitSuccess && (
      <Alert>
        <CheckCircle2 className="text-primary size-4" />
        <AlertTitle>Profil Dikirim</AlertTitle>
        <AlertDescription>
          Data profil usaha berhasil dikirim untuk verifikasi Admin.
        </AlertDescription>
      </Alert>
    )}
  </>
);

export const SupplierProfileForm = ({
  profile,
  status,
}: SupplierProfileFormProps) => {
  const router = useRouter();
  const submission = getSupplierSubmission(profile, status);

  const initialFiles: UploadedFileItem[] =
    status === "rejected"
      ? []
      : (
          submission?.files.map((file, index) => ({
            id: file.fileId,
            name: `Berkas pendukung ${index + 1}`,
            size: file.sizeBytes,
          })) ?? []
        );

  const [files, setFiles] = useState<UploadedFileItem[]>(initialFiles);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const isReadOnly = status === "pending" || status === "verified";

  const submitLabel =
    status === "rejected"
      ? "Kirim Ulang Verifikasi"
      : "Simpan & Kirim Verifikasi";

  const {
    register,
    control,
    handleSubmit,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SupplierProfileInput>({
    resolver: zodResolver(supplierProfileSchema),
    defaultValues: {
      name: submission?.businessName ?? "",
      businessType: submission?.businessType,
      regencyId: submission?.regencyId ?? "",
      districtId: submission?.districtId ?? "",
      whatsapp: submission?.whatsappNumber ?? "",
      verificationFileIds: initialFiles.map((file) => file.id),
    },
  });

  const handleFilesChange = (nextFiles: UploadedFileItem[]) => {
    setFiles(nextFiles);
    setValue(
      "verificationFileIds",
      nextFiles.map((file) => file.id),
      { shouldValidate: true }
    );
  };

  const onSubmit = async (data: SupplierProfileInput) => {
    setSubmitSuccess(false);
    setSubmitError(null);

    try {
      const result = await submitSupplierProfileAction(data);

      if (!result.ok) {
        for (const [fieldName, messages] of Object.entries(
          result.error.fieldErrors ?? {}
        )) {
          const [message] = messages;

          const field = SUPPLIER_SERVER_FIELDS.find(
            (candidate) => candidate === fieldName
          );

          if (message !== undefined && field !== undefined) {
            setError(field, { type: "server", message });
          }
        }

        setSubmitError(result.error.message);

        return;
      }

      setSubmitSuccess(true);
      router.refresh();
    } catch {
      setSubmitError("Tidak dapat menghubungi server. Periksa koneksi lalu coba lagi.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-lg font-semibold tracking-tight">
          Profil Usaha Pemasok
        </h1>
        <StatusBadge status={status} />
      </div>

      <SupplierProfileNotices
        status={status}
        rejectionReason={submission?.rejectionReason}
        submitSuccess={submitSuccess}
        submitError={submitError}
      />

      <form
        onSubmit={(event) => {
          void handleSubmit(onSubmit)(event);
        }}
        className="grid gap-6 lg:grid-cols-12 lg:items-start"
      >
        <div className="space-y-6 lg:col-span-8">
          <section className="border-border bg-card space-y-4 rounded-xl border p-4 sm:p-5">
            <div>
              <h2 className="text-sm font-semibold">Identitas Usaha</h2>
              <p className="text-muted-foreground text-xs">
                Nama dan jenis usaha akan tampil di halaman publik setelah
                terverifikasi.
              </p>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <Field data-invalid={Boolean(errors.name)}>
                <FieldLabel htmlFor="supplier-name">Nama Usaha</FieldLabel>
                <Input
                  aria-invalid={Boolean(errors.name)}
                  disabled={isReadOnly}
                  id="supplier-name"
                  placeholder="Contoh: CV Sinar Tekstil"
                  {...register("name")}
                />
                <FieldError errors={[errors.name]} />
              </Field>

              <Field data-invalid={Boolean(errors.businessType)}>
                <FieldLabel htmlFor="supplier-business-type">
                  Jenis Usaha
                </FieldLabel>
                <Controller
                  name="businessType"
                  control={control}
                  render={({ field }) => (
                    <Select
                      value={field.value ?? ""}
                      onValueChange={(value) => {
                        field.onChange(value);
                      }}
                      disabled={isReadOnly}
                    >
                      <SelectTrigger
                        id="supplier-business-type"
                        aria-invalid={Boolean(errors.businessType)}
                      >
                        <SelectValue placeholder="Pilih jenis usaha" />
                      </SelectTrigger>
                      <SelectContent>
                        {SUPPLIER_BUSINESS_TYPES.map((type) => (
                          <SelectItem key={type} value={type}>
                            {BUSINESS_TYPE_LABELS[type]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                <FieldError errors={[errors.businessType]} />
              </Field>
            </div>
          </section>

          <section className="border-border bg-card space-y-4 rounded-xl border p-4 sm:p-5">
            <div>
              <h2 className="text-sm font-semibold">Lokasi & Kontak</h2>
              <p className="text-muted-foreground text-xs">
                Nomor WhatsApp tidak pernah ditampilkan di halaman publik.
              </p>
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
              <div className="lg:col-span-2">
                <Controller
                  name="regencyId"
                  control={control}
                  render={({ field: regencyField }) => (
                    <Controller
                      name="districtId"
                      control={control}
                      render={({ field: districtField }) => (
                        <RegionSelectFields
                          regencyId={regencyField.value}
                          districtId={districtField.value}
                          onRegencyChange={(value) => {
                            regencyField.onChange(value);
                          }}
                          onDistrictChange={(value) => {
                            districtField.onChange(value);
                          }}
                          disabled={isReadOnly}
                          regencyError={errors.regencyId?.message}
                          districtError={errors.districtId?.message}
                        />
                      )}
                    />
                  )}
                />
              </div>

              <Field data-invalid={Boolean(errors.whatsapp)}>
                <FieldLabel htmlFor="supplier-whatsapp">
                  <Phone
                    className="text-muted-foreground size-3.5"
                    aria-hidden="true"
                  />
                  Nomor WhatsApp
                </FieldLabel>
                <Input
                  id="supplier-whatsapp"
                  type="tel"
                  placeholder="081234567890 atau +6281234567890"
                  disabled={isReadOnly}
                  aria-invalid={Boolean(errors.whatsapp)}
                  {...register("whatsapp")}
                />
                <FieldError errors={[errors.whatsapp]} />
              </Field>
            </div>
          </section>
        </div>

        <div className="lg:sticky lg:top-20 lg:col-span-4">
          <section className="border-border bg-card rounded-xl border p-4 sm:p-5">
            <FileUploadField
              value={files}
              onChange={handleFilesChange}
              disabled={isReadOnly}
              error={errors.verificationFileIds?.message}
            />
          </section>
        </div>

        {!isReadOnly && (
          <div className="flex justify-end lg:col-span-8">
            <Button type="submit" size="lg" disabled={isSubmitting}>
              {isSubmitting ? "Mengirim..." : submitLabel}
            </Button>
          </div>
        )}
      </form>
    </div>
  );
};
