import { defineConfig } from "vite-plus";

// Runs every workspace's tests in one process so that coverage is one report. A workspace that
// gains tests must be listed in `projects`, or its code keeps counting as uncovered.
export default defineConfig({
  test: {
    projects: [
      "packages/ui",
      "packages/quality-gates",
      "packages/upstream-sync",
      "packages/contracts",
      "packages/grid-engine",
      "packages/database",
      "packages/ui-kit-logic",
      "packages/tokens",
      "packages/showcase-generator",
      "packages/seo",
      "packages/query",
      "packages/auth",
      "apps/web",
      "apps/admin",
      "apps/docs",
      { extends: "./apps/api/vitest.config.ts", test: { name: "api", root: "./apps/api" } },
      { extends: "./apps/api/vitest.config.e2e.ts", test: { name: "api-e2e", root: "./apps/api" } },
    ],
    coverage: {
      provider: "v8",
      // Listing the sources makes files that no test imports count as uncovered.
      include: ["apps/*/src/**/*.{ts,tsx}", "packages/*/src/**/*.{ts,tsx}"],
      // Generated code; the tests, which sit beside the code in `__tests__/` folders (rule 11); and the React Native
      // kit and app: only Jest can run them, so each has its own report, which the coverage gate reads beside this
      // one (COVERAGE_REPORTS in packages/quality-gates).
      exclude: ["**/*.d.ts", "**/*.gen.ts", "**/__tests__/**", "packages/ui-native/**", "apps/mobile/**"],
      reporter: ["text-summary", "json-summary"],
    },
  },
});
