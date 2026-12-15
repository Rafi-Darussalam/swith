import { Badge } from "@/components/ui/badge";
import type { FreeRequestStatus } from "@/features/free-request/dummy-free-requests";
import { cn } from "@/lib/utils";

const STATUS_STYLE: Record<
  FreeRequestStatus,
  { label: string; tone: string; dot: string }
> = {
  pending: {
    label: "Menunggu",
    tone: "bg-warning text-warning-foreground",
    dot: "bg-warning-foreground",
  },
  approved: {
    label: "Disetujui",
    tone: "bg-success text-success-foreground",
    dot: "bg-success-foreground",
  },
  rejected: {
    label: "Ditolak",
    tone: "bg-destructive/10 text-destructive",
    dot: "bg-destructive",
  },
  expired: {
    label: "Kedaluwarsa",
    tone: "bg-muted text-muted-foreground",
    dot: "bg-muted-foreground",
  },
  cancelled: {
    label: "Dibatalkan",
    tone: "bg-muted text-muted-foreground",
    dot: "bg-muted-foreground",
  },
  cancelled_by_supplier: {
    label: "Dibatalkan Pemasok",
    tone: "bg-destructive/10 text-destructive",
    dot: "bg-destructive",
  },
};

export const FreeRequestStatusBadge = ({
  status,
}: {
  status: FreeRequestStatus;
}) => {
  const style = STATUS_STYLE[status];

  return (
    <Badge variant="outline" className={cn("border-transparent", style.tone)}>
      <span
        aria-hidden="true"
        className={cn("size-1.5 rounded-full", style.dot)}
      />
      {style.label}
    </Badge>
  );
};
