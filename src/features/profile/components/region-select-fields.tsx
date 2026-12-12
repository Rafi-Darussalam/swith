"use client";

import { useId } from "react";

import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MOCK_REGIONS } from "@/shared/data/mock-regions";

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

  const selectedRegency = MOCK_REGIONS.find((r) => r.id === regencyId);
  const districts = selectedRegency?.districts ?? [];

  return (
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
          disabled={disabled}
        >
          <SelectTrigger
            id={regencySelectId}
            aria-invalid={Boolean(regencyError)}
          >
            <SelectValue placeholder="Pilih kota/kabupaten" />
          </SelectTrigger>
          <SelectContent>
            {MOCK_REGIONS.map((regency) => (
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
          disabled={disabled || !regencyId}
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
  );
};
