import type { ChartConfig } from "@/components/ui/chart";

export const chartData = [
  { month: "January", visitors: 555 },
  { month: "February", visitors: 904 },
  { month: "March", visitors: 727 },
  { month: "April", visitors: 801 },
  { month: "May", visitors: 942 },
  { month: "June", visitors: 1048 },
  { month: "July", visitors: 702 },
  { month: "August", visitors: 1103 },
  { month: "September", visitors: 879 },
  { month: "October", visitors: 1046 },
  { month: "November", visitors: 1407 },
  { month: "December", visitors: 548 },
];

export const totalVisitors = chartData.reduce(
  (sum, row) => sum + row.visitors,
  0,
);

export const chartConfig = {
  visitors: {
    label: "Visitors",
    color: "var(--chart-2)",
  },
} satisfies ChartConfig;
