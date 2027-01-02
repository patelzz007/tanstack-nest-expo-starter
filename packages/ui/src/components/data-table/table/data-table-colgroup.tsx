"use client";
"use no memo";
// ADR-0037: this module reads TanStack's builder methods during render, so the React Compiler must not cache them.

// The table's columns as `<col>` elements, when the grid sizes them or windows them. A fixed table layout takes its
// column widths from here, so a header cut by the column window, or a spacer standing in for the unmounted columns,
// never changes a column's width. A table narrower than its box gives the spare width to its resizable columns only,
// so a checkbox or an actions column keeps its size.

import type { GridTableFeatures, GridView } from "@repo/ui/internal/data-grid";
import { gridVisibleLeafColumns, hasTableFeature } from "@repo/ui/internal/data-grid";
import type { Column, Header, RowData, Table } from "@tanstack/react-table";
import type * as React from "react";

import type { DataTableColumnWindow, DataTableWindowHeader } from "./data-table-windows";
import { type SpareWidthColumn, useSpareWidth, widthsWithSpare } from "./spare-width";

/** The props of `DataTableColGroup`. */
export interface DataTableColGroupProps<TData extends RowData> {
  readonly view: GridView<TData>;
  readonly columnWindow: DataTableColumnWindow<TData> | undefined;
  /** The box the table scrolls in: the width it leaves over goes to the resizable columns. */
  readonly viewport?: React.RefObject<HTMLDivElement | null>;
}

/**
 * The visible leaf columns in the order the header and the cells show them: with column pinning, the start-pinned
 * block, then the scrolling columns, then the end-pinned block, so each `<col>` gives its own column's width.
 */
export function displayedLeafColumns<TData extends RowData>(
  table: Table<GridTableFeatures, TData>,
): readonly Column<GridTableFeatures, TData>[] {
  if (!hasTableFeature(table, "columnPinningFeature")) return gridVisibleLeafColumns(table);
  return [...table.getStartVisibleLeafColumns(), ...table.getCenterVisibleLeafColumns(), ...table.getEndVisibleLeafColumns()];
}

/** One `<col>` per mounted column, with the spacers' widths; nothing when the browser sizes the columns. */
export function DataTableColGroup<TData extends RowData>({
  view,
  columnWindow,
  viewport,
}: DataTableColGroupProps<TData>): React.JSX.Element | null {
  const { table } = view;
  const sized = hasTableFeature(table, "columnSizingFeature");
  // A column window's spacers stand for columns at their sizes, so a windowed table shares out no spare width.
  const spare = useSpareWidth(viewport, sized ? table.getTotalSize() : 0);
  if (!sized) return null;
  /** A `<col>` at a width. */
  const colAt = (column: Column<GridTableFeatures, TData>, width: number): React.JSX.Element => (
    <col key={column.id} data-column-id={column.id} style={{ width }} />
  );
  /** A `<col>` at a column's size. */
  const colOf = (column: Column<GridTableFeatures, TData>): React.JSX.Element => colAt(column, column.getSize());
  // Without resizing, no column is flexible: each keeps its size.
  const resizable = hasTableFeature(table, "columnResizingFeature");
  if (columnWindow === undefined) {
    const columns = displayedLeafColumns(table);
    const widths = widthsWithSpare(
      columns.map(
        (column: Column<GridTableFeatures, TData>): SpareWidthColumn & { readonly column: Column<GridTableFeatures, TData> } => ({
          column,
          size: column.getSize(),
          flexible: resizable && column.getCanResize(),
        }),
      ),
      spare,
    );
    return <colgroup>{widths.map(({ column, width }): React.JSX.Element => colAt(column, width))}</colgroup>;
  }
  const leaves = columnWindow.headers(table.getHeaderGroups().length - 1);
  /** The columns of one block of leaf headers. */
  const colsOf = (headers: readonly DataTableWindowHeader<TData>[]): readonly React.JSX.Element[] =>
    headers.map(({ header }: { readonly header: Header<GridTableFeatures, TData> }) => colOf(header.column));
  return (
    <colgroup>
      {colsOf(leaves.start)}
      {columnWindow.before === 0 ? null : <col data-slot="data-table-spacer" style={{ width: columnWindow.before }} />}
      {colsOf(leaves.center)}
      {columnWindow.after === 0 ? null : <col data-slot="data-table-spacer" style={{ width: columnWindow.after }} />}
      {colsOf(leaves.end)}
    </colgroup>
  );
}
