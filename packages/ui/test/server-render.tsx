// A component's server render, hydrated in the test document, for the renderers' server-render checks.
//
// The tree is rendered to HTML with `react-dom/server`, the HTML is put in a container in `document.body`, and React
// hydrates it. A mismatch between the server and the first client render reaches `onRecoverableError` (and usually
// `console.error`), so the report counts both: a component that is safe to render on the server reports none.

import { act } from "@testing-library/react";
import type * as React from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { vi } from "vite-plus/test";

/** What a server render and its hydration produced. */
export interface HydrationReport {
  /** The server's HTML. */
  readonly html: string;
  /** How many errors React recovered from while hydrating (a mismatch is one). */
  readonly recoverableErrors: number;
  /** How many times `console.error` was called while hydrating. */
  readonly consoleErrors: number;
  /** The hydrated container, in `document.body` until {@link HydrationReport.unmount}. */
  readonly container: HTMLElement;
  /** Unmounts the hydrated tree and removes its container. */
  readonly unmount: () => void;
}

/** Renders `tree` on the server, hydrates the HTML in the document, and reports any mismatch. */
export function renderOnServerThenHydrate(tree: React.ReactElement): HydrationReport {
  const html = renderToString(tree);
  const container = document.createElement("div");
  container.innerHTML = html;
  document.body.append(container);
  const onRecoverableError = vi.fn();
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
  let root: Root | null = null;
  act(() => {
    root = hydrateRoot(container, tree, { onRecoverableError });
  });
  const report: HydrationReport = {
    html,
    recoverableErrors: onRecoverableError.mock.calls.length,
    consoleErrors: consoleError.mock.calls.length,
    container,
    unmount: (): void => {
      act(() => {
        root?.unmount();
      });
      container.remove();
    },
  };
  consoleError.mockRestore();
  return report;
}
