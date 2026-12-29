import tailwindcss from "@tailwindcss/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig, lazyPlugins } from "vite-plus";

const config = defineConfig({
  // No ".json" in the extensions: it made the dev server answer /components with components.json.
  resolve: { tsconfigPaths: true, extensions: [".mjs", ".js", ".mts", ".ts", ".jsx", ".tsx"] },
  plugins: lazyPlugins(() => [devtools(), tailwindcss(), tanstackStart(), viteReact()]),
});

export default config;
