// How a cell of the DataTable is placed: its alignment, its density padding, and, when columns are pinned, the sticky
// offset and the edge shadow of the last pinned column on each side. Pure functions of TanStack's column API, so the
// header and the body place a column the same way.

import { type GridDensity, type GridTableFeatures, gridVisibleLeafColumns, hasTableFeature } from "@repo/ui/internal/data-grid";
import { cn } from "@repo/ui/lib/utils";
import type { Cell, Column, Header, RowData, Table } from "@tanstack/react-table";
import type * as React from "react";

// End-aligned columns hold numbers, money and dates, so their figures line up digit under digit (rule 35 §5.6).
const ALIGN_CLASS = { start: "text-start", center: "text-center", end: "text-end tabular-nums" } satisfies Record<string, string>;

/**
 * The scrolling box around the table: the card surface with one border, so a table reads as one surface on any page,
 * and the pinned cells and the sticky header (which paint the same surface) never show a seam.
 */
export const VIEWPORT_CLASS =
  "relative w-full overflow-auto rounded-lg border bg-(--data-table-surface) outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden";

/**
 * The toolbar's two groups. The start controls (search, filters, views) keep a readable row of their own, up to
 * 36rem, before the end controls (columns, density, export) share it; once they do not fit beside it, the end controls
 * wrap below and stay at the end, instead of squeezing the filters into a column of one control per line.
 */
export const TOOLBAR_CLASS = "flex flex-wrap items-center gap-2";
/** The toolbar's start group: a row of at least 36rem (or the whole width), growing into what is left. */
export const TOOLBAR_START_CLASS = "flex min-w-[min(100%,36rem)] flex-1 flex-wrap items-center gap-2";
/** The toolbar's end group: at the inline end, on the start group's row or wrapped below it. */
export const TOOLBAR_END_CLASS = "ms-auto flex flex-wrap items-center gap-2";

/**
 * A body row (a plain `tr`, not the kit's `TableRow`, whose open-toggle tint would light every expanded tree row): a
 * divider, a neutral hover and an accent wash when selected (both opaque, `styles/components.css`), a row whose menu
 * is open kept lit, and only colour transitions.
 */
export const BODY_ROW_CLASS = cn(
  "group/row border-b hover:bg-(--data-table-row-hover) has-data-popup-open:bg-(--data-table-row-hover)",
  "data-[state=selected]:bg-(--data-table-row-selected) data-[state=selected]:hover:bg-(--data-table-row-selected-hover)",
  "motion-safe:transition-colors motion-safe:duration-150 motion-reduce:transition-none",
  "forced-colors:data-[state=selected]:bg-[Highlight] forced-colors:data-[state=selected]:text-[HighlightText]",
);

/**
 * A header cell: the header's quiet tint, muted words in the medium weight, and a divider drawn by the cell itself, so
 * it stays under a sticky header (a collapsed table's borders scroll away with the body).
 */
export const HEAD_CELL_CLASS =
  "relative bg-(--data-table-head) font-medium text-muted-foreground after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-px after:bg-border";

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
  "shadow-[inset_-1px_0_0_var(--border),4px_0_6px_-4px_var(--shadow-key)] rtl:shadow-[inset_1px_0_0_var(--border),-4px_0_6px_-4px_var(--shadow-key)] forced-colors:border-e forced-colors:border-[CanvasText]";
const END_EDGE =
  "shadow-[inset_1px_0_0_var(--border),-4px_0_6px_-4px_var(--shadow-key)] rtl:shadow-[inset_-1px_0_0_var(--border),4px_0_6px_-4px_var(--shadow-key)] forced-colors:border-s forced-colors:border-[CanvasText]";

/**
 * A pinned body cell's own surface, which must be opaque over the cells scrolling beneath it, so it follows its row's
 * hover and selection itself (with the same colour transition).
 */
const PINNED_BODY_BACKGROUND = cn(
  "bg-(--data-table-surface) group-hover/row:bg-(--data-table-row-hover) group-has-data-popup-open/row:bg-(--data-table-row-hover)",
  "group-data-[state=selected]/row:bg-(--data-table-row-selected) group-data-[state=selected]/row:group-hover/row:bg-(--data-table-row-selected-hover)",
  "motion-safe:transition-colors motion-safe:duration-150 forced-colors:group-data-[state=selected]/row:bg-[Highlight]",
);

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
  const background = header ? "bg-(--data-table-head)" : PINNED_BODY_BACKGROUND;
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
 * Where a `hasBorder` table draws its column dividers: which column's line the frame or an end-pinned block already
 * draws, and the pinned edges, whose shadow carries a line of its own. `null` when the table has no column dividers.
 */
export interface GridColumnBorders {
  /** The last column before the end-pinned block, or the last column: the block's edge or the frame is its line. */
  readonly last: string | null;
  readonly edges: GridPinnedEdges | null;
}

/** The dividers of a `hasBorder` table; `edges` is `null` when the grid has no column pinning. */
export function columnBordersOf<TData extends RowData>(
  table: Table<GridTableFeatures, TData>,
  edges: GridPinnedEdges | null,
): GridColumnBorders {
  const leading =
    edges === null
      ? gridVisibleLeafColumns(table)
      : [...table.getStartVisibleLeafColumns(), ...table.getCenterVisibleLeafColumns()];
  return { last: leading.at(-1)?.id ?? null, edges };
}

/** The side of a cell its divider is on: the inline end, the inline start (an end-pinned column's), or none. */
export type GridColumnBorderSide = "start" | "end";

/**
 * The side of `header`'s divider, or `null` for none. A column divides at its inline end; an end-pinned column at its
 * inline start, where its resize handle is, so the last column of the table draws no line over the frame. A pinned
 * block's edge draws none, because its shadow already carries one, and the column before the end block draws none,
 * because the block's first column does. A group header takes its leaves' outer sides, so its line spans them.
 */
export function columnBorderSideOf<TData extends RowData>(
  header: Header<GridTableFeatures, TData>,
  borders: GridColumnBorders | null,
): GridColumnBorderSide | null {
  if (borders === null) return null;
  const { edges } = borders;
  const { id } = header.column;
  if (edges !== null && (id === edges.start || id === edges.end)) return null;
  const leaves = header
    .getLeafHeaders()
    .filter((leaf: Header<GridTableFeatures, TData>): boolean => leaf.subHeaders.length === 0);
  if (edges !== null && leaves.at(0)?.column.getIsPinned() === "end") return "start";
  return leaves.at(-1)?.column.id === borders.last ? null : "end";
}

/** The side of a body cell's divider, or `null` for none: its column's, as {@link columnBorderSideOf} places it. */
export function cellBorderSideOf<TData extends RowData>(
  cell: Cell<GridTableFeatures, TData>,
  borders: GridColumnBorders | null,
): GridColumnBorderSide | null {
  if (borders === null) return null;
  const { edges } = borders;
  const { id } = cell.column;
  if (edges !== null && (id === edges.start || id === edges.end)) return null;
  if (edges !== null && cell.column.getIsPinned() === "end") return "start";
  return id === borders.last ? null : "end";
}

/**
 * A column divider: an inset line in `--data-table-column-border`, so it moves with a sticky cell (a collapsed table's
 * borders stay behind), mirrored right to left.
 */
const COLUMN_LINE_CLASS = {
  end: "shadow-[inset_-1px_0_0_var(--data-table-column-border)] rtl:shadow-[inset_1px_0_0_var(--data-table-column-border)]",
  start: "shadow-[inset_1px_0_0_var(--data-table-column-border)] rtl:shadow-[inset_-1px_0_0_var(--data-table-column-border)]",
} satisfies Record<GridColumnBorderSide, string>;

/** Forced colours drop shadows, so a cell that scrolls with the table divides with a `CanvasText` border instead. */
const FORCED_BORDER_CLASS = {
  end: "forced-colors:border-e forced-colors:border-[CanvasText]",
  start: "forced-colors:border-s forced-colors:border-[CanvasText]",
} satisfies Record<GridColumnBorderSide, string>;

/**
 * A positioned cell (a header, whose head may stick, or a pinned cell) divides under forced colours with a line of its
 * own in `CanvasText`, a system colour the browser keeps, so the line moves with it as a border would not. It sits over
 * the resize handle, whose own line forced colours turn to the canvas.
 */
const FORCED_LINE_CLASS = {
  end: "forced-colors:before:pointer-events-none forced-colors:before:absolute forced-colors:before:z-[2] forced-colors:before:inset-y-0 forced-colors:before:end-0 forced-colors:before:w-px forced-colors:before:bg-[CanvasText]",
  start:
    "forced-colors:before:pointer-events-none forced-colors:before:absolute forced-colors:before:z-[2] forced-colors:before:inset-y-0 forced-colors:before:start-0 forced-colors:before:w-px forced-colors:before:bg-[CanvasText]",
} satisfies Record<GridColumnBorderSide, string>;

/**
 * A header's resize handle moved so its line lies on the divider: the handle's line is at its middle, so half the
 * handle, less the divider's pixel, past the cell's end (before an end-pinned cell's start), mirrored right to left.
 * The handle's own line then reads as the divider lit while it is hovered, focused or dragged.
 */
const HANDLE_ON_BORDER_CLASS = {
  end: "**:data-[slot=data-table-resize-handle]:translate-x-[calc(50%_-_1px)] rtl:**:data-[slot=data-table-resize-handle]:-translate-x-[calc(50%_-_1px)]",
  start: "**:data-[slot=data-table-resize-handle]:-translate-x-1/2 rtl:**:data-[slot=data-table-resize-handle]:translate-x-1/2",
} satisfies Record<GridColumnBorderSide, string>;

/**
 * The forced-colours line of a pinned edge in a bordered table. The edge's own border (`START_EDGE`, `END_EDGE`)
 * stays where its column would be when the table scrolls, so it gives way to a line that moves with the cell.
 */
export function pinnedEdgeBorderClassOf(columnId: string, borders: GridColumnBorders | null): string {
  if (columnId === borders?.edges?.start) return `forced-colors:border-e-0 ${FORCED_LINE_CLASS.end}`;
  return columnId === borders?.edges?.end ? `forced-colors:border-s-0 ${FORCED_LINE_CLASS.start}` : "";
}

/** The divider class of a body cell on `side`, `pinned` when it sticks; none for `null`. */
export function columnBorderClassOf(side: GridColumnBorderSide | null, pinned: boolean): string {
  if (side === null) return "";
  return `${COLUMN_LINE_CLASS[side]} ${pinned ? FORCED_LINE_CLASS[side] : FORCED_BORDER_CLASS[side]}`;
}

/**
 * The divider class of `header`'s cell, with its resize handle laid on its line: the divider's, or the line a pinned
 * edge's shadow draws (at the start block's end, the end block's start). None without dividers.
 */
export function headBorderClassOf<TData extends RowData>(
  header: Header<GridTableFeatures, TData>,
  borders: GridColumnBorders | null,
): string {
  const side = columnBorderSideOf(header, borders);
  if (side !== null) return `${COLUMN_LINE_CLASS[side]} ${FORCED_LINE_CLASS[side]} ${HANDLE_ON_BORDER_CLASS[side]}`;
  const { id } = header.column;
  const edge = pinnedEdgeBorderClassOf(id, borders);
  if (id === borders?.edges?.start) return `${edge} ${HANDLE_ON_BORDER_CLASS.end}`;
  return id === borders?.edges?.end ? `${edge} ${HANDLE_ON_BORDER_CLASS.start}` : "";
}

/**
 * The column dividers of a table with no pinning or windowing (the analytics view's grouped table), set once on the
 * `table`: every cell but the last of its row divides at its inline end, so a group header's line spans its leaves.
 */
export const TABLE_COLUMN_BORDER_CLASS = cn(
  "[&_:is(th,td):not(:last-child)]:shadow-[inset_-1px_0_0_var(--data-table-column-border)]",
  "rtl:[&_:is(th,td):not(:last-child)]:shadow-[inset_1px_0_0_var(--data-table-column-border)]",
  "forced-colors:[&_:is(th,td):not(:last-child)]:border-e forced-colors:[&_:is(th,td):not(:last-child)]:border-[CanvasText]",
);

/** The divider class of a pivot cell, which divides at its inline start (the row headers' column needs none). */
export const PIVOT_COLUMN_BORDER_CLASS = `${COLUMN_LINE_CLASS.start} ${FORCED_BORDER_CLASS.start}`;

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
