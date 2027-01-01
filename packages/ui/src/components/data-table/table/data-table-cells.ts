// How a cell of the DataTable is placed: its alignment, its density padding, and, when columns are pinned, the sticky
// offset and the edge shadow of the last pinned column on each side. Pure functions of TanStack's column API, so the
// header and the body place a column the same way.

import { type GridDensity, type GridTableFeatures, hasTableFeature } from "@repo/ui/internal/data-grid";
import type { Column, Header, RowData, Table } from "@tanstack/react-table";
import type * as React from "react";

const ALIGN_CLASS = { start: "text-start", center: "text-center", end: "text-end" } satisfies Record<string, string>;

/** The text alignment class of a column. */
export function alignClassOf(align: "start" | "center" | "end" | undefined): string {
  return ALIGN_CLASS[align ?? "start"];
}

/**
 * The focus ring of a cell, which only shows when keyboard navigation makes cells focusable. It is drawn inside the
 * cell, so a sticky or pinned neighbour never hides it.
 */
export const CELL_FOCUS_CLASS = "outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";

const DENSITY_CELL_CLASS = {
  compact: "px-2 py-1",
  default: "px-2 py-2",
  spacious: "px-3 py-3.5",
} satisfies Record<GridDensity, string>;

/** The padding of a body cell at a density. */
export function densityCellClassOf(density: GridDensity): string {
  return DENSITY_CELL_CLASS[density];
}

const DENSITY_HEAD_CLASS = { compact: "h-8", default: "h-10", spacious: "h-12" } satisfies Record<GridDensity, string>;

/** The height of a header row at a density. */
export function densityHeadClassOf(density: GridDensity): string {
  return DENSITY_HEAD_CLASS[density];
}

/** Where a column is placed: its sticky side and offset when pinned, and whether it is the edge of its pinned block. */
export interface GridCellPlacement {
  readonly style: React.CSSProperties;
  readonly className: string;
  readonly pinned: "start" | "end" | null;
}

const UNPINNED: GridCellPlacement = { style: {}, className: "", pinned: null };

/** The ids of the columns at the inner edge of each pinned block, which cast the shadow over the scrolling ones. */
export interface GridPinnedEdges {
  readonly start: string | null;
  readonly end: string | null;
}

/** The inner edges of the table's pinned blocks: the last start-pinned and the first end-pinned visible column. */
export function pinnedEdgesOf<TData extends RowData>(table: Table<GridTableFeatures, TData>): GridPinnedEdges {
  return {
    start: table.getStartVisibleLeafColumns().at(-1)?.id ?? null,
    end: table.getEndVisibleLeafColumns().at(0)?.id ?? null,
  };
}

const START_EDGE =
  "shadow-[inset_-1px_0_0_var(--border),4px_0_6px_-4px_rgb(0_0_0/0.15)] rtl:shadow-[inset_1px_0_0_var(--border),-4px_0_6px_-4px_rgb(0_0_0/0.15)] forced-colors:border-e forced-colors:border-[CanvasText]";
const END_EDGE =
  "shadow-[inset_1px_0_0_var(--border),-4px_0_6px_-4px_rgb(0_0_0/0.15)] rtl:shadow-[inset_-1px_0_0_var(--border),4px_0_6px_-4px_rgb(0_0_0/0.15)] forced-colors:border-s forced-colors:border-[CanvasText]";

/**
 * The placement of a column's cells. A pinned column sticks to its logical side (`inset-inline-start` or `-end`, so
 * right-to-left needs nothing more), sits above the scrolling cells on an opaque background, and the column at the
 * inner edge of its block casts a shadow over them. `edges` is `null` when the grid has no column pinning.
 */
export function placementOf<TData extends RowData>(
  column: Column<GridTableFeatures, TData>,
  edges: GridPinnedEdges | null,
  header: boolean,
): GridCellPlacement {
  if (edges === null) return UNPINNED;
  const side = column.getIsPinned();
  if (side === false) return UNPINNED;
  const background = header
    ? "bg-background"
    : "bg-background group-data-[state=selected]/row:bg-muted forced-colors:group-data-[state=selected]/row:bg-[Highlight]";
  const zIndex = header ? 3 : 1;
  if (side === "start") {
    return {
      style: { position: "sticky", insetInlineStart: column.getStart("start"), zIndex },
      className: edges.start === column.id ? `${background} ${START_EDGE}` : background,
      pinned: "start",
    };
  }
  return {
    style: { position: "sticky", insetInlineEnd: column.getAfter("end"), zIndex },
    className: edges.end === column.id ? `${background} ${END_EDGE}` : background,
    pinned: "end",
  };
}

/**
 * A column's width when the grid sizes its columns (the column-sizing feature): fixed at its size, so the table's
 * fixed layout keeps it; nothing otherwise, and the browser sizes the column to its content.
 */
export function sizeStyleOf<TData extends RowData>(column: Column<GridTableFeatures, TData>): React.CSSProperties {
  if (!hasTableFeature(column.table, "columnSizingFeature")) return {};
  const width = column.getSize();
  return { width, minWidth: width, maxWidth: width };
}

/** A header's width when the grid sizes its columns: a group header spans its columns' sizes. */
export function headerSizeStyleOf<TData extends RowData>(header: Header<GridTableFeatures, TData>): React.CSSProperties {
  if (!hasTableFeature(header.column.table, "columnSizingFeature")) return {};
  const width = header.getSize();
  return { width, minWidth: width, maxWidth: width };
}
