// The keyboard adapter: a DOM key press as the plain data `resolveGridKey` reads, and the keys of the open editor.
// The grid's own keys go through the domain's key map; the editor's few keys (Enter, Tab, Escape, Ctrl/Cmd+Enter) are
// read here, because the text field owns every other key (arrows move the caret, as in Excel's edit mode).

import type { GridAdvanceDirection, GridKeyInput, GridPlatform } from "@repo/ui-kit-logic";

/** The fields of a key press the grid reads. */
export interface SpreadsheetKeyEvent {
  readonly key: string;
  readonly code: string;
  readonly shiftKey: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
}

/** A key press as the domain's input. */
export function gridKeyInputOf(event: SpreadsheetKeyEvent): GridKeyInput {
  return {
    key: event.key,
    code: event.code,
    shiftKey: event.shiftKey,
    ctrlKey: event.ctrlKey,
    metaKey: event.metaKey,
    altKey: event.altKey,
  };
}

/** What a key does in the editor. */
export type SpreadsheetEditorKey =
  | { readonly kind: "commit"; readonly move: GridAdvanceDirection }
  | { readonly kind: "commit-all" }
  | { readonly kind: "cancel" };

/** The editor's action for a key, or `null` for a key the text field keeps. */
export function spreadsheetEditorKey(event: SpreadsheetKeyEvent, platform: GridPlatform): SpreadsheetEditorKey | null {
  const shortcut = platform === "mac" ? event.metaKey : event.ctrlKey;
  if (event.key === "Escape") {
    return { kind: "cancel" };
  }
  if (event.key === "Enter" && shortcut) {
    return { kind: "commit-all" };
  }
  if (event.key === "Enter") {
    return { kind: "commit", move: event.shiftKey ? "previous-row" : "next-row" };
  }
  if (event.key === "Tab") {
    return { kind: "commit", move: event.shiftKey ? "previous-column" : "next-column" };
  }
  return null;
}
