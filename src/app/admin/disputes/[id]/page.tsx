import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { DisputeDetail } from "@/features/admin/components/disputes/dispute-detail";
import { DomainError } from "@/lib/errors";
import { requireAdminSession } from "@/modules/admin/admin-session";
import { disputeService } from "@/modules/order/dispute-service";

export const metadata: Metadata = { title: "Detail Sengketa" };

const UUID_REGEX =
  /^[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/iu;

const loadDetail = async (
  actor: { userId: string; role: "admin" },
  id: string,
) => {
  try {
    return await disputeService.getOrderDisputeDetail(actor, id);
  } catch (error) {
    if (error instanceof DomainError && error.code === "NOT_FOUND") {
      return null;
    }

    throw error;
  }
};

const DetailContent = async ({
  params,
}: {
  params: Promise<{ id: string }>;
}) => {
  const { id } = await params;
  const { actor } = await requireAdminSession(`/admin/disputes/${id}`);

  if (!UUID_REGEX.test(id)) {
    notFound();
  }

  const detail = await loadDetail(actor, id);

  if (detail === null) {
    notFound();
  }

  return <DisputeDetail detail={detail} />;
};

const DisputeDetailPage = ({ params }: { params: Promise<{ id: string }> }) => (
  <Suspense fallback={<Skeleton aria-busy className="h-96" />}>
    <DetailContent params={params} />
  </Suspense>
);

export default DisputeDetailPage;
