"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type SubmissionTypeFilter = "all" | "initial" | "revision";

const FILTER_ITEMS: { value: SubmissionTypeFilter; label: string }[] = [
  { value: "all", label: "Semua jenis pengajuan" },
  { value: "initial", label: "Pengajuan awal" },
  { value: "revision", label: "Revisi" },
];

const isSubmissionTypeFilter = (
  value: unknown,
): value is SubmissionTypeFilter =>
  FILTER_ITEMS.some((item) => item.value === value);

export const VerificationFilters = ({
  value,
  onChange,
}: {
  value: SubmissionTypeFilter;
  onChange: (value: SubmissionTypeFilter) => void;
}) => (
  <Select
    items={FILTER_ITEMS}
    onValueChange={(next) => {
      if (isSubmissionTypeFilter(next)) {
        onChange(next);
      }
    }}
    value={value}
  >
    <SelectTrigger aria-label="Filter jenis pengajuan" className="w-56">
      <SelectValue />
    </SelectTrigger>
    <SelectContent>
      {FILTER_ITEMS.map((item) => (
        <SelectItem key={item.value} value={item.value}>
          {item.label}
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
);
