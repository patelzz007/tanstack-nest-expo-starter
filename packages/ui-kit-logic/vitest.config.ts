import { defineConfig } from "vite-plus";

export default defineConfig({
  test: {
    testTimeout: 20_000,
    include: ["src/**/__tests__/**/*.test.ts"],
    // `pnpm bench` (answer 46): the benchmarks sit beside the code they measure, as the tests do (rule 11).
    benchmark: { include: ["src/**/__tests__/**/*.bench.ts"] },
  },
});
