import { defineConfig } from "vite-plus";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: { testTimeout: 20_000, globals: true, root: "./", include: ["**/*.e2e-spec.ts"] },
});
