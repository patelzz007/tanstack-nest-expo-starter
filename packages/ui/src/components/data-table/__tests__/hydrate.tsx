// A test helper: renders an element on the server, hydrates it in the document, and reports any mismatch React found.

import { act } from "@testing-library/react";
import type * as React from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { vi } from "vite-plus/test";

/** What hydrating server markup produced: the host, React's recoverable errors and the console errors. */
export interface HydrationResult {
  readonly host: HTMLElement;
  readonly html: string;
  readonly recoverable: readonly string[];
  readonly consoleErrors: number;
  unmount(): void;
}

/** Renders `element` to a string, hydrates it, and collects what React complained about. */
export async function hydrateFromServer(element: React.JSX.Element): Promise<HydrationResult> {
  const html = renderToString(element);
  const host = document.createElement("div");
  host.innerHTML = html;
  document.body.append(host);
  const errors = vi.spyOn(console, "error").mockImplementation((): void => undefined);
  const recoverable: string[] = [];
  const root = await act(async () =>
    hydrateRoot(host, element, { onRecoverableError: (error): void => void recoverable.push(String(error)) }),
  );
  const consoleErrors = errors.mock.calls.length;
  errors.mockRestore();
  return {
    host,
    html,
    recoverable,
    consoleErrors,
    unmount: (): void => {
      act((): void => root.unmount());
      host.remove();
    },
  };
}
