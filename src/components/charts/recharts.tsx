"use client";

import dynamic from "next/dynamic";

export const Area = dynamic(() => import("recharts").then((module) => module.Area), { ssr: false });
export const AreaChart = dynamic(() => import("recharts").then((module) => module.AreaChart), { ssr: false });
export const CartesianGrid = dynamic(() => import("recharts").then((module) => module.CartesianGrid), { ssr: false });
export const XAxis = dynamic(() => import("recharts").then((module) => module.XAxis), { ssr: false });
