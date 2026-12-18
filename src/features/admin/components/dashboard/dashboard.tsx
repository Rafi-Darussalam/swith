import {
  AlertTriangleIcon,
  ArrowRightIcon,
  BadgeCheckIcon,
  ClockIcon,
  ScaleIcon,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { AdminDashboardSummary } from "@/modules/admin/admin-dashboard-service";

import {
  BUSINESS_TYPE_LABELS,
  SUBMISSION_TYPE_LABELS,
  formatCurrency,
  formatDateTime,
} from "../../lib/format";

const SummaryCard = ({
  title,
  value,
  description,
  icon,
  href,
  actionLabel,
}: {
  title: string;
  value: number;
  description: string;
  icon: ReactNode;
  href?: string;
  actionLabel?: string;
}) => (
  <Card>
    <CardHeader>
      <CardDescription>{title}</CardDescription>
      <CardTitle className="text-3xl tabular-nums">{value}</CardTitle>
      <CardAction className="text-muted-foreground [&_svg]:size-5">
        {icon}
      </CardAction>
    </CardHeader>
    <CardContent className="text-muted-foreground flex flex-col gap-2 text-xs">
      <p>{description}</p>
      {href !== undefined && actionLabel !== undefined && (
        <Button
          className="h-auto w-fit p-0 text-xs"
          nativeButton={false}
          render={<Link href={href} />}
          size="sm"
          variant="link"
        >
          {actionLabel}
          <ArrowRightIcon />
        </Button>
      )}
    </CardContent>
  </Card>
);

export const Dashboard = ({ summary }: { summary: AdminDashboardSummary }) => {
  const { counts, recentSubmissions, recentDisputes } = summary;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold">Dashboard</h1>
        <p className="text-muted-foreground text-sm">
          Ringkasan pekerjaan administrasi Swith yang perlu ditindaklanjuti.
        </p>
      </div>

      <section
        aria-label="Ringkasan operasional"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <SummaryCard
          description="Pengajuan awal dan revisi yang belum diputuskan."
          icon={<ClockIcon />}
          title="Menunggu verifikasi"
          value={counts.pendingVerifications}
        />
        <SummaryCard
          description="Pemasok yang dapat memposting barang."
          icon={<BadgeCheckIcon />}
          title="Pemasok terverifikasi"
          value={counts.verifiedSuppliers}
        />
        <SummaryCard
          description="Laporan masalah pesanan yang belum diputuskan."
          icon={<ScaleIcon />}
          title="Sengketa terbuka"
          value={counts.openDisputes}
        />
        <SummaryCard
          actionLabel="Tindak lanjuti settlement"
          description="Pencairan atau refund yang gagal atau melewati batas waktu proses."
          href="/admin/disputes?filter=needs_action"
          icon={<AlertTriangleIcon />}
          title="Settlement perlu tindak lanjut"
          value={counts.settlementsNeedingAction}
        />
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Pengajuan verifikasi terbaru</CardTitle>
            <CardDescription>
              Lima pengajuan pending yang paling baru masuk.
            </CardDescription>
            <CardAction>
              <Button
                nativeButton={false}
                render={<Link href="/admin/verifications" />}
                size="sm"
                variant="outline"
              >
                Buka antrean
                <ArrowRightIcon />
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            {recentSubmissions.length === 0 ? (
              <p className="text-muted-foreground py-6 text-center text-sm">
                Tidak ada pengajuan yang menunggu verifikasi.
              </p>
            ) : (
              <ul className="divide-y">
                {recentSubmissions.map((item) => (
                  <li key={item.submissionId}>
                    <Link
                      className="hover:bg-muted/60 -mx-2 flex items-center justify-between gap-4 rounded-md px-2 py-3"
                      href={`/admin/verifications/${item.submissionId}`}
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium">
                          {item.businessName}
                        </div>
                        <div className="text-muted-foreground text-xs">
                          {BUSINESS_TYPE_LABELS[item.businessType]} ·{" "}
                          {SUBMISSION_TYPE_LABELS[item.submissionType]}
                        </div>
                      </div>
                      <time
                        className="text-muted-foreground shrink-0 text-xs"
                        dateTime={item.submittedAt}
                      >
                        {formatDateTime(item.submittedAt)}
                      </time>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Laporan sengketa terbaru</CardTitle>
            <CardDescription>
              Lima laporan masalah pesanan yang belum diputuskan.
            </CardDescription>
            <CardAction>
              <Button
                nativeButton={false}
                render={<Link href="/admin/disputes" />}
                size="sm"
                variant="outline"
              >
                Buka sengketa
                <ArrowRightIcon />
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            {recentDisputes.length === 0 ? (
              <p className="text-muted-foreground py-6 text-center text-sm">
                Tidak ada laporan sengketa yang menunggu keputusan.
              </p>
            ) : (
              <ul className="divide-y">
                {recentDisputes.map((item) => (
                  <li key={item.disputeId}>
                    <Link
                      className="hover:bg-muted/60 -mx-2 flex items-center justify-between gap-4 rounded-md px-2 py-3"
                      href={`/admin/disputes/${item.disputeId}`}
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium">
                          {item.orderCode} · {item.requesterName}
                        </div>
                        <div className="text-muted-foreground text-xs tabular-nums">
                          {formatCurrency(item.totalAmount)}
                        </div>
                      </div>
                      <time
                        className="text-muted-foreground shrink-0 text-xs"
                        dateTime={item.reportedAt}
                      >
                        {formatDateTime(item.reportedAt)}
                      </time>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
