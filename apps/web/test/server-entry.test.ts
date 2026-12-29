// @vitest-environment node
import { gunzipSync } from "node:zlib";

import { describe, expect, it, vi } from "vite-plus/test";

import server from "../src/server";

// The real handler needs a built router; what is under test is what happens to its response.
vi.mock("@tanstack/react-start/server-entry", () => ({
  default: { fetch: async (): Promise<Response> => new Response("<p>page</p>", { headers: { "content-type": "text/html" } }) },
  createServerEntry: <T>(entry: T): T => entry,
}));

describe("server entry", () => {
  it("compresses what the application renders", async () => {
    const response = await server.fetch(new Request("http://localhost/", { headers: { "accept-encoding": "gzip" } }));

    expect(response.headers.get("content-encoding")).toBe("gzip");
    expect(gunzipSync(await response.arrayBuffer()).toString()).toBe("<p>page</p>");
  });
});
