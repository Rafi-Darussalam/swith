import { fileURLToPath } from "node:url";

import { configDefaults, defineConfig } from "vitest/config";

const srcAlias = fileURLToPath(new URL("./src", import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": srcAlias,
    },
  },
  test: {
    exclude: [...configDefaults.exclude, "e2e/**"],
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "node",
          include: ["src/**/*.unit.test.{ts,tsx}"],
          setupFiles: ["test/setup/unit.setup.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          environment: "node",
          testTimeout: 60_000,
          include: ["src/**/tests/**/*.integration.test.ts", "test/integration/**/*.integration.test.ts"],
          setupFiles: ["test/setup/integration.setup.ts"],
          fileParallelism: false,
        },
      },
    ],
  },
});
