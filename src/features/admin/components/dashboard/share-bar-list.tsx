"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

interface ShareBarListItemContextValue {
  value: number;
}

const ShareBarListItemContext =
  React.createContext<ShareBarListItemContextValue | null>(null);

const useShareBarListItemContext = (component: string) => {
  const ctx = React.useContext(ShareBarListItemContext);

  if (!ctx) {
    throw new Error(
      `\`${component}\` must be used within \`ShareBarListItem\`.`,
    );
  }

  return ctx;
};

const ShareBarList = ({ className, ...props }: React.ComponentProps<"ul">) => (
  <ul
    className={cn(
      "relative z-10 my-auto flex w-full flex-col gap-0.5",
      className,
    )}
    data-slot="share-bar-list"
    {...props}
  />
);

const ShareBarListItem = ({
  className,
  value,
  children,
  ...props
}: React.ComponentProps<"li"> & { value: number }) => {
  const clamped = Math.min(100, Math.max(0, value));

  const ctx = React.useMemo(
    () => ({ value: clamped }) satisfies ShareBarListItemContextValue,
    [clamped],
  );

  return (
    <ShareBarListItemContext.Provider value={ctx}>
      <li
        className={cn(
          "group relative flex h-12 items-center gap-2 overflow-hidden px-3",
          className,
        )}
        data-slot="share-bar-list-item"
        {...props}
      >
        {children}
      </li>
    </ShareBarListItemContext.Provider>
  );
};

const ShareBarListContent = ({
  className,
  ...props
}: React.ComponentProps<"div">) => (
  <div
    className={cn(
      "z-10 flex w-full items-center justify-between gap-2 text-sm",
      className,
    )}
    data-slot="share-bar-list-content"
    {...props}
  />
);

const ShareBarListLabel = ({
  className,
  ...props
}: React.ComponentProps<"span">) => (
  <span
    className={cn("text-pretty", className)}
    data-slot="share-bar-list-label"
    {...props}
  />
);

const ShareBarListValue = ({
  className,
  ...props
}: React.ComponentProps<"span">) => (
  <span
    className={cn("font-medium tabular-nums", className)}
    data-slot="share-bar-list-value"
    {...props}
  />
);

const ShareBarListFill = ({
  className,
  style,
  ...props
}: React.ComponentProps<"div">) => {
  const { value } = useShareBarListItemContext("ShareBarListFill");
  const borderMixPercent = Math.min(100, Math.max(36, value * 1.75));

  const fillStyle: React.CSSProperties & Record<`--${string}`, string> = {
    ...style,
    "--share-bar-width": `${value}%`,
    "--share-bar-border-mix": `${borderMixPercent}%`,
  };

  return (
    <div
      aria-hidden
      className={cn(
        "share-bar-fill pointer-events-none absolute top-0 left-0 h-full border-r-2 border-solid",
        className,
      )}
      data-slot="share-bar-list-fill"
      style={fillStyle}
      {...props}
    />
  );
};

export {
  ShareBarList,
  ShareBarListContent,
  ShareBarListFill,
  ShareBarListItem,
  ShareBarListLabel,
  ShareBarListValue,
};
