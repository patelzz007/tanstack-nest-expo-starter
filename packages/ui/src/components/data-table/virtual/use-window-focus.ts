"use client";

// Focus that survives the window (ADR-0048). When the virtualiser unmounts the row that held focus, the browser drops
// focus to the page; once that row is mounted again (scrolled back, or revealed by the keyboard), focus returns to the
// same cell, so a keyboard user never loses their place.

import * as React from "react";

/** The cell that last held focus inside the table. */
interface FocusedCell {
  readonly rowId: string;
  readonly columnId: string;
  readonly element: HTMLElement;
}

/** The element to focus in a cell again: the cell itself when focusable, else its first focusable control. */
export function focusTargetIn(cell: HTMLElement): HTMLElement | null {
  if (cell.tabIndex >= 0 || cell.hasAttribute("tabindex")) return cell;
  return cell.querySelector<HTMLElement>("button, a[href], input, select, textarea, [tabindex]:not([tabindex='-1'])");
}

/** Escapes a value for a quoted attribute selector. */
export function attributeValue(value: string): string {
  return value.replaceAll("\\", "\\\\").replaceAll('"', '\\"');
}

/** Keeps track of the focused cell in `viewport` and gives focus back to it after the window brings it back. */
export function useWindowFocus(viewport: React.RefObject<HTMLDivElement | null>): {
  readonly onFocusCapture: (event: React.FocusEvent<HTMLDivElement>) => void;
} {
  const focused = React.useRef<FocusedCell | null>(null);

  React.useLayoutEffect((): void => {
    const last = focused.current;
    const root = viewport.current;
    if (last === null || root === null || last.element.isConnected) return;
    const active = root.ownerDocument.activeElement;
    if (active !== null && active !== root.ownerDocument.body) return;
    const cell = root.querySelector<HTMLElement>(
      `[data-row-id="${attributeValue(last.rowId)}"] [data-column-id="${attributeValue(last.columnId)}"]`,
    );
    const target = cell === null ? null : focusTargetIn(cell);
    if (target === null) return;
    target.focus({ preventScroll: true });
  });

  return {
    onFocusCapture: (event: React.FocusEvent<HTMLDivElement>): void => {
      const element = event.target;
      const rowId = element.closest("[data-row-id]")?.getAttribute("data-row-id");
      const columnId = element.closest("[data-column-id]")?.getAttribute("data-column-id");
      focused.current =
        rowId === null || rowId === undefined || columnId === null || columnId === undefined
          ? null
          : { rowId, columnId, element };
    },
  };
}
