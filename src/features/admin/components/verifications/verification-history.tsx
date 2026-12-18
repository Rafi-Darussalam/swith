import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { VerificationHistoryEntry } from "@/modules/profile/verification-service";

import { SUBMISSION_TYPE_LABELS, formatDateTime } from "../../lib/format";
import { VerificationStatusBadge } from "./verification-status-badge";

export const VerificationHistory = ({
  history,
}: {
  history: VerificationHistoryEntry[];
}) => (
  <Card>
    <CardHeader>
      <CardTitle>Riwayat verifikasi</CardTitle>
    </CardHeader>
    <CardContent>
      {history.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          Belum ada keputusan sebelumnya untuk Pemasok ini.
        </p>
      ) : (
        <ol className="flex flex-col gap-4">
          {history.map((entry) => (
            <li className="border-l-2 pl-4" key={entry.submissionId}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">
                  {SUBMISSION_TYPE_LABELS[entry.submissionType]}
                </span>
                <VerificationStatusBadge status={entry.status} />
              </div>
              <div className="text-muted-foreground text-xs">
                <time dateTime={entry.reviewedAt}>
                  {formatDateTime(entry.reviewedAt)}
                </time>
                {entry.reviewedByAdminName !== null &&
                  ` · oleh ${entry.reviewedByAdminName}`}
              </div>
              {entry.rejectionReason !== null && (
                <p className="mt-1 text-sm whitespace-pre-line">
                  {entry.rejectionReason}
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
    </CardContent>
  </Card>
);
