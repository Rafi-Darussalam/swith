"use client";

import {
  AlertCircle,
  ChevronDown,
  Loader2,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import * as React from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export type FilterOption = {
  value: string;
  label: string;
};

export type FilterGroupConfig =
  | {
      id: string;
      label: string;
      type: "single";
      options: FilterOption[];
      value: string;
      onChange: (value: string) => void;
      disabled?: boolean;
      disabledHint?: string;
    }
  | {
      id: string;
      label: string;
      type: "multiple";
      options: FilterOption[];
      value: string[];
      onChange: (value: string[]) => void;
      disabled?: boolean;
      disabledHint?: string;
    };

export type FilterDropdownProps = {
  groups: FilterGroupConfig[];
  onReset?: () => void;
  triggerLabel?: string;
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
 * Reusable nested filter dropdown composed from shadcn DropdownMenu primitives.
 * Supports single-select (radio) and multi-select (checkbox) sub-menus, plus disabled groups and reset.
 */
export const FilterDropdown = ({
  groups,
  onReset,
  triggerLabel = "Filter",
  resetLabel = "Reset filter",
  activeCount = 0,
  disabled = false,
  isLoading = false,
  isError = false,
  errorMessage = "Gagal memuat opsi filter.",
  onRetry,
  className,
}: FilterDropdownProps) => {
  const handleToggleMultiple = (
    group: Extract<FilterGroupConfig, { type: "multiple" }>,
    optionValue: string,
  ) => {
    const exists = group.value.includes(optionValue);
    const nextValue = exists
      ? group.value.filter((item) => item !== optionValue)
      : [...group.value, optionValue];
    group.onChange(nextValue);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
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
            <ChevronDown className="ml-1 opacity-60" aria-hidden="true" />
          </Button>
        }
      />
      <DropdownMenuContent align="start" className="w-60">
        {isLoading ? (
          <div className="text-muted-foreground flex items-center gap-2 px-2 py-3 text-xs">
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            <span>Memuat opsi filter...</span>
          </div>
        ) : isError ? (
          <div className="flex flex-col gap-2 p-2">
            <div className="text-destructive flex items-start gap-2 text-xs">
              <AlertCircle
                className="mt-0.5 size-3.5 shrink-0"
                aria-hidden="true"
              />
              <span>{errorMessage}</span>
            </div>
            {onRetry && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 w-full text-xs"
                onClick={onRetry}
              >
                <RefreshCw className="size-3" aria-hidden="true" />
                <span>Coba lagi</span>
              </Button>
            )}
          </div>
        ) : (
          <>
            <DropdownMenuGroup>
              <DropdownMenuLabel>Filter</DropdownMenuLabel>
              {groups.map((group) => {
                const selectedCount =
                  group.type === "multiple"
                    ? group.value.length
                    : group.value
                      ? 1
                      : 0;

                return (
                  <DropdownMenuSub key={group.id}>
                    <DropdownMenuSubTrigger disabled={group.disabled}>
                      <span className="flex-1 truncate">{group.label}</span>
                      {group.disabled && group.disabledHint ? (
                        <span className="text-muted-foreground text-xs">
                          {group.disabledHint}
                        </span>
                      ) : selectedCount > 0 ? (
                        <Badge
                          variant="secondary"
                          className="mr-1 px-1.5 py-0 text-[10px]"
                        >
                          {selectedCount}
                        </Badge>
                      ) : null}
                    </DropdownMenuSubTrigger>
                    <DropdownMenuSubContent className="w-52">
                      {group.type === "single" ? (
                        <DropdownMenuRadioGroup
                          value={group.value}
                          onValueChange={group.onChange}
                        >
                          <DropdownMenuRadioItem value="">
                            Semua {group.label}
                          </DropdownMenuRadioItem>
                          <DropdownMenuSeparator />
                          {group.options.map((option) => (
                            <DropdownMenuRadioItem
                              key={option.value}
                              value={option.value}
                            >
                              {option.label}
                            </DropdownMenuRadioItem>
                          ))}
                        </DropdownMenuRadioGroup>
                      ) : (
                        group.options.map((option) => (
                          <DropdownMenuCheckboxItem
                            key={option.value}
                            checked={group.value.includes(option.value)}
                            onCheckedChange={() =>
                              handleToggleMultiple(group, option.value)
                            }
                          >
                            {option.label}
                          </DropdownMenuCheckboxItem>
                        ))
                      )}
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                );
              })}
            </DropdownMenuGroup>

            {onReset && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={onReset}
                  disabled={activeCount === 0}
                  variant="destructive"
                >
                  <RotateCcw aria-hidden="true" />
                  <span>{resetLabel}</span>
                </DropdownMenuItem>
              </>
            )}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
