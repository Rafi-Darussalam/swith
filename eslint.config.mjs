import pluginQuery from "@tanstack/eslint-plugin-query";
import vitest from "@vitest/eslint-plugin";
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";
import playwright from "eslint-plugin-playwright";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  ...pluginQuery.configs["flat/recommended"],
  {
    files: ["src/**/*.test.{ts,tsx}", "test/**/*.test.{ts,tsx}"],
    ...vitest.configs.recommended,
    rules: {
      ...vitest.configs.recommended.rules,
      // Allowed for TypeScript discriminated union narrowing (e.g. ActionResult / Zod safeParse) after an explicit guard assertion.
      "vitest/no-conditional-expect": "off",
    },
  },
  {
    ...playwright.configs["flat/recommended"],
    files: ["e2e/**/*.{ts,tsx,js,jsx}"],
  },
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
          destructuredArrayIgnorePattern: "^_",
          ignoreRestSiblings: true,
        },
      ],
    },
  },
  prettier,
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "src/generated/**",
    "docs/**",
    ".github/**",
    "prisma/**",
    "*.config.*",
    "src/components/ui/**",
    "src/components/motion/**",
    // Temporary visitor chart mock; lint it when the chart implementation is finalized.
    "src/features/admin/components/dashboard/visitors-chart.tsx",
    "src/features/admin/components/dashboard/visitors-chart-area.tsx",
    // This reusable hook is not wired into the app yet.
    "src/hooks/use-keypress.ts",
    "scripts/check-commit-message.mjs",
  ]),
]);

export default eslintConfig;
