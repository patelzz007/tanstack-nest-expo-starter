import { defineConfig } from "vite-plus";

// Rule 11: a unit test sits in a __tests__/ folder beside the code it tests. The pages' tests sit in src/__tests__/pages/,
// because Waku would read any file inside src/pages/ as a page.
export default defineConfig({
  oxc: { jsx: { runtime: "automatic" } },
  test: {
    testTimeout: 20_000,
    environment: "jsdom",
    include: ["src/**/__tests__/**/*.test.{ts,tsx}"],
    // Matches the root run (vitest.config.ts at the repository root), which is the one CI measures.
    coverage: { include: ["src/**/*.{ts,tsx}"], exclude: ["**/*.d.ts", "**/*.gen.ts", "**/__tests__/**"] },
  },
});
