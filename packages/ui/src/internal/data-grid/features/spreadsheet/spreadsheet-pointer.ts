// The pointer adapter: which cell, row header or column header an event happened on (from the data attributes the
// grid draws), how a click selects (Shift extends, Ctrl/Cmd adds a range), and how far a drag near the grid's edge
// scrolls it. The domain decides what the selection becomes.

import type { GridPlatform } from "@repo/ui-kit-logic";

/** What a pointer is over. */
export type SpreadsheetPointerTarget =
  | { readonly kind: "cell"; readonly rowIndex: number; readonly columnIndex: number }
  | { readonly kind: "row-header"; readonly rowIndex: number }
  | { readonly kind: "column-header"; readonly columnIndex: number }
  | { readonly kind: "corner" }
  | { readonly kind: "fill-handle" }
  | { readonly kind: "editor" };

/** A whole number from a data attribute. */
function indexOf(element: Element, name: string): number {
  return Number.parseInt(element.getAttribute(name) ?? "", 10);
}

/** What the event's target is part of, or `null` for anything else (a scrollbar, the empty area). */
export function spreadsheetPointerTarget(target: EventTarget | null): SpreadsheetPointerTarget | null {
  if (!(target instanceof Element)) {
    return null;
  }
  const part = target.closest("[data-spreadsheet-part]");
  switch (part?.getAttribute("data-spreadsheet-part")) {
    case "cell":
      return { kind: "cell", rowIndex: indexOf(part, "data-row-index"), columnIndex: indexOf(part, "data-column-index") };
    case "row-header":
      return { kind: "row-header", rowIndex: indexOf(part, "data-row-index") };
    case "column-header":
      return { kind: "column-header", columnIndex: indexOf(part, "data-column-index") };
    case "corner":
      return { kind: "corner" };
    case "fill-handle":
      return { kind: "fill-handle" };
    case "editor":
      return { kind: "editor" };
    default:
      return null;
  }
}

/** How a click selects: Shift extends the range, Ctrl (Cmd on macOS) adds one. */
export function spreadsheetSelectMode(
  event: { readonly shiftKey: boolean; readonly ctrlKey: boolean; readonly metaKey: boolean },
  platform: GridPlatform,
): "replace" | "extend" | "add" {
  if (event.shiftKey) {
    return "extend";
  }
  return (platform === "mac" ? event.metaKey : event.ctrlKey) ? "add" : "replace";
}

/** How near the edge a drag starts to scroll, and how far each move scrolls, in pixels. */
const EDGE = 24;
const STEP = 16;

/** How far a drag at `position` scrolls an axis from `start` to `end`: back near the start, on near the end. */
export function spreadsheetEdgeScroll(position: number, start: number, end: number): number {
  if (end - start <= EDGE * 2) {
    return 0;
  }
  if (position < start + EDGE) {
    return -STEP;
  }
  return position > end - EDGE ? STEP : 0;
}
