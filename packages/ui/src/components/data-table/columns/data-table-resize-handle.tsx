"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// A header's resize handle (spec §5.4, §5.12). It sits on the column's inline end (an end-pinned column's inline
// start, the edge that moves) and is a focusable `separator` whose value is the width. A pointer drags it, mouse, pen
// or touch; the arrow keys move it by a step, Shift by a larger one, Home and End go to the narrowest and widest; Enter
// or a double-click fits the column to its content. Its direction is read where it is, so a right-to-left page works.
//
// How it shows itself (rule 51: a control must look like one). The hit area is 12 pixels inside the column's edge,
// and its line is drawn on the edge itself, so it lines up with a divider between the columns. With a fine pointer the
// line rests hidden and every resizable edge shows a thin line while the pointer is over the header row; on touch,
// where nothing hovers, the thin line always shows. Hovered, focused or dragged, the line turns strong. While a drag
// lasts, a guide runs down the visible rows and a readout beside the edge says the width.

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
import type { GridWidthEditorStore } from "@repo/ui/internal/data-grid/features/column-sizing/column-width-editor";
import { gridColumnLabel, hasTableFeature } from "@repo/ui/internal/data-grid/grid-columns";
import type { GridView } from "@repo/ui/internal/data-grid/grid-runtime";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid/grid-types";
import type { Header, RowData } from "@tanstack/react-table";
import { cn } from "cn";
import * as React from "react";

import { DataTableSetWidthPopover } from "./data-table-set-width-popover";

/** The props of `DataTableResizeHandle`. */
export interface DataTableResizeHandleProps<TData extends RowData> {
  readonly header: Header<GridTableFeatures, TData>;
  readonly view: GridView<TData>;
  readonly labels: ColumnSizingLabels;
  readonly bounds: GridColumnBounds;
  readonly steps: GridResizeSteps;
  /** The text direction to assume; read from the nearest `dir` attribute when omitted. */
  readonly direction?: GridResizeDirection;
  /** Where the column menu's "Set width…" opens this column's width field. */
  readonly widthEditor: GridWidthEditorStore;
}

/** The primary button of a mouse, the contact of a pen or a finger. */
const PRIMARY_BUTTON = 0;

/** The handle: a 12-pixel strip down the header's edge, above the header's own parts. */
export const HANDLE_CLASS =
  "absolute inset-y-0 z-[1] w-3 cursor-col-resize touch-none outline-none select-none focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-ring/50";

/**
 * The handle's line, drawn on the column's edge. A fine pointer sees it only while over the header row (`thead:hover`
 * outranks the `pointer-fine` rule); touch always sees it. Hovered, focused or dragged, it is wider and strong.
 */
export const LINE_CLASS = cn(
  "after:pointer-events-none after:absolute after:inset-y-0 after:w-px after:bg-(--data-table-resize-line)",
  "pointer-fine:after:opacity-0 [thead:hover_&]:after:opacity-100",
  "motion-safe:after:transition-[opacity,background-color] motion-safe:after:duration-150",
  "hover:after:w-0.5 hover:after:bg-(--data-table-resize-active) hover:after:opacity-100",
  "focus-visible:after:w-0.5 focus-visible:after:bg-(--data-table-resize-active) focus-visible:after:opacity-100",
  "data-resizing:after:w-0.5 data-resizing:after:bg-(--data-table-resize-active) data-resizing:after:opacity-100",
  "forced-colors:after:bg-[CanvasText] forced-colors:data-resizing:after:bg-[Highlight]",
);

/** The guide that runs down the visible rows while a drag lasts. */
const GUIDE_CLASS = "pointer-events-none absolute top-0 w-0.5 bg-(--data-table-resize-active) forced-colors:bg-[Highlight]";

/** The width readout beside the edge while a drag lasts, inside the column, so the last column's stays in view. */
const READOUT_CLASS =
  "pointer-events-none absolute top-full mt-1 rounded-md bg-foreground px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-background tabular-nums shadow-sm forced-colors:border forced-colors:border-[CanvasText]";

/** How far the guide reaches: from the handle's top to the bottom of the table's visible area. */
function guideHeightOf(handle: HTMLElement): number {
  const viewport = handle.closest<HTMLElement>('[data-slot="data-table-viewport"]');
  if (viewport === null) return 0;
  const bottom = viewport.getBoundingClientRect().top + viewport.clientHeight;
  return Math.max(0, Math.round(bottom - handle.getBoundingClientRect().top));
}

/** A column header's resize handle. */
export function DataTableResizeHandle<TData extends RowData>(props: DataTableResizeHandleProps<TData>): React.JSX.Element {
  const { header, view, labels, bounds, steps, direction, widthEditor } = props;
  const { column } = header;
  const gridId = view.runtime.id;
  const handleRef = React.useRef<HTMLDivElement | null>(null);
  // The width field opens beside this header when the column menu asks for it; never on the server.
  const editing = React.useSyncExternalStore(
    widthEditor.subscribe,
    (): boolean => widthEditor.openColumn(gridId) === column.id,
    (): boolean => false,
  );
  // The guide's height while a drag lasts; `null` when no drag is under way.
  const [guide, setGuide] = React.useState<number | null>(null);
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
  // The edge that moves: the inline end, or an end-pinned column's inline start.
  const edge = pinnedToEnd ? "start-0" : "end-0";

  /** Fits the header's columns to their content. */
  const autoSize = (element: Element): void => {
    autoSizeGridColumns(element.closest("table"), column.getLeafColumns(), bounds);
  };

  /**
   * Starts a drag: the widths follow the pointer until it is released, cancelled or the window loses focus. The page
   * keeps the resize cursor meanwhile, so it does not flicker as the pointer outruns the strip.
   */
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
    const { body } = ownerDocument;
    const cursor = body.style.cursor;
    const onMove = (move: PointerEvent): void =>
      setGridColumnWidths(column.table, gridResizedWidths(startLeaves, (move.clientX - startX) * sign));
    const stop = (): void => {
      ownerDocument.removeEventListener("pointermove", onMove);
      ownerDocument.removeEventListener("pointerup", stop);
      ownerDocument.removeEventListener("pointercancel", stop);
      ownerWindow?.removeEventListener("blur", stop);
      body.style.cursor = cursor;
      stopDrag.current = null;
      setGuide(null);
    };
    ownerDocument.addEventListener("pointermove", onMove);
    ownerDocument.addEventListener("pointerup", stop);
    ownerDocument.addEventListener("pointercancel", stop);
    ownerWindow?.addEventListener("blur", stop);
    body.style.cursor = "col-resize";
    stopDrag.current = stop;
    setGuide(guideHeightOf(event.currentTarget));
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
    <>
      <div
        ref={handleRef}
        role="separator"
        tabIndex={0}
        id={gridResizeHandleId(gridId, column.id)}
        aria-orientation="vertical"
        aria-label={labels.resizeHandle(gridColumnLabel(column))}
        aria-valuenow={width}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuetext={labels.width(width)}
        data-slot="data-table-resize-handle"
        // The edge stays strong while its width field is open, so the reader sees which edge the field moves.
        data-resizing={guide !== null || editing || undefined}
        onPointerDown={onPointerDown}
        onKeyDown={onKeyDown}
        onDoubleClick={(event: React.MouseEvent<HTMLDivElement>): void => autoSize(event.currentTarget)}
        className={cn(HANDLE_CLASS, LINE_CLASS, edge, pinnedToEnd ? "after:start-0" : "after:end-0")}
      >
        {guide === null ? null : (
          <>
            <span
              aria-hidden="true"
              data-slot="data-table-resize-guide"
              className={cn(GUIDE_CLASS, edge)}
              style={{ height: guide }}
            />
            <span aria-hidden="true" data-slot="data-table-resize-readout" className={cn(READOUT_CLASS, edge)}>
              {labels.readout(width)}
            </span>
          </>
        )}
      </div>
      {/* A sibling, not a child: the field's keys and clicks must not reach the handle through React's tree. */}
      {editing ? (
        <DataTableSetWidthPopover
          column={column}
          view={view}
          labels={labels}
          bounds={bounds}
          steps={steps}
          align={pinnedToEnd ? "start" : "end"}
          anchor={handleRef}
          onClose={(): void => widthEditor.close(gridId)}
        />
      ) : null}
    </>
  );
}
