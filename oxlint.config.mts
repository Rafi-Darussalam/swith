import { defineConfig } from "oxlint";
import antiSlop from "ultracite/oxlint/anti-slop";
import core from "ultracite/oxlint/core";
import { jsPluginSettings, selectJsPlugins } from "ultracite/oxlint/js-plugins";
import landmines from "ultracite/oxlint/landmines";
import next from "ultracite/oxlint/next";
import nextJsPlugins from "ultracite/oxlint/next/js-plugins";
import react from "ultracite/oxlint/react";
import shadcn from "ultracite/oxlint/shadcn";
import tanstack from "ultracite/oxlint/tanstack";
import tanstackJsPlugins from "ultracite/oxlint/tanstack/js-plugins";

const jsPlugins = selectJsPlugins(["react-doctor"]);

export default defineConfig({
  env: core.env,
  extends: [
    core,
    react,
    next,
    tanstack,
    jsPlugins,
    nextJsPlugins,
    tanstackJsPlugins,
    shadcn,
    landmines,
    antiSlop,
  ],
  ignorePatterns: [
    ...core.ignorePatterns,
    "docs/**",
    ".github/**",
    "prisma/**",
    "*.config.*",
    "src/components/ui/**",
    "src/components/motion/**",
    // Temporary mock dashboard and its chart adapter are not production code yet.
    "src/features/admin/components/dashboard/**",
    "src/components/charts/recharts.tsx",
    // This reusable hook is not wired into the app yet.
    "src/hooks/use-keypress.ts",
    "scripts/check-commit-message.mjs",
  ],
  jsPlugins: [
    ...jsPlugins.jsPlugins,
    ...shadcn.jsPlugins,
    ...landmines.jsPlugins,
  ],
  options: { typeAware: true },
  rules: {
    "shadcn/no-restyle": "off",
  },
  overrides: [
    {
      files: ["**/tests/**/*.{ts,tsx,js,jsx,mts,cts,mjs,cjs}"],
      rules: {
        "landmines-structure/colocated-tests": "off",
        "landmines-structure/test-file-names": "off",
      },
    },
  ],
  settings: jsPluginSettings,
});
