import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

export default defineConfig({
  plugins: [react()],
  resolve: { tsconfigPaths: true },
  test: {
    environment: "jsdom",
    // Many tests drive whole popup flows. CI runners are slower than a laptop, and a test that
    // times out keeps running into the next one, so the default 5s fails both.
    testTimeout: 20_000,
    globals: true,
    setupFiles: ["./test/setup.ts"],
    // A test sits in a __tests__ folder beside the code it tests (rule 11). test/ holds only the setup and the helpers
    // that tests in several folders share; the tests of those helpers sit in test/__tests__.
    include: ["src/**/__tests__/**/*.test.{ts,tsx}", "test/__tests__/**/*.test.{ts,tsx}"],
    // `pnpm bench` (answer 46): the benchmarks sit beside the code they measure, as the tests do (rule 11).
    benchmark: { include: ["src/**/__tests__/**/*.bench.{ts,tsx}"] },
    // Read when this package's tests run on their own with --coverage. The root run, which the coverage gate reads,
    // has its own list.
    coverage: {
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["**/__tests__/**", "**/*.d.ts"],
    },
  },
});
