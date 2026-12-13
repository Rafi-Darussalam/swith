"use client";

import { useEffect, useId, useState } from "react";

import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface Region {
  id: string;
  name: string;
  districts: { id: string; name: string }[];
}

interface RegionSelectFieldsProps {
  regencyId: string;
  districtId: string;
  onRegencyChange: (value: string) => void;
  onDistrictChange: (value: string) => void;
  disabled?: boolean;
  regencyError?: string;
  districtError?: string;
}

export const RegionSelectFields = ({
  regencyId,
  districtId,
  onRegencyChange,
  onDistrictChange,
  disabled = false,
  regencyError,
  districtError,
}: RegionSelectFieldsProps) => {
  const regencySelectId = useId();
  const districtSelectId = useId();
  const [regions, setRegions] = useState<Region[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    const loadRegions = async () => {
      try {
        const response = await fetch("/api/v1/regions", {
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error("Daftar wilayah gagal dimuat.");
        }

        const payload: unknown = await response.json();

        if (
          typeof payload !== "object" ||
          payload === null ||
          !("data" in payload) ||
          !Array.isArray(payload.data)
        ) {
          throw new Error("Respons daftar wilayah tidak valid.");
        }

        setRegions(payload.data as Region[]);
        setLoadError(null);
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") {
          return;
        }

        setLoadError(
          error instanceof Error
            ? error.message
            : "Daftar wilayah gagal dimuat."
        );
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    };

    void loadRegions();

    return () => controller.abort();
  }, []);

  const selectedRegency = regions.find((region) => region.id === regencyId);
  const districts = selectedRegency?.districts ?? [];

  return (
    <div className="space-y-2">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field data-invalid={Boolean(regencyError)}>
          <FieldLabel htmlFor={regencySelectId}>Kota / Kabupaten</FieldLabel>
          <Select
            value={regencyId}
            onValueChange={(value) => {
              if (value !== null && value !== "") {
                onRegencyChange(value);
                onDistrictChange("");
              }
            }}
            disabled={disabled || isLoading || loadError !== null}
          >
            <SelectTrigger
              id={regencySelectId}
              aria-invalid={Boolean(regencyError)}
            >
              <SelectValue
                placeholder={
                  isLoading ? "Memuat wilayah..." : "Pilih kota/kabupaten"
                }
              />
            </SelectTrigger>
            <SelectContent>
              {regions.map((regency) => (
                <SelectItem key={regency.id} value={regency.id}>
                  {regency.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldError errors={[{ message: regencyError }]} />
        </Field>

        <Field data-invalid={Boolean(districtError)}>
          <FieldLabel htmlFor={districtSelectId}>Kecamatan</FieldLabel>
          <Select
            value={districtId}
            onValueChange={(value) => {
              if (value !== null && value !== "") {
                onDistrictChange(value);
              }
            }}
            disabled={
              disabled || isLoading || loadError !== null || !regencyId
            }
          >
            <SelectTrigger
              id={districtSelectId}
              aria-invalid={Boolean(districtError)}
            >
              <SelectValue
                placeholder={
                  regencyId ? "Pilih kecamatan" : "Pilih kota/kabupaten dulu"
                }
              />
            </SelectTrigger>
            <SelectContent>
              {districts.map((district) => (
                <SelectItem key={district.id} value={district.id}>
                  {district.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldError errors={[{ message: districtError }]} />
        </Field>
      </div>
      {loadError !== null && (
        <p className="text-destructive text-xs" role="alert">
          {loadError} Muat ulang halaman untuk mencoba lagi.
        </p>
      )}
    </div>
  );
};
