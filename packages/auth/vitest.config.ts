import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

// The core, the testing fake and the React context run in Node, as they do on a server and a phone. The web form kit's tests
// ask for a DOM in their first line (`@vitest-environment jsdom`), so nothing else can lean on one by accident.
export default defineConfig({
  plugins: [react()],
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    testTimeout: 20_000,
    setupFiles: ["./test/setup.ts"],
    include: ["src/**/__tests__/**/*.test.{ts,tsx}"],
  },
});
