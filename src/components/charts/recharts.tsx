"use client";

import dynamic from "next/dynamic";

export const Area = dynamic(async () => (await import("recharts")).Area, {
  ssr: false,
});
export const AreaChart = dynamic(
  async () => (await import("recharts")).AreaChart,
  { ssr: false }
);
export const CartesianGrid = dynamic(
  async () => (await import("recharts")).CartesianGrid,
  { ssr: false }
);
export const XAxis = dynamic(async () => (await import("recharts")).XAxis, {
  ssr: false,
});
