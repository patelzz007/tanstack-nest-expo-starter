"use client";
"use no memo";
// ADR-0037: this module reads TanStack's builder methods during render, so the React Compiler must not cache them.

// The body of the DataTable: the rows pinned to the top, the scrolling rows (all of them, or the virtualiser's window
// between two spacer rows), and the rows pinned to the bottom, each followed by the row its features add below it (a
// detail panel). `aria-rowindex` is the row's place in the displayed order across every page, so it stays right after
// sorting, paging and windowing (audit D2). When there is nothing to show, one row says why.

import { Button } from "@repo/ui/components/button";
import { TableBody, TableCell, TableRow } from "@repo/ui/components/table";
import {
  gridErrorMessage,
  hasTableFeature,
  gridVisibleCells,
  gridVisibleLeafColumns,
  type GridRowAttributes,
  type GridSlots,
  type GridTableFeatures,
  type GridView,
} from "@repo/ui/internal/data-grid";
import { gridTreePositionOf } from "@repo/ui/internal/data-grid/features/expanding/expanding";
import { cn } from "@repo/ui/lib/utils";
import { type Cell, flexRender, type Row, type RowData } from "@tanstack/react-table";
import { CircleAlert } from "lucide-react";
import * as React from "react";

import {
  alignClassOf,
  BODY_ROW_CLASS,
  CELL_FOCUS_CLASS,
  cellBorderSideOf,
  columnBorderClassOf,
  columnBordersOf,
  densityCellClassOf,
  type GridColumnBorders,
  type GridPinnedEdges,
  pinnedEdgeBorderClassOf,
  placementOf,
  sizeStyleOf,
} from "./data-table-cells";
import { DataTableLoadingRows } from "./data-table-loading-rows";
import type { DataTableCellBlocks, DataTableColumnWindow, DataTableRowWindow } from "./data-table-windows";

export type { DataTableColumnWindow, DataTableRowWindow } from "./data-table-windows";

/** The props of `DataTableBody`. */
export interface DataTableBodyProps<TData extends RowData> {
  readonly view: GridView<TData>;
  readonly slots: readonly GridSlots[];
  readonly edges: GridPinnedEdges | null;
  readonly columnIndex: ReadonlyMap<string, number>;
  /** Whether the table is a treegrid, so each row says its level and its place among its siblings. */
  readonly tree?: boolean;
  /** How many header rows come first, so the first body row's `aria-rowindex` follows them. */
  readonly headerRowCount: number;
  /** The display position of the first scrolling row across every page: the page's offset. */
  readonly offset: number;
  readonly emptyMessage: React.ReactNode;
  readonly rowWindow?: DataTableRowWindow<TData> | undefined;
  readonly columnWindow?: DataTableColumnWindow<TData> | undefined;
  /** Whether every column divides from the next (DataTable's `hasBorder`). */
  readonly hasBorder?: boolean;
}

/** Every feature's attributes for a row, merged. */
function rowAttributesOf<TData extends RowData>(
  slots: readonly GridSlots[],
  row: Row<GridTableFeatures, TData>,
  view: GridView<TData>,
): GridRowAttributes {
  return slots.reduce<GridRowAttributes>((all: GridRowAttributes, slot: GridSlots): GridRowAttributes => {
    const part = slot.rowAttributes?.(row, view);
    if (part === undefined) return all;
    return {
      className: cn(all.className, part.className),
      data: { ...all.data, ...part.data },
      style: { ...all.style, ...part.style },
    };
  }, {});
}

/** `data-*` props from a feature's data attributes. */
function dataProps(data: Readonly<Record<string, string>> | undefined): Readonly<Record<string, string>> {
  return Object.fromEntries(Object.entries(data ?? {}).map(([key, value]): readonly [string, string] => [`data-${key}`, value]));
}

/** What one body row needs besides the row. */
interface RowContext<TData extends RowData> {
  readonly view: GridView<TData>;
  readonly slots: readonly GridSlots[];
  readonly edges: GridPinnedEdges | null;
  readonly columnIndex: ReadonlyMap<string, number>;
  readonly columnWindow: DataTableColumnWindow<TData> | undefined;
  readonly columnCount: number;
  /** Whether a pinned row sticks by itself; in a windowed body its row group sticks instead. */
  readonly stickyRows: boolean;
  readonly tree: boolean;
  readonly below: DataTableBelowRows;
  readonly borders: GridColumnBorders | null;
}

/** The rows the features draw below rows (open detail panels): how many come before each row, by id, and how many in all. */
export interface DataTableBelowRows {
  readonly before: ReadonlyMap<string, number>;
  readonly count: number;
}

/** Whether a feature draws a row of its own below `row`. */
function hasBelow<TData extends RowData>(
  row: Row<GridTableFeatures, TData>,
  view: GridView<TData>,
  slots: readonly GridSlots[],
): boolean {
  return slots.some((slot: GridSlots): boolean => {
    const node = slot.afterRow?.(row, view);
    return node !== undefined && node !== null;
  });
}

/**
 * The rows drawn below `rows` (the page's rows, in display order). Each is a row of the grid with an index of its own,
 * right after its row's, so the rows after it count it: every `aria-rowindex` stays greater than the one before, as ARIA
 * asks, and `aria-rowcount` adds them. They are counted over the page, mounted or not, so a window changes no index.
 */
export function belowRowsOf<TData extends RowData>(
  rows: readonly Row<GridTableFeatures, TData>[],
  view: GridView<TData>,
  slots: readonly GridSlots[],
): DataTableBelowRows {
  const before = new Map<string, number>();
  let count = 0;
  for (const row of rows) {
    before.set(row.id, count);
    if (hasBelow(row, view, slots)) count += 1;
  }
  return { before, count };
}

/** `rowIndex` moved past the rows drawn below the rows before `rowId`; unmoved for a row the count does not know. */
export function shiftedRowIndex(below: DataTableBelowRows, rowId: string, rowIndex: number): number {
  return rowIndex + (below.before.get(rowId) ?? 0);
}

/** One body row and the row its features add below it. */
function DataTableRow<TData extends RowData>(props: {
  readonly row: Row<GridTableFeatures, TData>;
  readonly rowIndex: number;
  readonly pinned: "top" | "bottom" | null;
  readonly context: RowContext<TData>;
}): React.JSX.Element {
  const { row, pinned, context } = props;
  const { view, slots, edges, columnIndex, columnWindow, columnCount, stickyRows, tree } = context;
  const rowIndex = shiftedRowIndex(context.below, row.id, props.rowIndex);
  const position = tree ? gridTreePositionOf(row) : null;
  const { runtime } = view;
  const attributes = rowAttributesOf(slots, row, view);
  const selected =
    hasTableFeature(row.table, "rowSelectionFeature") && runtime.selection.isSelected(runtime.state.rowSelection, row.id);
  /** Renders one block's cells. */
  const cellsOf = (cells: readonly Cell<GridTableFeatures, TData>[]): readonly React.JSX.Element[] =>
    cells.map((cell: Cell<GridTableFeatures, TData>): React.JSX.Element => {
      const placement = placementOf(cell.column, edges, false);
      const border = cellBorderSideOf(cell, context.borders);
      return (
        <TableCell
          key={cell.id}
          aria-colindex={columnIndex.get(cell.column.id)}
          data-column-id={cell.column.id}
          data-pinned={placement.pinned ?? undefined}
          data-column-border={border ?? undefined}
          style={{ ...sizeStyleOf(cell.column), ...placement.style }}
          className={cn(
            CELL_FOCUS_CLASS,
            alignClassOf(cell.column.columnDef.meta?.align),
            densityCellClassOf(runtime.state.density),
            placement.className,
            columnBorderClassOf(border, placement.pinned !== null),
            pinnedEdgeBorderClassOf(cell.column.id, context.borders),
          )}
        >
          {flexRender(cell.column.columnDef.cell, cell.getContext())}
        </TableCell>
      );
    });
  const blocks: DataTableCellBlocks<TData> = columnWindow?.cells(row) ?? { start: [], center: gridVisibleCells(row), end: [] };
  const below = slots.flatMap((slot: GridSlots, index: number): readonly React.ReactNode[] => {
    const node = slot.afterRow?.(row, view);
    return node === undefined || node === null ? [] : [<React.Fragment key={index}>{node}</React.Fragment>];
  });
  const element = (
    <tr
      data-slot="table-row"
      data-row-id={row.id}
      data-state={selected ? "selected" : undefined}
      data-pinned={pinned ?? undefined}
      aria-rowindex={rowIndex}
      aria-level={position?.level}
      aria-posinset={position?.posInSet}
      aria-setsize={position?.setSize}
      {...dataProps(attributes.data)}
      className={cn(
        BODY_ROW_CLASS,
        stickyRows && pinned === "top" ? "sticky top-[var(--data-table-head-height,0px)] z-[1] bg-(--data-table-surface)" : "",
        stickyRows && pinned === "bottom" ? "sticky bottom-0 z-[1] bg-(--data-table-surface)" : "",
        attributes.className,
      )}
      style={attributes.style}
    >
      {cellsOf(blocks.start)}
      {columnWindow === undefined || columnWindow.before === 0 ? null : (
        <td aria-hidden="true" data-slot="data-table-spacer" className="p-0" />
      )}
      {cellsOf(blocks.center)}
      {columnWindow === undefined || columnWindow.after === 0 ? null : (
        <td aria-hidden="true" data-slot="data-table-spacer" className="p-0" />
      )}
      {cellsOf(blocks.end)}
    </tr>
  );
  const wrapped = slots.reduce<React.ReactElement>(
    (node: React.ReactElement, slot: GridSlots): React.ReactElement => slot.wrapRow?.(node, row, view) ?? node,
    element,
  );
  return (
    <>
      {wrapped}
      {below.length === 0 ? null : (
        <TableRow data-detail-for={row.id} aria-rowindex={rowIndex + 1} className="hover:bg-transparent">
          <TableCell colSpan={columnCount} className="p-0 whitespace-normal">
            {below}
          </TableCell>
        </TableRow>
      )}
    </>
  );
}

/** What the body says instead of rows, or `null` when there are rows (or bones stand in for them while they load). */
function stateOf<TData extends RowData>(view: GridView<TData>, rowCount: number, emptyMessage: React.ReactNode): React.ReactNode {
  const { runtime, table } = view;
  const { data, labels, state } = runtime;
  if (rowCount > 0 || data.kind === "loading") return null;
  if (data.kind === "error") {
    return (
      <span data-slot="data-table-error" className="inline-flex flex-col items-center gap-2">
        <span className="inline-flex items-center gap-2 text-destructive">
          <CircleAlert className="size-4" aria-hidden="true" />
          {gridErrorMessage(data, labels)}
        </span>
        <Button variant="outline" size="sm" onClick={data.retry}>
          {labels.retry}
        </Button>
      </span>
    );
  }
  const narrowed = state.globalFilter.trim() !== "" || state.columnFilters.length > 0;
  // A local table with rows that the search hides says "no match"; a server table cannot tell, so a narrowed query
  // that returned nothing says "no match" too.
  const anyRows = data.server || table.getCoreRowModel().rows.length > 0;
  return narrowed && anyRows ? labels.noResults : emptyMessage;
}

/** How many cells a full-width row spans: the mounted columns and the column window's spacers. */
function spanOf<TData extends RowData>(view: GridView<TData>, columnWindow: DataTableColumnWindow<TData> | undefined): number {
  if (columnWindow === undefined) return Math.max(1, gridVisibleLeafColumns(view.table).length);
  const leaves = columnWindow.headers(view.table.getHeaderGroups().length - 1);
  const spacers = (columnWindow.before === 0 ? 0 : 1) + (columnWindow.after === 0 ? 0 : 1);
  return Math.max(1, leaves.start.length + leaves.center.length + leaves.end.length + spacers);
}

/** The table's body. */
export function DataTableBody<TData extends RowData>(props: DataTableBodyProps<TData>): React.JSX.Element {
  const { view, slots, edges, columnIndex, headerRowCount, offset, emptyMessage, rowWindow, columnWindow } = props;
  const { table } = view;
  const pinning = hasTableFeature(table, "rowPinningFeature");
  const top = pinning ? table.getTopRows() : [];
  const bottom = pinning ? table.getBottomRows() : [];
  const center = pinning ? table.getCenterRows() : table.getRowModel().rows;
  const columnCount = spanOf(view, columnWindow);
  const context: RowContext<TData> = {
    view,
    slots,
    edges,
    columnIndex,
    columnWindow,
    columnCount,
    stickyRows: rowWindow === undefined,
    tree: props.tree ?? false,
    below: belowRowsOf([...top, ...center, ...bottom], view, slots),
    borders: props.hasBorder === true ? columnBordersOf(table, edges) : null,
  };
  const rowCount = top.length + center.length + bottom.length;
  const message = stateOf(view, rowCount, emptyMessage);
  const first = headerRowCount + 1;
  const messageRow =
    rowCount === 0 && view.runtime.data.kind === "loading" ? (
      <DataTableLoadingRows view={view} columnCount={columnCount} />
    ) : message === null ? null : (
      <TableRow className="hover:bg-transparent">
        <TableCell colSpan={columnCount} className="h-32 text-center whitespace-normal text-muted-foreground">
          {message}
        </TableCell>
      </TableRow>
    );
  const topRows = top.map((row: Row<GridTableFeatures, TData>, index: number): React.JSX.Element => (
    <DataTableRow key={row.id} row={row} rowIndex={first + index} pinned="top" context={context} />
  ));
  const bottomRows = bottom.map((row: Row<GridTableFeatures, TData>, index: number): React.JSX.Element => (
    <DataTableRow
      key={row.id}
      row={row}
      rowIndex={first + top.length + offset + center.length + index}
      pinned="bottom"
      context={context}
    />
  ));

  if (rowWindow === undefined) {
    return (
      <TableBody data-slot="data-table-body">
        {messageRow}
        {topRows}
        {center.map((row: Row<GridTableFeatures, TData>, index: number): React.JSX.Element => (
          <DataTableRow key={row.id} row={row} rowIndex={first + top.length + offset + index} pinned={null} context={context} />
        ))}
        {bottomRows}
      </TableBody>
    );
  }

  // Windowed: each mounted row is a row group of its own, measured with what its features add below it, and the pinned
  // rows are row groups that stick to the top (under the header) and the bottom of the viewport.
  return (
    <>
      {messageRow === null ? null : <TableBody data-slot="data-table-body">{messageRow}</TableBody>}
      {topRows.length === 0 ? null : (
        <tbody
          data-slot="data-table-pinned-top"
          className="sticky top-[var(--data-table-head-height,0px)] z-[1] bg-(--data-table-surface)"
        >
          {topRows}
        </tbody>
      )}
      {rowWindow.before === 0 ? null : (
        <tbody aria-hidden="true">
          <tr data-slot="data-table-spacer" style={{ height: rowWindow.before }} />
        </tbody>
      )}
      {rowWindow.rows.map(({ row, index }): React.JSX.Element => (
        <tbody key={row.id} ref={rowWindow.measure} data-index={index} data-slot="data-table-row-group">
          <DataTableRow row={row} rowIndex={first + top.length + offset + index} pinned={null} context={context} />
        </tbody>
      ))}
      {rowWindow.after === 0 ? null : (
        <tbody aria-hidden="true">
          <tr data-slot="data-table-spacer" style={{ height: rowWindow.after }} />
        </tbody>
      )}
      {bottomRows.length === 0 ? null : (
        <tbody data-slot="data-table-pinned-bottom" className="sticky bottom-0 z-[1] bg-(--data-table-surface)">
          {bottomRows}
        </tbody>
      )}
    </>
  );
}
