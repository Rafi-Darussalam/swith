"use client";

import { useId } from "react";

import {
  Area,
  AreaChart,
  CartesianGrid,
  XAxis,
} from "@/components/charts/recharts";

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import {
  chartConfig,
  chartData,
} from "@/features/admin/components/dashboard/visitors-chart-data";

export const VisitorsAreaChart = () => {
  const gradientId = `visitors-area-${useId().replaceAll(":", "")}`;

  return (
    <ChartContainer className="aspect-auto h-60 w-full" config={chartConfig}>
      <AreaChart
        accessibilityLayer
        data={chartData}
        margin={{
          left: 12,
          right: 12,
        }}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
            <stop
              offset="0%"
              stopColor="var(--color-visitors)"
              stopOpacity={0.35}
            />
            <stop
              offset="100%"
              stopColor="var(--color-visitors)"
              stopOpacity={0}
            />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} />
        <XAxis
          axisLine={false}
          dataKey="month"
          tickFormatter={(value) => String(value).slice(0, 3)}
          tickLine={false}
          tickMargin={8}
        />
        <ChartTooltip
          content={<ChartTooltipContent indicator="dashed" />}
          cursor={{
            stroke: "var(--color-visitors)",
            strokeDasharray: "3 3",
            strokeLinecap: "round",
          }}
          wrapperStyle={{ outline: "none" }}
        />
        <Area
          dataKey="visitors"
          dot={{
            fill: "var(--color-visitors)",
            r: 2.5,
            strokeWidth: 2,
          }}
          fill={`url(#${gradientId})`}
          isAnimationActive={false}
          name={chartConfig.visitors.label}
          stroke="var(--color-visitors)"
          strokeWidth={2}
          type="linear"
        />
      </AreaChart>
    </ChartContainer>
  );
};
