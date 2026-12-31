import { act } from "@testing-library/react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { RootDocument } from "../src/components/layouts/root-document";

// The head and scripts need a running router, and are not what is under test.
vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  HeadContent: () => null,
  Scripts: () => null,
}));

let root: Root | undefined;

afterEach(async () => {
  await act(async () => root?.unmount());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("hydration", () => {
  it("accepts attributes a browser extension adds to <body> before React loads", async () => {
    const app = (
      <RootDocument>
        <main>page</main>
      </RootDocument>
    );
    const server = new DOMParser().parseFromString(renderToString(app), "text/html");
    document.replaceChild(document.adoptNode(server.documentElement), document.documentElement);
    // What the ColorZilla extension does.
    document.body.setAttribute("cz-shortcut-listen", "true");
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const recovered = vi.fn();

    await act(async () => {
      root = hydrateRoot(document, app, { onRecoverableError: recovered });
    });

    expect(recovered).not.toHaveBeenCalled();
    expect(errors.mock.calls.map(String).filter((call) => /hydrat|didn't match/i.test(call))).toEqual([]);
  });

  it("accepts the theme the theme's script put on <html> before React loads", async () => {
    const app = (
      <RootDocument>
        <main>page</main>
      </RootDocument>
    );
    const server = new DOMParser().parseFromString(renderToString(app), "text/html");
    document.replaceChild(document.adoptNode(server.documentElement), document.documentElement);
    vi.stubGlobal("matchMedia", (media: string) => ({
      matches: media === "(prefers-color-scheme: dark)",
      media,
      addListener: (): void => undefined,
      removeListener: (): void => undefined,
    }));
    // What the script does for a visitor whose system is dark.
    document.documentElement.className = "dark";
    document.documentElement.style.colorScheme = "dark";
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const recovered = vi.fn();

    await act(async () => {
      root = hydrateRoot(document, app, { onRecoverableError: recovered });
    });

    expect(recovered).not.toHaveBeenCalled();
    expect(errors.mock.calls.map(String).filter((call) => /hydrat|didn't match/i.test(call))).toEqual([]);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });
});
