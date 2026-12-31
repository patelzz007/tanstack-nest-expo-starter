import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { createWebGridClipboard } from "../web-grid-clipboard";

/** Puts a clipboard on the navigator, as a secure page has. */
function stubClipboard(clipboard: Pick<Clipboard, "readText" | "writeText">): void {
  Object.defineProperty(window.navigator, "clipboard", { configurable: true, value: clipboard });
}

afterEach(() => {
  Reflect.deleteProperty(window.navigator, "clipboard");
});

describe("the browser's clipboard", () => {
  it("reads and writes plain text", async () => {
    const writeText = vi.fn(async (): Promise<void> => undefined);
    stubClipboard({ readText: async () => "a\tb", writeText });
    const clipboard = createWebGridClipboard();
    expect(await clipboard.readText()).toEqual({ ok: true, value: "a\tb" });
    expect(await clipboard.writeText("x")).toEqual({ ok: true, value: null });
    expect(writeText).toHaveBeenCalledWith("x");
  });

  it("says denied when the person or the browser refuses, and unavailable for any other failure", async () => {
    stubClipboard({
      readText: async () => Promise.reject(new DOMException("No", "NotAllowedError")),
      writeText: async () => Promise.reject(new Error("broken")),
    });
    const clipboard = createWebGridClipboard();
    expect(await clipboard.readText()).toMatchObject({ ok: false, error: { code: "denied" } });
    expect(await clipboard.writeText("x")).toMatchObject({ ok: false, error: { code: "unavailable" } });
  });

  it("is unavailable where the browser has no Clipboard API", async () => {
    const clipboard = createWebGridClipboard();
    expect(await clipboard.readText()).toMatchObject({ ok: false, error: { code: "unavailable" } });
    expect(await clipboard.writeText("x")).toMatchObject({ ok: false, error: { code: "unavailable" } });
  });
});
