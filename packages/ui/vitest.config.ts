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
    // The tests sit in a __tests__ folder beside the code (rule 11); test/ keeps the setup and the shared helpers.
    include: ["src/**/__tests__/**/*.test.{ts,tsx}", "test/**/*.test.{ts,tsx}"],
  },
});
