// The column-sizing feature's arithmetic (spec §5.4, Phase 2.1), kept free of React, TanStack's table and the DOM so
// it can be tested on its own. It follows the table engine's resize maths (`table-engine-table-resize.tsx`): a header's
// leaves grow or shrink together by one ratio, so a group keeps its proportions; the ratio is bounded so no leaf leaves
// its `minSize`/`maxSize` and none reaches zero; and widths keep two decimals. The engine's clamp and constants are
// imported, not copied.

import { clampTableEngineColumnSize } from "@repo/ui/internal/table-engine/table-engine";
import { RESIZE_MIN_DELTA_RATIO, SIZE_ROUNDING_FACTOR } from "@repo/ui/internal/table-engine/table-engine-table-layout";

/** One leaf column under a resized header: its width as the resize starts and its bounds. */
export interface GridResizeLeaf {
  readonly id: string;
  readonly size: number;
  readonly minSize: number;
  readonly maxSize: number;
}

/** Which way the inline axis runs where the handle is. */
export type GridResizeDirection = "ltr" | "rtl";

/** A width held inside a column's bounds. */
export function clampGridColumnSize(size: number, bounds: { readonly minSize: number; readonly maxSize: number }): number {
  return clampTableEngineColumnSize(size, bounds);
}

/** The smallest and largest ratio the leaves may grow by together, so each stays inside its own bounds. */
export function gridResizeRatioBounds(leaves: readonly GridResizeLeaf[]): { readonly min: number; readonly max: number } {
  return leaves.reduce<{ readonly min: number; readonly max: number }>(
    (bounds, leaf) =>
      leaf.size > 0
        ? {
            min: Math.max(bounds.min, leaf.minSize / leaf.size - 1),
            max: Math.min(bounds.max, leaf.maxSize / leaf.size - 1),
          }
        : bounds,
    { min: RESIZE_MIN_DELTA_RATIO, max: Number.POSITIVE_INFINITY },
  );
}

/** A width rounded to the two decimals committed widths keep. */
function rounded(width: number): number {
  return Math.round(width * SIZE_ROUNDING_FACTOR) / SIZE_ROUNDING_FACTOR;
}

/**
 * Each leaf's width after the header's edge moved by `delta` pixels (positive grows the header). The leaves share the
 * change by their widths, and the shared ratio is bounded by every leaf's bounds, so a group never distorts. An
 * infinite `delta` takes the header to its smallest or largest width.
 */
export function gridResizedWidths(leaves: readonly GridResizeLeaf[], delta: number): ReadonlyMap<string, number> {
  const total = leaves.reduce((sum: number, leaf: GridResizeLeaf): number => sum + leaf.size, 0);
  const bounds = gridResizeRatioBounds(leaves);
  const wanted = total > 0 ? delta / total : 0;
  const ratio = Math.min(Math.max(wanted, bounds.min), bounds.max);
  return new Map(
    leaves.map((leaf: GridResizeLeaf): readonly [string, number] => [
      leaf.id,
      rounded(clampGridColumnSize(leaf.size * (1 + ratio), leaf)),
    ]),
  );
}

/**
 * The sign that turns a pointer's or an arrow key's horizontal movement into growth. The handle sits on the column's
 * inline end, so in right-to-left text moving left grows it; an end-pinned column's handle sits on its inline start,
 * which mirrors it once more (as in the table engine's `isMirroredResize`).
 */
export function gridResizeSign(direction: GridResizeDirection, pinnedToEnd: boolean): 1 | -1 {
  return (direction === "rtl") === pinnedToEnd ? 1 : -1;
}

/** What one key does to a focused resize handle: a horizontal movement, the bounds, auto-size, or nothing. */
export type GridResizeKeyAction =
  | { readonly kind: "move"; readonly pixels: number }
  | { readonly kind: "min" }
  | { readonly kind: "max" }
  | { readonly kind: "autoSize" }
  | { readonly kind: "none" };

/** How far the arrow keys move a handle. */
export interface GridResizeSteps {
  readonly step: number;
  readonly largeStep: number;
}

/** The action of a key on a resize handle: arrows move it (Shift for the large step), Home and End go to the bounds. */
export function gridResizeKeyAction(key: string, shiftKey: boolean, steps: GridResizeSteps): GridResizeKeyAction {
  const step = shiftKey ? steps.largeStep : steps.step;
  if (key === "ArrowRight") return { kind: "move", pixels: step };
  if (key === "ArrowLeft") return { kind: "move", pixels: -step };
  if (key === "Home") return { kind: "min" };
  if (key === "End") return { kind: "max" };
  if (key === "Enter") return { kind: "autoSize" };
  return { kind: "none" };
}
