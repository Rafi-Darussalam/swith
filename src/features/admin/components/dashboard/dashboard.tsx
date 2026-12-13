import { AudienceMix } from "@/features/admin/components/dashboard/audience-mix";
import { BrowserShare } from "@/features/admin/components/dashboard/browser-share";
import { OnlineNow } from "@/features/admin/components/dashboard/online-now";
import { TopCountries } from "@/features/admin/components/dashboard/top-countries";
import { TopPages } from "@/features/admin/components/dashboard/top-pages";
import { TopReferrers } from "@/features/admin/components/dashboard/top-referrers";
import { TrafficSourcesChart } from "@/features/admin/components/dashboard/traffic-sources-chart";
import { VisitorsChart } from "@/features/admin/components/dashboard/visitors-chart";
import { WebVitals } from "@/features/admin/components/dashboard/web-vitals";

export function Dashboard() {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
      <VisitorsChart />
      <OnlineNow />
      <TopPages />
      <TopCountries />
      <TrafficSourcesChart />
      <AudienceMix />
      <BrowserShare />
      <TopReferrers />
      <WebVitals />
    </div>
  );
}
