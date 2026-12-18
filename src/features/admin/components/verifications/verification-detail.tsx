import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { SupplierVerificationDetail as Detail } from "@/modules/profile/verification-service";

import { formatDateTime } from "../../lib/format";
import { RevisionDiff } from "./revision-diff";
import { SupplierInformation } from "./supplier-information";
import { VerificationDecisionDialog } from "./verification-decision-dialog";
import { VerificationDocuments } from "./verification-documents";
import { VerificationHistory } from "./verification-history";
import {
  SubmissionTypeBadge,
  VerificationStatusBadge,
} from "./verification-status-badge";

export const VerificationDetail = ({ detail }: { detail: Detail }) => {
  const isPending = detail.status === "pending";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <Button
            className="-ml-2 self-start"
            nativeButton={false}
            render={<Link href="/admin/verifications" />}
            size="sm"
            variant="ghost"
          >
            <ArrowLeftIcon />
            Kembali ke antrean
          </Button>
          <h1 className="text-xl font-semibold break-words">
            {detail.businessName}
          </h1>
          <div className="text-muted-foreground flex flex-wrap items-center gap-2 text-sm">
            <SubmissionTypeBadge type={detail.submissionType} />
            <VerificationStatusBadge status={detail.status} />
            <span>
              Diajukan{" "}
              <time dateTime={detail.submittedAt}>
                {formatDateTime(detail.submittedAt)}
              </time>
            </span>
          </div>
        </div>
        {isPending && (
          <VerificationDecisionDialog
            businessName={detail.businessName}
            submissionId={detail.submissionId}
          />
        )}
      </div>

      {!isPending && (
        <Alert>
          <AlertTitle>Pengajuan sudah diputuskan</AlertTitle>
          <AlertDescription>
            {detail.reviewedAt !== null &&
              `Diputuskan pada ${formatDateTime(detail.reviewedAt)}. `}
            {detail.rejectionReason !== null &&
              `Alasan: ${detail.rejectionReason}`}
          </AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SupplierInformation detail={detail} />
        <VerificationDocuments files={detail.files} />
        {detail.submissionType === "revision" && (
          <div className="lg:col-span-2">
            <RevisionDiff diff={detail.revisionDiff} />
          </div>
        )}
        <div className="lg:col-span-2">
          <VerificationHistory history={detail.history} />
        </div>
      </div>
    </div>
  );
};
