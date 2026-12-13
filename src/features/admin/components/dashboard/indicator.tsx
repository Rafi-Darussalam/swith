import { cn } from "@/lib/utils";

export const StatusIndicator = ({ className }: { className?: string }) => (
  <span
    aria-hidden="true"
    className={cn("relative flex size-2", className)}
  >
    <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />
    <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
  </span>
);
