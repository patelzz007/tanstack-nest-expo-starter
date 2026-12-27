import { defineConfig } from "vitest/config";

// Screens render in jsdom with `react-native` replaced by each test: its sources are Flow, which
// Vite cannot load. Native layout and styling are therefore checked on a device, not here.
export default defineConfig({
  oxc: { jsx: { runtime: "automatic" } },
  test: { testTimeout: 20_000, environment: "jsdom", include: ["test/**/*.test.tsx"] },
});
