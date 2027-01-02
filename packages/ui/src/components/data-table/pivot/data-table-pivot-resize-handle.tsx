"use client";

// A pivot column's resize handle (#51, round 2). It looks and works as a table header's (columns/
// data-table-resize-handle.tsx, whose strip and line it shares): a focusable `separator` on the header's inline end
// whose value is the width; a pointer drags it, the arrows move it by a step (Shift by a larger one), Home and End go
// to the narrowest and widest. A pivot's columns are its groups', not the table's, so there is no content to fit:
// Enter or a double-click puts the column back to its default width instead.

import type { GridColumnBounds } from "@repo/ui/internal/data-grid/features/column-sizing/column-sizing-actions";
import { gridResizeDirectionOf } from "@repo/ui/internal/data-grid/features/column-sizing/column-sizing-actions";
import type { ColumnSizingLabels } from "@repo/ui/internal/data-grid/features/column-sizing/column-sizing-labels";
import {
  clampGridColumnSize,
  gridResizeKeyAction,
  gridResizeSign,
  type GridResizeDirection,
  type GridResizeSteps,
} from "@repo/ui/internal/data-grid/features/column-sizing/column-sizing-math";
import { cn } from "@repo/ui/lib/utils";
import * as React from "react";

import { HANDLE_CLASS, LINE_CLASS } from "../columns/data-table-resize-handle";

/** The props of {@link DataTablePivotResizeHandle}. */
export interface DataTablePivotResizeHandleProps {
  /** The column's name, for the handle's. */
  readonly name: string;
  readonly width: number;
  readonly bounds: GridColumnBounds;
  readonly steps: GridResizeSteps;
  readonly labels: ColumnSizingLabels;
  /** The text direction to assume; read from the nearest `dir` attribute when omitted. */
  readonly direction?: GridResizeDirection | undefined;
  /** Sets the column's width, within its bounds. */
  readonly onResize: (width: number) => void;
  /** Puts the column back to its default width. */
  readonly onReset: () => void;
}

/** The primary button of a mouse, the contact of a pen or a finger. */
const PRIMARY_BUTTON = 0;

/** A pivot column header's resize handle. */
export function DataTablePivotResizeHandle(props: DataTablePivotResizeHandleProps): React.JSX.Element {
  const { name, width, bounds, steps, labels, direction, onResize, onReset } = props;
  const stopDrag = React.useRef<(() => void) | null>(null);
  // A handle unmounted mid-drag takes its document listeners with it.
  React.useEffect((): (() => void) => (): void => stopDrag.current?.(), []);
  const [dragging, setDragging] = React.useState(false);
  const shown = Math.round(width);

  /** +1 when the edge moves the way the pointer does, −1 in right-to-left text. */
  const signAt = (element: Element): 1 | -1 => gridResizeSign(direction ?? gridResizeDirectionOf(element), false);
  /** Sets the width, within the bounds. */
  const resize = (next: number): void => onResize(clampGridColumnSize(next, bounds));

  /** Starts a drag: the width follows the pointer until it is released, cancelled or the window loses focus. */
  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>): void => {
    if (event.button !== PRIMARY_BUTTON) return;
    event.preventDefault();
    event.stopPropagation();
    stopDrag.current?.();
    const startX = event.clientX;
    const startWidth = width;
    const sign = signAt(event.currentTarget);
    const { ownerDocument } = event.currentTarget;
    const ownerWindow = ownerDocument.defaultView;
    const onMove = (move: PointerEvent): void => resize(startWidth + (move.clientX - startX) * sign);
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

  /** Moves the edge with the arrows, goes to the bounds with Home and End, and resets with Enter. */
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    const action = gridResizeKeyAction(event.key, event.shiftKey, steps);
    if (action.kind === "none") return;
    event.preventDefault();
    event.stopPropagation();
    switch (action.kind) {
      case "autoSize":
        onReset();
        return;
      case "move":
        resize(width + action.pixels * signAt(event.currentTarget));
        return;
      case "min":
        resize(bounds.minSize);
        return;
      case "max":
        resize(bounds.maxSize);
        return;
    }
  };

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={labels.resizeHandle(name)}
      aria-valuenow={shown}
      aria-valuemin={bounds.minSize}
      aria-valuemax={bounds.maxSize}
      aria-valuetext={labels.width(shown)}
      data-slot="data-table-pivot-resize-handle"
      data-resizing={dragging || undefined}
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
      onDoubleClick={onReset}
      className={cn(HANDLE_CLASS, LINE_CLASS, "end-0 after:end-0")}
    />
  );
}
