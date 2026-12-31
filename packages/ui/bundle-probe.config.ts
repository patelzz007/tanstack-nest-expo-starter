// The bundle probe's build (#51, answer 47). No app renders the new data grid yet, so this builds a small page
// (test/bundle-probe/) that loads each data grid component the way an app route would, lazily, and `pnpm budgets`
// measures the chunks it makes. The output goes to dist/bundle-probe/, which git ignores. Like vitest.config.ts, this
// file stays out of the package's type check: importing vite-plus there would swap the test matchers' types.

import { fileURLToPath } from "node:url";

import { defineConfig } from "vite-plus";

/** jsPDF's optional HTML and SVG renderers, left out as the admin app leaves them out (ADR-0042). */
const JSPDF_OPTIONAL_RENDERERS = ["canvg", "dompurify", "html2canvas"];

const config = defineConfig({
  root: fileURLToPath(new URL("test/bundle-probe", import.meta.url)),
  resolve: { tsconfigPaths: true },
  build: {
    outDir: fileURLToPath(new URL("dist/bundle-probe", import.meta.url)),
    emptyOutDir: true,
    rolldownOptions: { external: JSPDF_OPTIONAL_RENDERERS },
  },
  worker: { format: "es" },
});

export default config;
