import { defineConfig } from "vitest/config";

// Separate from vite.config.ts: the Start and devtools plugins need a dev server, not a test run.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: { environment: "jsdom", include: ["test/**/*.test.{ts,tsx}"] },
});
