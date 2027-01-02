import { defineConfig } from "vite-plus";

// Separate from vite.config.ts: the Start and devtools plugins need a dev server, not a test run.
// Rule 11: a unit test sits in a __tests__/ folder beside the code it tests, the dev server's test beside
// vite.config.ts, and the tests of test/'s support files (such as the visual suite's screen list) in test/__tests__/. The routes' tests mirror the route tree in src/__tests__/routes/, because TanStack Router would read
// a __tests__ folder inside src/routes/ as a route. And no __tests__ folder sits directly in the showcase's examples/,
// whose every folder the showcase's generator reads as a component: a test of one component's examples sits in
// examples/<component>/__tests__/, and a test of several in src/features/showcase/__tests__/.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    testTimeout: 20_000,
    environment: "jsdom",
    include: ["__tests__/**/*.test.{ts,tsx}", "src/**/__tests__/**/*.test.{ts,tsx}", "test/__tests__/**/*.test.{ts,tsx}"],
    setupFiles: ["./test/cleanup.ts", "./test/setup-auth.ts"],
    // Matches the root run (vitest.config.ts at the repository root), which is the one CI measures.
    coverage: { include: ["src/**/*.{ts,tsx}"], exclude: ["**/*.d.ts", "**/*.gen.ts", "**/__tests__/**"] },
  },
});
