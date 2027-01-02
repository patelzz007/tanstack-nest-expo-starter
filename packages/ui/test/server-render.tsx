// A component's server render, hydrated in the test document: the one helper for the server-render checks of the
// renderers and the DataTable.
//
// The tree is rendered to HTML with `react-dom/server`, the HTML is put in a container in `document.body`, and React
// hydrates it. A mismatch between the server and the first client render reaches `onRecoverableError` (and usually
// `console.error`), so the report holds both: a component that is safe to render on the server reports none.
// `renderOnServerThenHydrate` hydrates in a synchronous `act`; `hydrateFromServer` in an async one, for trees whose
// effects resolve promises while they mount.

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

/** A hydration's report with the messages of the errors React recovered from, for tests that say which. */
export interface HydrationResult {
  readonly host: HTMLElement;
  readonly html: string;
  readonly recoverable: readonly string[];
  readonly consoleErrors: number;
  unmount(): void;
}

/** The server's HTML for `tree`, in a new container in the document. */
function serverHtmlInDocument(tree: React.ReactElement): { readonly html: string; readonly container: HTMLElement } {
  const html = renderToString(tree);
  const container = document.createElement("div");
  container.innerHTML = html;
  document.body.append(container);
  return { html, container };
}

/** A function that unmounts `root` and removes its container. */
function unmounting(root: () => Root | null, container: HTMLElement): () => void {
  return (): void => {
    act((): void => {
      root()?.unmount();
    });
    container.remove();
  };
}

/** Renders `tree` on the server, hydrates the HTML in the document, and reports any mismatch. */
export function renderOnServerThenHydrate(tree: React.ReactElement): HydrationReport {
  const { html, container } = serverHtmlInDocument(tree);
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
    unmount: unmounting(() => root, container),
  };
  consoleError.mockRestore();
  return report;
}

/** Renders `tree` on the server, hydrates it in an async `act`, and collects what React complained about. */
export async function hydrateFromServer(tree: React.ReactElement): Promise<HydrationResult> {
  const { html, container } = serverHtmlInDocument(tree);
  const errors = vi.spyOn(console, "error").mockImplementation((): void => undefined);
  const recoverable: string[] = [];
  const root = await act(async () =>
    hydrateRoot(container, tree, { onRecoverableError: (error): void => void recoverable.push(String(error)) }),
  );
  const consoleErrors = errors.mock.calls.length;
  errors.mockRestore();
  return { host: container, html, recoverable, consoleErrors, unmount: unmounting(() => root, container) };
}
