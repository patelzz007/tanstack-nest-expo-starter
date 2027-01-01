// Where focus goes around an edit (spec §5.7). The editor's keys are read through the grid's one key map: Enter commits
// and moves down, Tab commits and moves to the next cell (the shifted keys go back), Escape cancels. Focus then
// returns to the cell, and a move is handed to the grid's roving focus as the arrow key it stands for, so it reaches a
// row or column a window has not mounted yet exactly as an arrow would, and follows the reading direction.

import { gridEditorKeyAction, type GridEditMove, resolveGridKey } from "@repo/ui-kit-logic";
import type { DataTableEditSurface } from "@repo/ui/components/data-table-cells/editors/cell-editor-types";
import { webGridPlatform } from "@repo/ui/internal/data-grid/adapters/platform/web-grid-platform";
import type * as React from "react";

/** The arrow a move stands for, in a left-to-right and a right-to-left table. */
const ARROWS = {
  down: { ltr: "ArrowDown", rtl: "ArrowDown" },
  up: { ltr: "ArrowUp", rtl: "ArrowUp" },
  next: { ltr: "ArrowRight", rtl: "ArrowLeft" },
  previous: { ltr: "ArrowLeft", rtl: "ArrowRight" },
} satisfies Record<GridEditMove, { readonly ltr: string; readonly rtl: string }>;

/** Whether the page around `element` reads right to left. */
function isRtl(element: Element): boolean {
  return element.closest("[dir]")?.getAttribute("dir") === "rtl";
}

/** Puts focus back on the table cell `inside` sits in, then moves it as `move` says, when it says. */
export function focusCellAfterEdit(inside: Element | null, move: GridEditMove | null): void {
  const cell = inside?.closest<HTMLElement>("td[aria-colindex]") ?? null;
  if (cell === null) return;
  cell.focus({ preventScroll: true });
  if (move === null) return;
  const key = ARROWS[move][isRtl(cell) ? "rtl" : "ltr"];
  cell.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
}

/**
 * The key handler of a text editor: Enter and Tab commit with their move, Escape cancels, every other key is the
 * box's. A card has no cells to move to, so a commit there stays put, and Tab leaves the box as it would anywhere.
 */
export function editorKeyHandler(
  surface: DataTableEditSurface,
  commit: (move: GridEditMove | null) => void,
  cancel: () => void,
): (event: React.KeyboardEvent<HTMLElement>) => void {
  return (event: React.KeyboardEvent<HTMLElement>): void => {
    // A key that picks a word in an input method is the method's.
    if (event.nativeEvent.isComposing) return;
    const action = gridEditorKeyAction(resolveGridKey(event, { platform: webGridPlatform.platform(), direction: "ltr" }));
    if (action === null) return;
    if (action.kind === "cancel") {
      event.preventDefault();
      event.stopPropagation();
      cancel();
      return;
    }
    if (surface === "card") {
      if (event.key === "Tab") return;
      event.preventDefault();
      commit(null);
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    commit(action.move);
  };
}
