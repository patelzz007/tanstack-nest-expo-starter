import { defineConfig } from "vitest/config";

export default defineConfig({
  oxc: { jsx: { runtime: "automatic" } },
  test: { testTimeout: 20_000, environment: "jsdom", include: ["test/**/*.test.{ts,tsx}"] },
});
