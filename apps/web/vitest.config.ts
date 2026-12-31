import { defineConfig } from "vite-plus";

// Separate from vite.config.ts: the Start and devtools plugins need a dev server, not a test run.
// Rule 11: a unit test sits in a __tests__/ folder beside the code it tests; the routes' tests mirror the route tree in
// src/__tests__/routes/, because TanStack Router would read a __tests__ folder inside src/routes/ as a route.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    testTimeout: 20_000,
    environment: "jsdom",
    include: ["src/**/__tests__/**/*.test.{ts,tsx}"],
    setupFiles: ["./test/setup.ts"],
    // Matches the root run (vitest.config.ts at the repository root), which is the one CI measures.
    coverage: { include: ["src/**/*.{ts,tsx}"], exclude: ["**/*.d.ts", "**/*.gen.ts", "**/__tests__/**"] },
  },
});
