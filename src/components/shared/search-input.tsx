"use client";

import { Loader2, Search, X } from "lucide-react";
import * as React from "react";

import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";

export type SearchInputProps = {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  onClear?: () => void;
  placeholder?: string;
  disabled?: boolean;
  isLoading?: boolean;
  clearLabel?: string;
  className?: string;
  "aria-label"?: string;
};

/**
 * Reusable search input composed from shadcn InputGroup primitives.
 * Supports controlled and uncontrolled usage, optional loading indicator, and clear action.
 */
export const SearchInput = ({
  value,
  defaultValue,
  onValueChange,
  onClear,
  placeholder = "Cari...",
  disabled = false,
  isLoading = false,
  clearLabel = "Hapus kata kunci",
  className,
  "aria-label": ariaLabel = "Pencarian",
}: SearchInputProps) => {
  const isControlled = value !== undefined;
  const [internalValue, setInternalValue] = React.useState(defaultValue ?? "");
  const currentValue = isControlled ? value : internalValue;
  const hasValue = currentValue.length > 0;

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const nextValue = event.target.value;
    if (!isControlled) {
      setInternalValue(nextValue);
    }
    onValueChange?.(nextValue);
  };

  const handleClear = () => {
    if (!isControlled) {
      setInternalValue("");
    }
    onValueChange?.("");
    onClear?.();
  };

  return (
    <InputGroup
      className={className}
      data-disabled={disabled ? "true" : undefined}
    >
      <InputGroupAddon align="inline-start">
        <Search aria-hidden="true" />
      </InputGroupAddon>
      <InputGroupInput
        type="search"
        value={currentValue}
        onChange={handleChange}
        placeholder={placeholder}
        disabled={disabled}
        aria-label={ariaLabel}
        className="[&::-webkit-search-cancel-button]:hidden"
      />
      {(isLoading || hasValue) && (
        <InputGroupAddon align="inline-end">
          {isLoading && (
            <Loader2 className="animate-spin" aria-label="Memperbarui hasil" />
          )}
          {hasValue && !disabled && (
            <InputGroupButton
              type="button"
              size="icon-xs"
              variant="ghost"
              onClick={handleClear}
              aria-label={clearLabel}
            >
              <X aria-hidden="true" />
            </InputGroupButton>
          )}
        </InputGroupAddon>
      )}
    </InputGroup>
  );
};
