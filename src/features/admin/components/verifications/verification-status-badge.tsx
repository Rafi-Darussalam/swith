import { Badge } from "@/components/ui/badge";

import { SUBMISSION_TYPE_LABELS } from "../../lib/format";

type SubmissionStatus = "pending" | "approved" | "rejected";

const STATUS_CONFIG: Record<
  SubmissionStatus,
  { label: string; variant: "secondary" | "default" | "destructive" }
> = {
  pending: { label: "Menunggu", variant: "secondary" },
  approved: { label: "Disetujui", variant: "default" },
  rejected: { label: "Ditolak", variant: "destructive" },
};

export const VerificationStatusBadge = ({
  status,
}: {
  status: SubmissionStatus;
}) => {
  const { label, variant } = STATUS_CONFIG[status];

  return <Badge variant={variant}>{label}</Badge>;
};

export const SubmissionTypeBadge = ({
  type,
}: {
  type: "initial" | "revision";
}) => <Badge variant="outline">{SUBMISSION_TYPE_LABELS[type]}</Badge>;
