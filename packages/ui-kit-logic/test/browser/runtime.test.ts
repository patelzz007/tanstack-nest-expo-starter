import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { isBrowserRuntime } from "../../src/browser/runtime";

afterEach((): void => {
  vi.unstubAllGlobals();
});

describe("isBrowserRuntime", () => {
  it("is false without a window, as in a server render", () => {
    vi.stubGlobal("window", undefined);
    expect(isBrowserRuntime()).toBe(false);
  });

  it("is true once there is a window", () => {
    vi.stubGlobal("window", {});
    expect(isBrowserRuntime()).toBe(true);
  });
});
