import { cn } from "@/lib/utils";

export const StatusIndicator = ({ className }: { className?: string }) => (
  <span aria-hidden="true" className={cn("relative flex size-2", className)}>
    <span className="bg-success absolute inline-flex size-full animate-ping rounded-full opacity-75" />
    <span className="bg-success relative inline-flex size-2 rounded-full" />
  </span>
);
