import { defineConfig } from "vite-plus";

// Separate from vite.config.ts: the Start and devtools plugins need a dev server, not a test run.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    testTimeout: 20_000,
    environment: "jsdom",
    include: ["test/**/*.test.{ts,tsx}"],
    setupFiles: ["./test/cleanup.ts", "./test/setup-auth.ts"],
  },
});
