// The keys of DataTable editing, read through the grid's one key map (`resolveGridKey`, with Cmd on macOS and Ctrl
// elsewhere), so the table, the Spreadsheet and the docs agree. On a cell: Enter or F2 opens its editor, a typed
// character opens it with that character, Cmd/Ctrl+Z undoes and Cmd/Ctrl+Shift+Z or Cmd/Ctrl+Y redoes. In an editor:
// Enter commits and moves down, Shift+Enter up, Tab commits and moves to the next cell, Shift+Tab to the one before,
// and Escape cancels. Every other key is the editor's own (the caret, a list's arrows).

import type { GridKeyCommand } from "../keyboard/key-map";

/** What a key does on an editable cell that is not being edited. */
export type GridCellKeyAction =
  | { readonly kind: "start"; readonly seed: string | null }
  | { readonly kind: "undo" }
  | { readonly kind: "redo" };

/** Where focus goes after a commit: down or up the column, or along the row in reading order. */
export type GridEditMove = "down" | "up" | "next" | "previous";

/** What a key does in an open editor. */
export type GridEditorKeyAction = { readonly kind: "commit"; readonly move: GridEditMove } | { readonly kind: "cancel" };

/** What the key `command` stands for does on a cell that is not being edited, or `null` when editing leaves it alone. */
export function gridCellKeyAction(command: GridKeyCommand | null): GridCellKeyAction | null {
  switch (command?.type) {
    case "edit":
      return { kind: "start", seed: null };
    case "advance":
      return command.direction === "next-row" ? { kind: "start", seed: null } : null;
    case "type":
      return command.text === " " ? null : { kind: "start", seed: command.text };
    case "undo":
      return { kind: "undo" };
    case "redo":
      return { kind: "redo" };
    default:
      return null;
  }
}

const MOVES = {
  "next-row": "down",
  "previous-row": "up",
  "next-column": "next",
  "previous-column": "previous",
} satisfies Record<string, GridEditMove>;

/** What the key `command` stands for does in an open editor, or `null` when the editor keeps the key. */
export function gridEditorKeyAction(command: GridKeyCommand | null): GridEditorKeyAction | null {
  switch (command?.type) {
    case "advance":
      return { kind: "commit", move: MOVES[command.direction] };
    case "cancel":
      return { kind: "cancel" };
    default:
      return null;
  }
}
