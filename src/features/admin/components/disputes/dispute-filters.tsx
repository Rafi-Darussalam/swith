"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type DisputeStatusFilter = "all" | "open" | "decided" | "needs_action";

const FILTER_ITEMS: { value: DisputeStatusFilter; label: string }[] = [
  { value: "open", label: "Menunggu keputusan" },
  { value: "needs_action", label: "Settlement perlu tindak lanjut" },
  { value: "decided", label: "Sudah diputuskan" },
  { value: "all", label: "Semua sengketa" },
];

export const isDisputeStatusFilter = (
  value: unknown,
): value is DisputeStatusFilter =>
  FILTER_ITEMS.some((item) => item.value === value);

export const DisputeFilters = ({
  value,
  onChange,
}: {
  value: DisputeStatusFilter;
  onChange: (value: DisputeStatusFilter) => void;
}) => (
  <Select
    items={FILTER_ITEMS}
    onValueChange={(next) => {
      if (isDisputeStatusFilter(next)) {
        onChange(next);
      }
    }}
    value={value}
  >
    <SelectTrigger aria-label="Filter status sengketa" className="w-64">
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
