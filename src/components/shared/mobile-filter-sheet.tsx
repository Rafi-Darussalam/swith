"use client";

import {
  AlertCircle,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import * as React from "react";

import type { FilterGroupConfig } from "@/components/shared/filter-dropdown";
import { Skeleton } from "@/components/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";

export type MobileFilterSheetProps = {
  groups: FilterGroupConfig[];
  onReset?: () => void;
  onApply?: () => void;
  onOpenChange?: (open: boolean) => void;
  triggerLabel?: string;
  title?: string;
  description?: string;
  applyLabel?: string;
  resetLabel?: string;
  activeCount?: number;
  disabled?: boolean;
  isLoading?: boolean;
  isError?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  className?: string;
};

/**
 * The parent owns draft state so closing the drawer can discard unapplied changes.
 */
export const MobileFilterSheet = ({
  groups,
  onReset,
  onApply,
  onOpenChange,
  triggerLabel = "Filter",
  title = "Filter Pencarian",
  description = "Sesuaikan kriteria untuk menyaring hasil listing.",
  applyLabel = "Terapkan",
  resetLabel = "Reset",
  activeCount = 0,
  disabled = false,
  isLoading = false,
  isError = false,
  errorMessage = "Gagal memuat opsi filter.",
  onRetry,
  className,
}: MobileFilterSheetProps) => {
  const [open, setOpen] = React.useState(false);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    onOpenChange?.(nextOpen);
  };

  return (
    <Drawer
      open={open}
      onOpenChange={handleOpenChange}
      swipeDirection="down"
      showSwipeHandle
    >
      <DrawerTrigger
        render={
          <Button
            type="button"
            variant="outline"
            disabled={disabled}
            className={className}
          >
            <SlidersHorizontal aria-hidden="true" />
            <span>{triggerLabel}</span>
            {activeCount > 0 && (
              <Badge variant="secondary" className="ml-1 px-1.5 py-0 text-xs">
                {activeCount}
              </Badge>
            )}
          </Button>
        }
      />

      <DrawerContent className="max-h-[85vh]">
        <DrawerHeader>
          <DrawerTitle>{title}</DrawerTitle>
          <DrawerDescription>{description}</DrawerDescription>
        </DrawerHeader>

        <div className="flex flex-col gap-4 px-4 py-2">
          {isLoading ? (
            <div className="flex flex-col gap-4">
              {[1, 2, 3].map((item) => (
                <div key={item} className="flex flex-col gap-2">
                  <Skeleton shape="line" width={96} height={14} />
                  <Skeleton
                    shape="block"
                    width="100%"
                    height={36}
                    className="rounded-md"
                  />
                </div>
              ))}
            </div>
          ) : isError ? (
            <Alert variant="destructive">
              <AlertCircle className="size-4" />
              <AlertTitle>Filter gagal dimuat</AlertTitle>
              <AlertDescription className="flex items-center justify-between gap-4">
                <span>{errorMessage}</span>
                {onRetry && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={onRetry}
                  >
                    <RefreshCw className="size-3.5" aria-hidden="true" />
                    <span>Coba lagi</span>
                  </Button>
                )}
              </AlertDescription>
            </Alert>
          ) : (
            groups.map((group) => {
              if (group.type === "single") {
                const selectedOption = group.options.find(
                  (option) => option.value === group.value,
                );
                const displayLabel =
                  group.disabled && group.disabledHint
                    ? group.disabledHint
                    : (selectedOption?.label ?? `Semua ${group.label}`);

                return (
                  <div key={group.id} className="flex flex-col gap-2">
                    <Label htmlFor={`mobile-filter-${group.id}`}>
                      {group.label}
                    </Label>
                    <Select
                      value={group.value || "__all__"}
                      onValueChange={(nextValue) =>
                        group.onChange(
                          nextValue === "__all__" ? "" : (nextValue ?? ""),
                        )
                      }
                      disabled={group.disabled}
                    >
                      <SelectTrigger
                        id={`mobile-filter-${group.id}`}
                        className="w-full"
                      >
                        <SelectValue>{displayLabel}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__all__">
                          Semua {group.label}
                        </SelectItem>
                        {group.options.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                );
              }

              return (
                <div key={group.id} className="flex flex-col gap-2">
                  <Label>{group.label}</Label>
                  <div className="flex flex-wrap gap-2">
                    {group.options.map((option) => {
                      const isSelected = group.value.includes(option.value);
                      return (
                        <Button
                          key={option.value}
                          type="button"
                          size="sm"
                          variant={isSelected ? "default" : "outline"}
                          disabled={group.disabled}
                          onClick={() => {
                            const nextValue = isSelected
                              ? group.value.filter(
                                  (item) => item !== option.value,
                                )
                              : [...group.value, option.value];
                            group.onChange(nextValue);
                          }}
                        >
                          {option.label}
                        </Button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <DrawerFooter className="flex-row gap-2">
          {onReset && (
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              disabled={activeCount === 0}
              onClick={onReset}
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              <span>{resetLabel}</span>
            </Button>
          )}
          <Button
            type="button"
            className="flex-1"
            onClick={() => {
              onApply?.();
              handleOpenChange(false);
            }}
          >
            {applyLabel}
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
};
