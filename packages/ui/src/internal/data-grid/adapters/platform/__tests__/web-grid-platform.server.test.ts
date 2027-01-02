// @vitest-environment node
// A server render has no navigator: the platform is "other", and nothing throws.
import { describe, expect, it } from "vite-plus/test";

import { webGridPlatform } from "../web-grid-platform";

describe("the keyboard platform on the server", () => {
  it("is other", () => {
    expect(webGridPlatform.platform()).toBe("other");
  });
});
