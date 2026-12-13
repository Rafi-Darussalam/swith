"use client";

import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  CircleHelp,
  Command,
  Globe2,
  LayoutDashboard,
  MoreHorizontal,
  Search,
  Settings2,
  ShieldCheck,
  Users,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

const metrics = [
  { label: "Total visitors", value: "24,892", change: "+12.8%", positive: true },
  { label: "Live users", value: "124", change: "+8.2%", positive: true },
  { label: "Bounce rate", value: "42.6%", change: "-2.4%", positive: true },
  { label: "Avg. session", value: "2m 34s", change: "+4.6%", positive: true },
];

const pages = [
  { path: "/", title: "Homepage", visitors: "8,420", share: "33.8%" },
  { path: "/listings", title: "Browse listings", visitors: "6,182", share: "24.8%" },
  { path: "/register", title: "Create an account", visitors: "3,904", share: "15.7%" },
  { path: "/profile", title: "Profile", visitors: "2,481", share: "10.0%" },
];

const sources = [
  { label: "Direct", value: 42, count: "10,448" },
  { label: "Organic search", value: 31, count: "7,713" },
  { label: "Social", value: 18, count: "4,480" },
  { label: "Referral", value: 9, count: "2,251" },
];

const countries = [
  { name: "Indonesia", visitors: "18,420", share: "74.0%", flag: "ID" },
  { name: "Singapore", visitors: "2,140", share: "8.6%", flag: "SG" },
  { name: "Malaysia", visitors: "1,620", share: "6.5%", flag: "MY" },
  { name: "Other", visitors: "2,712", share: "10.9%", flag: "—" },
];

const vitals = [
  { label: "Largest Contentful Paint", short: "LCP", value: "1.8s", status: "Good" },
  { label: "Interaction to Next Paint", short: "INP", value: "142ms", status: "Good" },
  { label: "Cumulative Layout Shift", short: "CLS", value: "0.06", status: "Good" },
];

function SectionHeading({ title, description }: { title: string; description?: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="space-y-1">
        <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
        {description ? <p className="text-muted-foreground text-xs">{description}</p> : null}
      </div>
      <button aria-label={`More options for ${title}`} className="text-muted-foreground rounded-md p-1 hover:bg-muted">
        <MoreHorizontal className="size-4" />
      </button>
    </div>
  );
}

function VisitorsChart() {
  const points = "0,104 34,94 68,98 102,71 136,79 170,62 204,73 238,44 272,53 306,28 340,39 374,14 408,26 442,8";
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-muted-foreground text-xs">Visitors over time</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">24,892</p>
        </div>
        <Badge variant="secondary" className="gap-1 font-medium text-emerald-700 dark:text-emerald-400">
          <ArrowUpRight className="size-3" /> 12.8%
        </Badge>
      </div>
      <div className="relative">
        <div className="text-muted-foreground pointer-events-none absolute inset-0 flex flex-col justify-between text-[10px]">
          <span>8k</span><span>6k</span><span>4k</span><span>2k</span><span>0</span>
        </div>
        <svg aria-label="Visitors trend chart" className="ml-7 h-44 w-[calc(100%-1.75rem)] overflow-visible" role="img" viewBox="0 0 442 120" preserveAspectRatio="none">
          <defs>
            <linearGradient id="visitors-fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--color-primary)" stopOpacity=".18" />
              <stop offset="100%" stopColor="var(--color-primary)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`M ${points.replaceAll(" ", " L ")} L 442 120 L 0 120 Z`} fill="url(#visitors-fill)" />
          <polyline points={points} fill="none" stroke="var(--color-primary)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          {[0, 1, 2, 3, 4].map((line) => <line key={line} x1="0" x2="442" y1={line * 30} y2={line * 30} stroke="var(--color-border)" strokeDasharray="3 5" />)}
        </svg>
      </div>
      <div className="text-muted-foreground ml-7 flex justify-between text-[10px]">
        <span>Dec 01</span><span>Dec 05</span><span>Dec 09</span><span>Dec 13</span>
      </div>
    </div>
  );
}

function MetricCards() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {metrics.map((metric) => (
        <Card className="gap-2 p-4 shadow-none" key={metric.label}>
          <p className="text-muted-foreground text-xs">{metric.label}</p>
          <div className="flex items-end justify-between gap-2">
            <p className="text-2xl font-semibold tracking-tight tabular-nums">{metric.value}</p>
            <span className="mb-1 inline-flex items-center gap-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
              <ArrowUpRight className="size-3" /> {metric.change}
            </span>
          </div>
        </Card>
      ))}
    </div>
  );
}

function TopPages() {
  return (
    <Card className="gap-4 p-4 shadow-none">
      <SectionHeading title="Top pages" description="Most visited pages in the selected period" />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[360px] text-left text-xs">
          <thead className="text-muted-foreground border-b">
            <tr><th className="pb-2 font-medium">Page</th><th className="pb-2 text-right font-medium">Visitors</th><th className="pb-2 text-right font-medium">Share</th></tr>
          </thead>
          <tbody>
            {pages.map((page) => (
              <tr className="border-b last:border-0" key={page.path}>
                <td className="py-3">
                  <p className="font-medium">{page.title}</p>
                  <p className="text-muted-foreground mt-0.5">{page.path}</p>
                </td>
                <td className="py-3 text-right tabular-nums">{page.visitors}</td>
                <td className="py-3 text-right tabular-nums">{page.share}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function TrafficSources() {
  return (
    <Card className="gap-4 p-4 shadow-none">
      <SectionHeading title="Traffic sources" description="Where visitors come from" />
      <div className="space-y-4">
        {sources.map((source) => (
          <div className="space-y-2" key={source.label}>
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium">{source.label}</span>
              <span className="text-muted-foreground tabular-nums">{source.count}</span>
            </div>
            <div className="bg-muted h-2 overflow-hidden rounded-full">
              <div className="bg-primary h-full rounded-full" style={{ width: `${source.value}%` }} />
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

function OnlineNow() {
  return (
    <Card className="gap-3 p-4 shadow-none">
      <SectionHeading title="Online now" description="Visitors active in the last 5 minutes" />
      <div className="flex items-center gap-3">
        <div className="relative grid size-12 place-items-center rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
          <Users className="size-5" />
          <span className="absolute right-0 top-0 size-2.5 rounded-full border-2 border-card bg-emerald-500" />
        </div>
        <div>
          <p className="text-2xl font-semibold tabular-nums">124</p>
          <p className="text-muted-foreground text-xs">active visitors</p>
        </div>
      </div>
      <div className="flex items-center justify-between border-t pt-3 text-xs">
        <span className="text-muted-foreground">Peak today</span><span className="font-medium tabular-nums">186 users</span>
      </div>
    </Card>
  );
}

function CountryList() {
  return (
    <Card className="gap-4 p-4 shadow-none">
      <SectionHeading title="Top countries" description="Visitor locations" />
      <div className="space-y-3">
        {countries.map((country) => (
          <div className="flex items-center gap-3 text-xs" key={country.name}>
            <span className="bg-muted grid size-7 place-items-center rounded-md text-[9px] font-semibold">{country.flag}</span>
            <span className="min-w-0 flex-1 font-medium">{country.name}</span>
            <span className="text-muted-foreground tabular-nums">{country.visitors}</span>
            <span className="w-12 text-right tabular-nums">{country.share}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

function WebVitals() {
  return (
    <Card className="gap-4 p-4 shadow-none">
      <SectionHeading title="Core Web Vitals" description="Real user experience signals" />
      <div className="divide-y">
        {vitals.map((vital) => (
          <div className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0" key={vital.short}>
            <div className="min-w-0">
              <p className="text-xs font-medium">{vital.label}</p>
              <p className="text-muted-foreground mt-0.5 text-[10px]">{vital.short}</p>
            </div>
            <div className="text-right">
              <p className="text-sm font-semibold tabular-nums">{vital.value}</p>
              <Badge variant="secondary" className="mt-1 text-[10px] text-emerald-700 dark:text-emerald-400">{vital.status}</Badge>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

function AdminSidebar() {
  return (
    <aside className="hidden w-60 shrink-0 flex-col border-r bg-card md:flex">
      <div className="flex h-16 items-center gap-2 border-b px-5">
        <div className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground"><ShieldCheck className="size-4" /></div>
        <span className="font-semibold tracking-tight">SWITH <span className="text-muted-foreground font-normal">Admin</span></span>
      </div>
      <nav aria-label="Admin navigation" className="flex-1 space-y-1 p-3">
        <p className="text-muted-foreground px-2 pb-2 pt-3 text-[10px] font-semibold tracking-[0.14em] uppercase">Workspace</p>
        <a aria-current="page" className="bg-primary/8 text-primary flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium" href="/admin"><LayoutDashboard className="size-4" /> Overview</a>
        <a className="text-muted-foreground hover:bg-muted flex items-center gap-2 rounded-md px-3 py-2 text-sm" href="/admin/verifications"><ShieldCheck className="size-4" /> Verifications</a>
        <a aria-disabled="true" className="text-muted-foreground/60 flex cursor-not-allowed items-center gap-2 rounded-md px-3 py-2 text-sm"><Users className="size-4" /> Users <span className="ml-auto text-[10px]">Soon</span></a>
      </nav>
      <div className="border-t p-3">
        <div className="text-muted-foreground flex items-center gap-2 rounded-md px-2 py-2 text-xs"><Settings2 className="size-4" /> Settings <span className="ml-auto">Soon</span></div>
        <div className="text-muted-foreground flex items-center gap-2 px-2 pt-3 text-[10px]"><CircleHelp className="size-3.5" /> Swith Admin Workspace</div>
      </div>
    </aside>
  );
}

export function AdminDashboard() {
  return (
    <div className="min-h-dvh bg-muted/30 text-foreground md:flex">
      <AdminSidebar />
      <div className="min-w-0 flex-1">
        <header className="flex h-16 items-center justify-between border-b bg-card px-4 md:px-7">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground hidden sm:inline">Workspace</span>
            <span className="text-muted-foreground hidden sm:inline">/</span>
            <span className="font-medium">Overview</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="text-muted-foreground hidden items-center gap-2 rounded-md border px-3 py-1.5 text-xs sm:flex"><Search className="size-3.5" /> Search <kbd className="ml-4 rounded border px-1">⌘ K</kbd></div>
            <button aria-label="Open command menu" className="text-muted-foreground rounded-md border p-2 sm:hidden"><Command className="size-4" /></button>
            <button aria-label="Select workspace" className="text-muted-foreground flex items-center gap-1 rounded-md border px-2 py-1.5 text-xs"><Globe2 className="size-3.5" /> <span className="hidden sm:inline">Swith</span><ChevronDown className="size-3" /></button>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1440px] space-y-5 p-4 md:p-7">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-muted-foreground text-xs">Sunday, December 13, 2026</p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight">Overview</h1>
              <p className="text-muted-foreground mt-1 text-sm">A snapshot of activity across your workspace.</p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="gap-1.5 px-2.5 py-1"><span className="size-1.5 rounded-full bg-amber-500" /> Preview data</Badge>
              <button className="flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-xs font-medium"><Activity className="size-3.5" /> Last 7 days <ChevronDown className="size-3.5" /></button>
            </div>
          </div>
          <MetricCards />
          <div className="grid gap-3 xl:grid-cols-[minmax(0,1.7fr)_minmax(280px,0.8fr)]">
            <Card className="p-4 shadow-none"><VisitorsChart /></Card>
            <OnlineNow />
          </div>
          <div className="grid gap-3 xl:grid-cols-2">
            <TopPages />
            <TrafficSources />
          </div>
          <div className="grid gap-3 lg:grid-cols-3">
            <CountryList />
            <WebVitals />
            <Card className="gap-4 p-4 shadow-none">
              <SectionHeading title="Audience mix" description="New and returning visitors" />
              <div className="flex items-center justify-center py-3">
                <div className="grid size-36 place-items-center rounded-full" style={{ background: "conic-gradient(var(--color-primary) 0 68%, var(--color-muted) 68% 100%)" }}>
                  <div className="grid size-24 place-items-center rounded-full bg-card text-center">
                    <span className="text-2xl font-semibold tabular-nums">68%</span>
                    <span className="text-muted-foreground text-[10px]">New visitors</span>
                  </div>
                </div>
              </div>
              <div className="flex justify-center gap-5 text-xs"><span className="flex items-center gap-1.5"><i className="size-2 rounded-full bg-primary" /> New 68%</span><span className="text-muted-foreground flex items-center gap-1.5"><i className="bg-muted-foreground/30 size-2 rounded-full" /> Returning 32%</span></div>
            </Card>
          </div>
          <p className="text-muted-foreground flex items-center justify-center gap-1 pb-3 text-[10px]"><ArrowDownRight className="size-3" /> Dashboard 5 preview · Sample values only · Not connected to production analytics</p>
        </main>
      </div>
    </div>
  );
}
