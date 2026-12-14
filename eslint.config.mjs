import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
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
