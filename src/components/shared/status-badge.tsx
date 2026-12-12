import { Badge } from "@/components/ui/badge";

export type VerificationStatus =
  | "incomplete"
  | "pending"
  | "verified"
  | "rejected";

const STATUS_LABELS: Record<VerificationStatus, string> = {
  incomplete: "Belum Lengkap",
  pending: "Menunggu Verifikasi",
  verified: "Terverifikasi",
  rejected: "Ditolak",
};

const STATUS_VARIANTS: Record<
  VerificationStatus,
  "outline" | "secondary" | "default" | "destructive"
> = {
  incomplete: "outline",
  pending: "secondary",
  verified: "default",
  rejected: "destructive",
};

interface StatusBadgeProps {
  status: VerificationStatus;
}

export const StatusBadge = ({ status }: StatusBadgeProps) => (
  <Badge variant={STATUS_VARIANTS[status]}>{STATUS_LABELS[status]}</Badge>
);
