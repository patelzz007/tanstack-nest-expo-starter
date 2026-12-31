// @vitest-environment node
import { createServer } from "vite";
import { describe, expect, it } from "vite-plus/test";

import config from "../vite.config";

describe("dev server", () => {
  it("leaves /components to the router, although components.json sits in the app root", async () => {
    const server = await createServer({
      configFile: false,
      root: new URL("..", import.meta.url).pathname,
      resolve: config.resolve,
      logLevel: "silent",
      server: { middlewareMode: true, hmr: false, watch: null },
      optimizeDeps: { noDiscovery: true },
    });

    const served = await server.transformRequest("/components").catch(() => null);
    await server.close();

    expect(served).toBeNull();
  });
});
