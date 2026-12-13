import { defineConfig } from "oxfmt";
import ultracite from "ultracite/oxfmt";

export default defineConfig({
  ...ultracite,
  ignorePatterns: [
    ...(ultracite.ignorePatterns ?? []),
    "docs/**",
    ".github/**",
    "prisma/**",
    "*.config.*",
    "*.md",
    "scripts/check-commit-message.mjs",
  ],
});
