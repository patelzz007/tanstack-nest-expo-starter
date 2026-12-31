import tailwindcss from "@tailwindcss/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig, lazyPlugins } from "vite-plus";

/**
 * jsPDF's optional HTML and SVG renderers, which `pnpm-workspace.yaml` keeps uninstalled (ADR-0042). jsPDF imports them
 * only inside `.html()` and SVG drawing, which the grid never calls, so the build leaves the import out, as jsPDF's README
 * advises, instead of failing to resolve it.
 */
const JSPDF_OPTIONAL_RENDERERS = ["canvg", "dompurify", "html2canvas"];

const config = defineConfig({
  // No ".json" in the extensions: it made the dev server answer /components with components.json.
  resolve: { tsconfigPaths: true, extensions: [".mjs", ".js", ".mts", ".ts", ".jsx", ".tsx"] },
  build: { rolldownOptions: { external: JSPDF_OPTIONAL_RENDERERS } },
  plugins: lazyPlugins(() => [devtools(), tailwindcss(), tanstackStart(), viteReact()]),
});

export default config;
