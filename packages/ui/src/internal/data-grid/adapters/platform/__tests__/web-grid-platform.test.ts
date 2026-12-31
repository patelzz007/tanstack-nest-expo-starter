import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { webGridPlatform } from "../web-grid-platform";

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(window.navigator, "userAgentData");
});

describe("the browser's keyboard platform", () => {
  it("reads navigator.platform when the browser has no user-agent data", () => {
    vi.spyOn(window.navigator, "platform", "get").mockReturnValue("MacIntel");
    expect(webGridPlatform.platform()).toBe("mac");
    vi.spyOn(window.navigator, "platform", "get").mockReturnValue("Win32");
    expect(webGridPlatform.platform()).toBe("other");
  });

  it("prefers the user-agent data's platform", () => {
    vi.spyOn(window.navigator, "platform", "get").mockReturnValue("Win32");
    Object.defineProperty(window.navigator, "userAgentData", { configurable: true, value: { platform: "macOS" } });
    expect(webGridPlatform.platform()).toBe("mac");
  });
});
