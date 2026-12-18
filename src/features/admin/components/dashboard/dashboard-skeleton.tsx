import { Skeleton } from "@/components/ui/skeleton";

const SUMMARY_CARD_COUNT = 4;
const summaryKeys = Array.from(
  { length: SUMMARY_CARD_COUNT },
  (_, index) => `summary-${index}`,
);

export const DashboardSkeleton = () => (
  <div aria-busy className="flex flex-col gap-6">
    <Skeleton className="h-10 w-64" />
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {summaryKeys.map((key) => (
        <Skeleton className="h-32" key={key} />
      ))}
    </div>
    <Skeleton className="h-64" />
  </div>
);
