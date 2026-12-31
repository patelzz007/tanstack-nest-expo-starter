import { defineConfig } from "vite-plus";

export default defineConfig({
  test: { testTimeout: 20_000, include: ["src/**/__tests__/**/*.test.ts"] },
});
