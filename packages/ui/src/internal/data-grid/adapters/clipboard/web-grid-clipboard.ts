// The browser's adapter of the `GridClipboard` port (answer 50): the asynchronous Clipboard API, reading and writing
// plain text only (`readText`, `writeText`), never HTML. The toolbar's Cut, Copy and Paste buttons use it. Reading
// needs the person's permission: a refusal is `denied`, and a browser or context without the API (plain HTTP, an old
// browser, the server) is `unavailable`, so the view can say "Press Ctrl+V to paste" instead. The keyboard's copy, cut
// and paste go through the `copy`, `cut` and `paste` events instead (`clipboard-events.ts`), which need no permission.

import { gridErr, gridOk, type GridClipboard, type GridClipboardError, type GridResult } from "@repo/ui-kit-logic";
import { z } from "zod";

/** A thrown error's name, such as `NotAllowedError`. */
const NamedErrorSchema = z.object({ name: z.string() });

const UNAVAILABLE: GridClipboardError = { code: "unavailable", message: "This browser does not offer the clipboard here." };

/** The Clipboard API, or `undefined` where there is none (the DOM typings promise one; plain HTTP and the server have none). */
function clipboardApi(): Clipboard | undefined {
  const clipboard: Clipboard | undefined = globalThis.navigator?.clipboard;
  return clipboard;
}

/** The port's error for what the browser threw. */
function clipboardError(error: Error | object): GridClipboardError {
  const named = NamedErrorSchema.safeParse(error);
  return named.success && named.data.name === "NotAllowedError"
    ? { code: "denied", message: "The browser did not allow the clipboard to be used." }
    : { code: "unavailable", message: "The clipboard could not be used." };
}

/** A failed call as the port's error. */
function failed<TValue>(error: Error | object): GridResult<TValue, GridClipboardError> {
  return gridErr(clipboardError(error));
}

/** The system clipboard through the Clipboard API, as text. */
export function createWebGridClipboard(): GridClipboard {
  return {
    readText(): Promise<GridResult<string, GridClipboardError>> {
      const clipboard = clipboardApi();
      return clipboard === undefined
        ? Promise.resolve(gridErr(UNAVAILABLE))
        : clipboard.readText().then((text: string): GridResult<string, GridClipboardError> => gridOk(text), failed<string>);
    },
    writeText(text: string): Promise<GridResult<null, GridClipboardError>> {
      const clipboard = clipboardApi();
      return clipboard === undefined
        ? Promise.resolve(gridErr(UNAVAILABLE))
        : clipboard.writeText(text).then((): GridResult<null, GridClipboardError> => gridOk(null), failed<null>);
    },
  };
}
