// @vitest-environment node
// A server has no clipboard: both calls say unavailable.
import { describe, expect, it } from "vite-plus/test";

import { createWebGridClipboard } from "../web-grid-clipboard";

describe("the clipboard on the server", () => {
  it("is unavailable", async () => {
    expect(await createWebGridClipboard().readText()).toMatchObject({ ok: false, error: { code: "unavailable" } });
  });
});
