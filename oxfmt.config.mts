import { defineConfig } from "oxfmt";
import ultracite from "ultracite/oxfmt";

export default defineConfig({
  ...ultracite,
  ignorePatterns: [
    ...(ultracite.ignorePatterns ?? []),
    "docs/**",
    ".github/**",
    "prisma/**",
    // Keep formatting exclusions limited to the unfinished visitor chart files.
    "src/features/admin/components/dashboard/visitors-chart.tsx",
    "src/features/admin/components/dashboard/visitors-chart-area.tsx",
    "*.config.*",
    "*.md",
  ],
});
