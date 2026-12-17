"use client";

import { ChevronDown, RotateCcw, SlidersHorizontal } from "lucide-react";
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
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
