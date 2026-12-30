// Opens the whole web app in jsdom, as the route tests of the auth pages need it: a browser with the demo API behind
// `/api`, and the router at an address.
import { RouterProvider } from "@tanstack/react-router";
import { cleanup, render } from "@testing-library/react";
import { vi } from "vite-plus/test";

import { todo } from "../../../../packages/query/test/fixtures";
import { browserFetch, DemoApi } from "../../../../packages/query/test/stub-api";
import { getRouter } from "../../src/router";
import { signOutBrowser } from "./session";

/** Makes the test a signed-out browser whose API has one todo. Call it in `beforeEach`. */
export function startBrowser(): void {
  vi.stubEnv("SSR", false);
  vi.stubGlobal("fetch", browserFetch(new DemoApi([todo(1, { title: "Buy milk" })])));
  vi.stubGlobal("scrollTo", () => {});
}

/** Undoes `startBrowser` and signs out. Call it in `afterEach`. */
export function stopBrowser(): void {
  cleanup();
  signOutBrowser();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
}

/**
 * Opens the app at `href`, and gives its router; the root route owns the document, so it mounts there. `prepare` gets
 * the router before it renders, for a test that changes what its gateway does.
 */
export function visit(href: string, prepare?: (router: ReturnType<typeof getRouter>) => void): ReturnType<typeof getRouter> {
  window.history.replaceState(null, "", href);
  const router = getRouter();
  prepare?.(router);
  render(<RouterProvider router={router} />, { container: document });

  return router;
}

/** The address the browser is at, path and search. */
export function here(): string {
  return `${window.location.pathname}${window.location.search}`;
}
