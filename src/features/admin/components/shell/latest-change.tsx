"use client";

import { XIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const latestChange = {
  title: "Real-time funnels",
  description:
    "Build and analyze conversion funnels with live event streaming in real-time.",
  url: "#",
} as const;

export const LatestChange = () => {
  const [isOpen, setIsOpen] = useState(true);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className={cn(
        "group/latest-change bg-background z-20 size-full justify-center rounded-lg border",
      )}
    >
      <div className="relative flex size-full flex-col gap-1.5 overflow-hidden px-3 pt-4 pb-1">
        <p className="font-heading text-xs font-medium">{latestChange.title}</p>
        <span className="text-muted-foreground text-xs">
          {latestChange.description}
        </span>
        <Button
          className="w-max px-0 text-xs font-light"
          size="sm"
          variant="link"
          render={<a aria-label="Read more" href={latestChange.url} />}
          nativeButton={false}
        >
          Read more
        </Button>
        <Button
          className="absolute top-2 right-2 z-10 size-6 rounded-full opacity-0 transition-opacity group-hover/latest-change:opacity-100"
          onClick={() => {
            setIsOpen(false);
          }}
          size="icon-sm"
          variant="secondary"
        >
          <XIcon className="text-muted-foreground size-3.5" />
        </Button>
      </div>
    </div>
  );
};
