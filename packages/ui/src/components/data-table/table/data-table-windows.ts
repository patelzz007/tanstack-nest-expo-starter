// The windows the virtualiser hands the head and the body (ADR-0048): which scrolling rows and columns to mount, and
// the space the others take. Without the virtualisation feature there are none and everything is mounted.

import type { GridTableFeatures } from "@repo/ui/internal/data-grid";
import type { Cell, Header, Row, RowData } from "@tanstack/react-table";

/** The scrolling rows to mount, the space the others take, and the measuring ref of each mounted row's group. */
export interface DataTableRowWindow<TData extends RowData> {
  readonly rows: readonly { readonly row: Row<GridTableFeatures, TData>; readonly index: number }[];
  readonly before: number;
  readonly after: number;
  /** Measures a mounted row with what its features add below it, for rows of different heights. */
  readonly measure: (node: HTMLTableSectionElement | null) => void;
}

/** A row's cells, by column block: pinned to the start, scrolling (only the window's), pinned to the end. */
export interface DataTableCellBlocks<TData extends RowData> {
  readonly start: readonly Cell<GridTableFeatures, TData>[];
  readonly center: readonly Cell<GridTableFeatures, TData>[];
  readonly end: readonly Cell<GridTableFeatures, TData>[];
}

/** A header in a window, spanning only its columns that are mounted. */
export interface DataTableWindowHeader<TData extends RowData> {
  readonly header: Header<GridTableFeatures, TData>;
  readonly colSpan: number;
}

/** One header row's headers, by column block. */
export interface DataTableHeaderBlocks<TData extends RowData> {
  readonly start: readonly DataTableWindowHeader<TData>[];
  readonly center: readonly DataTableWindowHeader<TData>[];
  readonly end: readonly DataTableWindowHeader<TData>[];
}

/** The scrolling columns to mount, in every row and header row, and the space the others take. */
export interface DataTableColumnWindow<TData extends RowData> {
  readonly cells: (row: Row<GridTableFeatures, TData>) => DataTableCellBlocks<TData>;
  readonly headers: (depth: number) => DataTableHeaderBlocks<TData>;
  readonly before: number;
  readonly after: number;
}
