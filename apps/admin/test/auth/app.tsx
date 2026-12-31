// The whole admin app in jsdom, for the tests of its auth pages.
import { RouterProvider } from "@tanstack/react-router";
import { cleanup, render } from "@testing-library/react";
import { vi } from "vite-plus/test";

import { todo } from "../../../../packages/query/test/fixtures";
import { browserFetch, DemoApi } from "../../../../packages/query/test/stub-api";
import { getRouter } from "../../src/router";
import { unmatchedMedia } from "../match-media";
import { signOutBrowser } from "./sessions";

/** Stubs what the app reads that jsdom lacks, and an API with one todo. */
export function stubBrowser(): void {
  vi.stubEnv("SSR", false);
  vi.stubGlobal("fetch", browserFetch(new DemoApi([todo(1, { title: "Call Ann" })])));
  vi.stubGlobal("scrollTo", () => {});
  vi.stubGlobal("matchMedia", unmatchedMedia);
  // The one-time code field asks where the pointer is, which jsdom cannot say.
  document.elementFromPoint = (): null => null;
}

/** Undoes `stubBrowser`, signs out and forgets the theme the toggle chose. */
export function resetBrowser(): void {
  cleanup();
  signOutBrowser();
  localStorage.clear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
}

/** Renders the whole application at `path`; the root route owns the document, so it mounts there. */
export function visit(path: string): void {
  window.history.replaceState(null, "", path);
  render(<RouterProvider router={getRouter()} />, { container: document });
}

/** The address the browser shows, without the origin. */
export function address(): string {
  return `${window.location.pathname}${window.location.search}`;
}
