// The spreadsheet's Excel-style keyboard map, as data (owner answer 51). Each binding names a key (a
// `KeyboardEvent.key` value), whether it needs the shortcut modifier (Cmd on macOS, Ctrl elsewhere) and Shift, and the
// typed command it stands for. `resolveGridKey` reads it, and the documentation table is generated from it, so the
// docs and the behaviour cannot drift apart.

import type { GridAdvanceDirection, GridDirection } from "../selection/cell-selection";

/** Where a navigation key moves the focus. Page Up and Down are their own command: only the view knows a page. */
export type GridKeyMotion =
  | { readonly unit: "cell"; readonly direction: GridDirection }
  | { readonly unit: "data-edge"; readonly direction: GridDirection }
  | { readonly unit: "row-start" }
  | { readonly unit: "row-end" }
  | { readonly unit: "sheet-start" }
  | { readonly unit: "sheet-end" };

/** What a key asks the grid to do. */
export type GridKeyCommand =
  | { readonly type: "move"; readonly motion: GridKeyMotion; readonly extend: boolean }
  | { readonly type: "page"; readonly direction: "up" | "down"; readonly extend: boolean }
  | { readonly type: "advance"; readonly direction: GridAdvanceDirection }
  | { readonly type: "fill"; readonly direction: "down" | "right" }
  | { readonly type: "type"; readonly text: string }
  | {
      readonly type:
        | "edit"
        | "commit-all"
        | "cancel"
        | "clear"
        | "select-all"
        | "select-rows"
        | "select-columns"
        | "copy"
        | "cut"
        | "paste"
        | "undo"
        | "redo";
    };

/** One entry of the map. `action` is the sentence the documentation table shows; bindings that share it share a row. */
export interface GridKeyBinding {
  readonly key: string;
  readonly modifier: boolean;
  readonly shift: boolean;
  readonly command: GridKeyCommand;
  readonly action: string;
}

const ARROWS: readonly { readonly key: string; readonly direction: GridDirection }[] = [
  { key: "ArrowUp", direction: "up" },
  { key: "ArrowDown", direction: "down" },
  { key: "ArrowLeft", direction: "left" },
  { key: "ArrowRight", direction: "right" },
];

/** The four arrows with one pair of modifiers. */
function arrows(modifier: boolean, shift: boolean, unit: "cell" | "data-edge", action: string): readonly GridKeyBinding[] {
  return ARROWS.map(({ key, direction }): GridKeyBinding => ({
    key,
    modifier,
    shift,
    command: { type: "move", motion: { unit, direction }, extend: shift },
    action,
  }));
}

/** A motion key, without and with Shift. */
function motionPair(
  key: string,
  modifier: boolean,
  motion: GridKeyMotion,
  action: string,
  extendAction: string,
): readonly GridKeyBinding[] {
  return [
    { key, modifier, shift: false, command: { type: "move", motion, extend: false }, action },
    { key, modifier, shift: true, command: { type: "move", motion, extend: true }, action: extendAction },
  ];
}

/** A binding that needs the shortcut modifier and no Shift. */
function chord(key: string, command: GridKeyCommand, action: string): GridKeyBinding {
  return { key, modifier: true, shift: false, command, action };
}

/** A binding with no modifier. */
function plain(key: string, shift: boolean, command: GridKeyCommand, action: string): GridKeyBinding {
  return { key, modifier: false, shift, command, action };
}

/** The map, in the order the documentation lists it. The first binding that matches a key wins. */
export const GRID_KEY_BINDINGS: readonly GridKeyBinding[] = [
  ...arrows(false, false, "cell", "Move one cell"),
  ...arrows(false, true, "cell", "Extend the selection by one cell"),
  ...arrows(true, false, "data-edge", "Jump to the edge of the data"),
  ...arrows(true, true, "data-edge", "Extend the selection to the edge of the data"),
  ...motionPair("Home", false, { unit: "row-start" }, "Go to the first cell of the row", "Extend to the first cell of the row"),
  ...motionPair("End", false, { unit: "row-end" }, "Go to the last cell of the row", "Extend to the last cell of the row"),
  ...motionPair(
    "Home",
    true,
    { unit: "sheet-start" },
    "Go to the first cell of the grid",
    "Extend to the first cell of the grid",
  ),
  ...motionPair("End", true, { unit: "sheet-end" }, "Go to the last cell of the grid", "Extend to the last cell of the grid"),
  plain("PageUp", false, { type: "page", direction: "up", extend: false }, "Move one page"),
  plain("PageDown", false, { type: "page", direction: "down", extend: false }, "Move one page"),
  plain("PageUp", true, { type: "page", direction: "up", extend: true }, "Extend the selection by one page"),
  plain("PageDown", true, { type: "page", direction: "down", extend: true }, "Extend the selection by one page"),
  plain(
    "Tab",
    false,
    { type: "advance", direction: "next-column" },
    "Next cell along the row (inside a range: cycle through it)",
  ),
  plain(
    "Tab",
    true,
    { type: "advance", direction: "previous-column" },
    "Previous cell along the row (inside a range: cycle back)",
  ),
  plain(
    "Enter",
    false,
    { type: "advance", direction: "next-row" },
    "Next cell down the column (inside a range: cycle through it)",
  ),
  plain("Enter", true, { type: "advance", direction: "previous-row" }, "Cell above (inside a range: cycle back)"),
  plain("F2", false, { type: "edit" }, "Edit the active cell"),
  chord("Enter", { type: "commit-all" }, "While editing: enter the value in every selected cell"),
  plain("Escape", false, { type: "cancel" }, "Cancel the edit"),
  plain("Delete", false, { type: "clear" }, "Clear the selected cells"),
  plain("Backspace", false, { type: "clear" }, "Clear the selected cells"),
  chord("a", { type: "select-all" }, "Select everything"),
  chord("c", { type: "copy" }, "Copy"),
  chord("x", { type: "cut" }, "Cut"),
  chord("v", { type: "paste" }, "Paste"),
  chord("z", { type: "undo" }, "Undo"),
  chord("y", { type: "redo" }, "Redo"),
  { key: "z", modifier: true, shift: true, command: { type: "redo" }, action: "Redo" },
  chord("d", { type: "fill", direction: "down" }, "Fill down from the top row of the selection"),
  chord("r", { type: "fill", direction: "right" }, "Fill right from the first column of the selection"),
  chord(" ", { type: "select-columns" }, "Select the whole columns"),
  plain(" ", true, { type: "select-rows" }, "Select the whole rows"),
];
