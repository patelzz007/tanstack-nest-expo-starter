"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// A header's resize handle (spec §5.4, §5.12). It sits on the column's inline end (an end-pinned column's inline
// start, the edge that moves) and is a focusable `separator` whose value is the width. A pointer drags it, mouse, pen
// or touch; the arrow keys move it by a step, Shift by a larger one, Home and End go to the narrowest and widest; Enter
// or a double-click fits the column to its content. Its direction is read where it is, so a right-to-left page works.

import {
  autoSizeGridColumns,
  type GridColumnBounds,
  gridResizeDirectionOf,
  gridResizeHandleId,
  gridResizeLeaves,
  resizeGridHeader,
  setGridColumnWidths,
} from "@repo/ui/internal/data-grid/features/column-sizing/column-sizing-actions";
import type { ColumnSizingLabels } from "@repo/ui/internal/data-grid/features/column-sizing/column-sizing-labels";
import {
  type GridResizeDirection,
  gridResizedWidths,
  gridResizeKeyAction,
  gridResizeSign,
  type GridResizeSteps,
} from "@repo/ui/internal/data-grid/features/column-sizing/column-sizing-math";
import { gridColumnLabel, hasTableFeature } from "@repo/ui/internal/data-grid/grid-columns";
import type { GridView } from "@repo/ui/internal/data-grid/grid-runtime";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid/grid-types";
import type { Header, RowData } from "@tanstack/react-table";
import { cn } from "cn";
import * as React from "react";

/** The props of `DataTableResizeHandle`. */
export interface DataTableResizeHandleProps<TData extends RowData> {
  readonly header: Header<GridTableFeatures, TData>;
  readonly view: GridView<TData>;
  readonly labels: ColumnSizingLabels;
  readonly bounds: GridColumnBounds;
  readonly steps: GridResizeSteps;
  /** The text direction to assume; read from the nearest `dir` attribute when omitted. */
  readonly direction?: GridResizeDirection;
}

/** The primary button of a mouse, the contact of a pen or a finger. */
const PRIMARY_BUTTON = 0;

/** A column header's resize handle. */
export function DataTableResizeHandle<TData extends RowData>(props: DataTableResizeHandleProps<TData>): React.JSX.Element {
  const { header, view, labels, bounds, steps, direction } = props;
  const { column } = header;
  const [dragging, setDragging] = React.useState(false);
  const stopDrag = React.useRef<(() => void) | null>(null);
  // A handle unmounted mid-drag (its column hidden, the grid gone) takes its document listeners with it.
  React.useEffect((): (() => void) => (): void => stopDrag.current?.(), []);

  const leaves = gridResizeLeaves(header, bounds);
  const width = Math.round(header.getSize());
  const min = Math.round(leaves.reduce((sum, leaf) => sum + leaf.minSize, 0));
  const max = Math.round(leaves.reduce((sum, leaf) => sum + leaf.maxSize, 0));
  // A column can be pinned only when the table registered pinning; without it the method does not exist.
  const pinnedToEnd = hasTableFeature(column.table, "columnPinningFeature") && column.getIsPinned() === "end";
  const signAt = (element: Element): 1 | -1 => gridResizeSign(direction ?? gridResizeDirectionOf(element), pinnedToEnd);

  /** Fits the header's columns to their content. */
  const autoSize = (element: Element): void => {
    autoSizeGridColumns(element.closest("table"), column.getLeafColumns(), bounds);
  };

  /** Starts a drag: the widths follow the pointer until it is released, cancelled or the window loses focus. */
  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>): void => {
    if (event.button !== PRIMARY_BUTTON) return;
    event.preventDefault();
    event.stopPropagation();
    stopDrag.current?.();
    const startX = event.clientX;
    const startLeaves = leaves;
    const sign = signAt(event.currentTarget);
    const { ownerDocument } = event.currentTarget;
    const ownerWindow = ownerDocument.defaultView;
    const onMove = (move: PointerEvent): void =>
      setGridColumnWidths(column.table, gridResizedWidths(startLeaves, (move.clientX - startX) * sign));
    const stop = (): void => {
      ownerDocument.removeEventListener("pointermove", onMove);
      ownerDocument.removeEventListener("pointerup", stop);
      ownerDocument.removeEventListener("pointercancel", stop);
      ownerWindow?.removeEventListener("blur", stop);
      stopDrag.current = null;
      setDragging(false);
    };
    ownerDocument.addEventListener("pointermove", onMove);
    ownerDocument.addEventListener("pointerup", stop);
    ownerDocument.addEventListener("pointercancel", stop);
    ownerWindow?.addEventListener("blur", stop);
    stopDrag.current = stop;
    setDragging(true);
  };

  /** Moves the edge with the arrows, goes to the bounds with Home and End, and auto-sizes with Enter. */
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    const action = gridResizeKeyAction(event.key, event.shiftKey, steps);
    if (action.kind === "none") return;
    event.preventDefault();
    event.stopPropagation();
    if (action.kind === "autoSize") {
      autoSize(event.currentTarget);
      return;
    }
    const delta =
      action.kind === "move"
        ? action.pixels * signAt(event.currentTarget)
        : action.kind === "min"
          ? Number.NEGATIVE_INFINITY
          : Number.POSITIVE_INFINITY;
    resizeGridHeader(header, delta, bounds);
  };

  return (
    <div
      role="separator"
      tabIndex={0}
      id={gridResizeHandleId(view.runtime.id, column.id)}
      aria-orientation="vertical"
      aria-label={labels.resizeHandle(gridColumnLabel(column))}
      aria-valuenow={width}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuetext={labels.width(width)}
      data-slot="data-table-resize-handle"
      data-resizing={dragging || undefined}
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
      onDoubleClick={(event: React.MouseEvent<HTMLDivElement>): void => autoSize(event.currentTarget)}
      className={cn(
        "absolute inset-y-0 z-[1] w-2 cursor-col-resize touch-none outline-none select-none focus-visible:outline-hidden",
        pinnedToEnd ? "start-0" : "end-0",
        // The line: thin at rest, the primary colour and full height while hovered, focused or dragged.
        "after:absolute after:inset-y-2 after:start-1/2 after:w-px after:bg-border motion-safe:after:transition-colors",
        "hover:after:inset-y-0 hover:after:bg-primary focus-visible:after:inset-y-0 focus-visible:after:w-0.5",
        "focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:after:bg-primary",
        dragging ? "after:inset-y-0 after:w-0.5 after:bg-primary" : "",
      )}
    />
  );
}
