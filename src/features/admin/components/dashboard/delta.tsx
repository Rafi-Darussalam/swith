"use client";

import {
  MinusIcon,
  TrendingUpIcon,
  ArrowUpIcon,
  ChevronUpIcon,
  TrendingDownIcon,
  ArrowDownIcon,
  ChevronDownIcon,
} from "lucide-react";
import * as React from "react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type DeltaIconVariant = "default" | "trend" | "arrow" | "triangle";

type DeltaVariant = "default" | "badge";

interface DeltaContextValue {
  value: number;
}

const DeltaContext = React.createContext<DeltaContextValue | null>(null);

const useDeltaValue = () => {
  const context = React.useContext(DeltaContext);

  if (!context) {
    throw new Error(
      "DeltaIcon and DeltaValue must be used inside a `Delta` component.",
    );
  }

  return context.value;
};

const Delta = ({
  className,
  value,
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & {
  value: number;
  variant?: DeltaVariant;
}) => {
  const contextValue = React.useMemo(() => ({ value }), [value]);

  return (
    <DeltaContext.Provider value={contextValue}>
      {variant === "badge" ? (
        <Badge
          className={cn(
            "gap-1 border-none tabular-nums [&_svg]:size-4 [&_svg]:shrink-0",
            value > 0
              ? "bg-success/10 text-success"
              : "bg-destructive/10 text-destructive",
            className,
          )}
          data-slot="delta"
          variant="secondary"
          {...props}
        />
      ) : (
        <div
          className={cn(
            "text-muted-foreground inline-flex items-center gap-1 tabular-nums",
            "[&_svg]:size-3 [&_svg]:shrink-0",
            value > 0 ? "text-success" : "",
            value < 0 ? "text-destructive" : "",
            className,
          )}
          data-slot="delta"
          {...props}
        />
      )}
    </DeltaContext.Provider>
  );
};

const FilledShell = ({
  value,
  children,
}: {
  value: number;
  children: React.ReactNode;
}) => (
  <span
    className={cn(
      "inline-flex size-3 shrink-0 items-center justify-center rounded-full",
      "[&_svg]:text-background [&_svg]:size-2! [&_svg]:shrink-0 [&_svg]:stroke-3!",
      value > 0 && "bg-success",
      value < 0 && "bg-destructive",
      (!value || value === 0) && "bg-muted-foreground",
    )}
    data-slot="delta-icon"
  >
    {children}
  </span>
);

const DeltaIcon = ({
  variant = "default",
  filled = false,
  className,
  ...props
}: Omit<React.ComponentProps<"svg">, "fill"> & {
  variant?: DeltaIconVariant;
  filled?: boolean;
}) => {
  const resolvedValue = useDeltaValue();

  const mergedClassName = cn(className);

  const shell = (node: React.ReactElement) =>
    filled ? <FilledShell value={resolvedValue}>{node}</FilledShell> : node;

  const slotProps = filled ? {} : { "data-slot": "delta-icon" as const };

  if (!resolvedValue || resolvedValue === 0) {
    return shell(
      <MinusIcon {...slotProps} className={mergedClassName} {...props} />,
    );
  }

  if (variant === "triangle") {
    return shell(
      <svg
        {...slotProps}
        aria-hidden="true"
        className={mergedClassName}
        fill="currentColor"
        viewBox="0 0 10 8"
        {...props}
      >
        {resolvedValue < 0 ? (
          <path d="M0 0h10L5 8z" />
        ) : (
          <path d="M5 0 10 8H0z" />
        )}
      </svg>,
    );
  }

  if (resolvedValue > 0) {
    if (variant === "trend") {
      return shell(
        <TrendingUpIcon
          {...slotProps}
          className={mergedClassName}
          {...props}
        />,
      );
    }

    if (variant === "arrow") {
      return shell(
        <ArrowUpIcon {...slotProps} className={mergedClassName} {...props} />,
      );
    }

    return shell(
      <ChevronUpIcon {...slotProps} className={mergedClassName} {...props} />,
    );
  }

  if (variant === "trend") {
    return shell(
      <TrendingDownIcon
        {...slotProps}
        className={mergedClassName}
        {...props}
      />,
    );
  }

  if (variant === "arrow") {
    return shell(
      <ArrowDownIcon {...slotProps} className={mergedClassName} {...props} />,
    );
  }

  return shell(
    <ChevronDownIcon {...slotProps} className={mergedClassName} {...props} />,
  );
};

const DeltaValue = ({
  className,
  precision = 1,
  suffix = "%",
  absolute = true,
  ...props
}: React.ComponentProps<"span"> & {
  precision?: number;
  suffix?: string;
  absolute?: boolean;
}) => {
  const resolvedValue = useDeltaValue();

  const formattedValue = (
    absolute ? Math.abs(resolvedValue) : resolvedValue
  ).toFixed(precision);

  return (
    <span
      className={cn("tabular-nums", className)}
      data-slot="delta-value"
      {...props}
    >
      {formattedValue}
      {suffix}
    </span>
  );
};

export { Delta, DeltaIcon, DeltaValue };
