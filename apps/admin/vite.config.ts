import tailwindcss from "@tailwindcss/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig, lazyPlugins, type Plugin } from "vite-plus";

/**
 * jsPDF's optional HTML and SVG renderers, which `pnpm-workspace.yaml` keeps uninstalled (ADR-0042). jsPDF imports them
 * only inside `.html()` and SVG drawing, which the grid never calls, so the build leaves the import out, as jsPDF's README
 * advises, instead of failing to resolve it.
 */
const JSPDF_OPTIONAL_RENDERERS = ["canvg", "dompurify", "html2canvas"];

/** The id prefix of the dev server's stand-ins for those renderers (`\0` marks a module no file backs). */
const MISSING_RENDERER = "\0jspdf-optional-renderer:";

/**
 * The dev server's stand-in for each uninstalled renderer. The dev server resolves every import of the pre-bundled
 * jsPDF when it serves it, so without one it answers 500 on the first PDF and jsPDF never loads. The stand-in throws
 * only when it is imported, which jsPDF does only inside `.html()` and SVG drawing, where it reports "Could not load".
 * The build keeps them external instead (`build.rolldownOptions.external`), so this applies to the dev server alone.
 */
function jspdfOptionalRenderers(): Plugin {
  return {
    name: "jspdf-optional-renderers",
    apply: "serve",
    enforce: "pre",
    resolveId: (id: string): string | null => (JSPDF_OPTIONAL_RENDERERS.includes(id) ? `${MISSING_RENDERER}${id}` : null),
    load: (id: string): string | null =>
      id.startsWith(MISSING_RENDERER)
        ? `throw new Error(${JSON.stringify(`jsPDF's optional ${id.slice(MISSING_RENDERER.length)} is not installed (ADR-0042).`)});`
        : null,
  };
}

const config = defineConfig({
  // No ".json" in the extensions: it made the dev server answer /components with components.json.
  resolve: { tsconfigPaths: true, extensions: [".mjs", ".js", ".mts", ".ts", ".jsx", ".tsx"] },
  build: { rolldownOptions: { external: JSPDF_OPTIONAL_RENDERERS } },
  plugins: lazyPlugins(() => [jspdfOptionalRenderers(), devtools(), tailwindcss(), tanstackStart(), viteReact()]),
});

export default config;
