import { defineConfig } from "oxfmt";
import ultracite from "ultracite/oxfmt";

export default defineConfig({
  ...ultracite,
  ignorePatterns: [
    ...(ultracite.ignorePatterns ?? []),
    "docs/**",
    ".github/**",
    "prisma/**",
    // Temporary mock dashboard components are not production code yet.
    "src/features/admin/components/dashboard/**",
    "src/components/charts/recharts.tsx",
    "src/hooks/use-keypress.ts",
    "*.config.*",
    "*.md",
  ],
});
