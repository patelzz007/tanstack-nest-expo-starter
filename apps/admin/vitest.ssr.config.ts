import { defineConfig } from "vite-plus";

// Requests the built server, so it runs after `build` and apart from the unit tests.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  // Without `css`, the address of the stylesheet is empty, which the server's HTML does not match.
  test: { testTimeout: 60_000, include: ["test/ssr/**/*.ssr.{ts,tsx}"], css: true },
});
