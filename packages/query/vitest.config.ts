import { defineConfig } from "vite-plus";

/** The source of one entry of this package, for the examples, which import it by its name as an app does. */
function sourceOf(path: string): string {
  return new URL(`./src/${path}`, import.meta.url).pathname;
}

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@repo\/query$/, replacement: sourceOf("index.ts") },
      { find: /^@repo\/query\/(admin|offline|proxy)$/, replacement: sourceOf("$1/index.ts") },
    ],
  },
  test: { testTimeout: 20_000, include: ["{src,examples}/**/__tests__/**/*.test.{ts,tsx}"] },
});
