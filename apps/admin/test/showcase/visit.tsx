import { RouterProvider } from "@tanstack/react-router";
import { render } from "@testing-library/react";
import { vi } from "vite-plus/test";

import { getRouter } from "../../src/router";

/** Stubs what the router and the theme read that jsdom lacks. */
export function stubBrowser(): void {
  vi.stubGlobal("scrollTo", () => {});
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
}

/** Renders the whole application at `path`; the root route owns the document, so it mounts there. */
export function visit(path: string): ReturnType<typeof getRouter> {
  window.history.replaceState(null, "", path);
  const router = getRouter();
  render(<RouterProvider router={router} />, { container: document });
  return router;
}
