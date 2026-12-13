import path from "node:path";

import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  test: {
    exclude: [...configDefaults.exclude, "e2e/**"],
    projects: [
      {
        test: {
          name: "unit",
          include: ["src/**/*.unit.test.ts", "src/**/*.unit.test.tsx"],
          setupFiles: ["test/setup/unit.setup.ts"],
          environment: "node",
        },
      },
      {
        test: {
          name: "integration",
          include: ["test/integration/**/*.integration.test.ts"],
          setupFiles: ["test/setup/integration.setup.ts"],
          environment: "node",
          fileParallelism: false,
        },
      },
    ],
  },
});
