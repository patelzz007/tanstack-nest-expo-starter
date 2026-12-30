import { defineConfig } from "vite-plus";

// Requests the built server, so it runs after `build` and apart from the unit tests.
export default defineConfig({ test: { testTimeout: 60_000, include: ["test/ssr/**/*.ssr.ts"] } });
