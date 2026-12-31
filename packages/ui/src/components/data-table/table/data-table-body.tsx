"use client";
"use no memo";
// ADR-0037: this module reads TanStack's builder methods during render, so the React Compiler must not cache them.

// The body of the DataTable: the rows pinned to the top, the scrolling rows (all of them, or the virtualiser's window
// between two spacer rows), and the rows pinned to the bottom, each followed by the row its features add below it (a
// detail panel). `aria-rowindex` is the row's place in the displayed order across every page, so it stays right after
// sorting, paging and windowing (audit D2). When there is nothing to show, one row says why.

import { Button } from "@repo/ui/components/button";
import { Spinner } from "@repo/ui/components/spinner";
import { TableBody, TableCell, TableRow } from "@repo/ui/components/table";
import {
  gridErrorMessage,
  gridVisibleCells,
  gridVisibleLeafColumns,
  type GridRowAttributes,
  type GridSlots,
  type GridTableFeatures,
  type GridView,
} from "@repo/ui/internal/data-grid";
import { cn } from "@repo/ui/lib/utils";
import { type Cell, flexRender, type Row, type RowData } from "@tanstack/react-table";
import { CircleAlert } from "lucide-react";
import * as React from "react";

import { alignClassOf, densityCellClassOf, type GridPinnedEdges, placementOf, sizeStyleOf } from "./data-table-cells";

/** A window of the scrolling rows, from the virtualiser: the rows to mount and the space the others take. */
export interface DataTableRowWindow<TData extends RowData> {
  readonly rows: readonly { readonly row: Row<GridTableFeatures, TData>; readonly index: number }[];
  readonly before: number;
  readonly after: number;
  /** Measures a mounted row, for rows of different heights. */
  readonly measure?: (node: HTMLTableRowElement | null) => void;
}

/** A window of the columns: the cells to mount in a row and the space the others take. */
export interface DataTableColumnWindow<TData extends RowData> {
  readonly cells: (row: Row<GridTableFeatures, TData>) => readonly Cell<GridTableFeatures, TData>[];
  readonly before: number;
  readonly after: number;
}

/** The props of `DataTableBody`. */
export interface DataTableBodyProps<TData extends RowData> {
  readonly view: GridView<TData>;
  readonly slots: readonly GridSlots[];
  readonly edges: GridPinnedEdges | null;
  readonly columnIndex: ReadonlyMap<string, number>;
  /** How many header rows come first, so the first body row's `aria-rowindex` follows them. */
  readonly headerRowCount: number;
  /** The display position of the first scrolling row across every page: the page's offset. */
  readonly offset: number;
  readonly emptyMessage: React.ReactNode;
  readonly rowWindow?: DataTableRowWindow<TData> | undefined;
  readonly columnWindow?: DataTableColumnWindow<TData> | undefined;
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
}

/** One body row and the row its features add below it. */
function DataTableRow<TData extends RowData>({
  row,
  rowIndex,
  pinned,
  measure,
  context,
}: {
  readonly row: Row<GridTableFeatures, TData>;
  readonly rowIndex: number;
  readonly pinned: "top" | "bottom" | null;
  readonly measure: ((node: HTMLTableRowElement | null) => void) | undefined;
  readonly context: RowContext<TData>;
}): React.JSX.Element {
  const { view, slots, edges, columnIndex, columnWindow, columnCount } = context;
  const { runtime } = view;
  const attributes = rowAttributesOf(slots, row, view);
  const selected = runtime.features.has("rowSelection") && runtime.selection.isSelected(runtime.state.rowSelection, row.id);
  const cells = columnWindow?.cells(row) ?? gridVisibleCells(row);
  const below = slots.flatMap((slot: GridSlots, index: number): readonly React.ReactNode[] => {
    const node = slot.afterRow?.(row, view);
    return node === undefined || node === null ? [] : [<React.Fragment key={index}>{node}</React.Fragment>];
  });
  const element = (
    <TableRow
      ref={measure}
      data-row-id={row.id}
      data-index={rowIndex}
      data-state={selected ? "selected" : undefined}
      data-pinned={pinned ?? undefined}
      aria-rowindex={rowIndex}
      {...dataProps(attributes.data)}
      className={cn(
        "group/row",
        pinned === "top" ? "sticky top-[var(--data-table-head-height,0px)] z-[1] bg-background" : "",
        pinned === "bottom" ? "sticky bottom-0 z-[1] bg-background" : "",
        attributes.className,
      )}
      style={attributes.style}
    >
      {columnWindow === undefined || columnWindow.before === 0 ? null : (
        <td aria-hidden="true" style={{ width: columnWindow.before, padding: 0 }} />
      )}
      {cells.map((cell: Cell<GridTableFeatures, TData>): React.JSX.Element => {
        const placement = placementOf(cell.column, edges, false);
        return (
          <TableCell
            key={cell.id}
            aria-colindex={columnIndex.get(cell.column.id)}
            data-column-id={cell.column.id}
            data-pinned={placement.pinned ?? undefined}
            style={{ ...sizeStyleOf(cell.column), ...placement.style }}
            className={cn(
              alignClassOf(cell.column.columnDef.meta?.align),
              densityCellClassOf(runtime.state.density),
              placement.className,
            )}
          >
            {flexRender(cell.column.columnDef.cell, cell.getContext())}
          </TableCell>
        );
      })}
      {columnWindow === undefined || columnWindow.after === 0 ? null : (
        <td aria-hidden="true" style={{ width: columnWindow.after, padding: 0 }} />
      )}
    </TableRow>
  );
  const wrapped = slots.reduce<React.ReactElement>(
    (node: React.ReactElement, slot: GridSlots): React.ReactElement => slot.wrapRow?.(node, row, view) ?? node,
    element,
  );
  return (
    <>
      {wrapped}
      {below.length === 0 ? null : (
        <TableRow data-detail-for={row.id} className="hover:bg-transparent">
          <TableCell colSpan={columnCount} className="p-0 whitespace-normal">
            {below}
          </TableCell>
        </TableRow>
      )}
    </>
  );
}

/** What the body says instead of rows, or `null` when there are rows. */
function stateOf<TData extends RowData>(view: GridView<TData>, rowCount: number, emptyMessage: React.ReactNode): React.ReactNode {
  const { runtime, table } = view;
  const { data, labels, state } = runtime;
  if (rowCount > 0) return null;
  if (data.kind === "loading") {
    return (
      <span role="status" className="inline-flex items-center gap-2">
        <Spinner aria-hidden="true" />
        {labels.loading}
      </span>
    );
  }
  if (data.kind === "error") {
    return (
      <span role="alert" className="inline-flex flex-col items-center gap-2 text-destructive">
        <span className="inline-flex items-center gap-2">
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

/** The table's body. */
export function DataTableBody<TData extends RowData>(props: DataTableBodyProps<TData>): React.JSX.Element {
  const { view, slots, edges, columnIndex, headerRowCount, offset, emptyMessage, rowWindow, columnWindow } = props;
  const { table, runtime } = view;
  const pinning = runtime.features.has("rowPinning");
  const top = pinning ? table.getTopRows() : [];
  const bottom = pinning ? table.getBottomRows() : [];
  const center = pinning ? table.getCenterRows() : table.getRowModel().rows;
  const columnCount = Math.max(1, gridVisibleLeafColumns(table).length);
  const context: RowContext<TData> = { view, slots, edges, columnIndex, columnWindow, columnCount };
  const message = stateOf(view, top.length + center.length + bottom.length, emptyMessage);
  const first = headerRowCount + 1;
  const scrolling = rowWindow?.rows ?? center.map((row: Row<GridTableFeatures, TData>, index: number) => ({ row, index }));

  return (
    <TableBody data-slot="data-table-body">
      {message === null ? null : (
        <TableRow className="hover:bg-transparent">
          <TableCell colSpan={columnCount} className="h-24 text-center whitespace-normal text-muted-foreground">
            {message}
          </TableCell>
        </TableRow>
      )}
      {top.map((row: Row<GridTableFeatures, TData>, index: number): React.JSX.Element => (
        <DataTableRow key={row.id} row={row} rowIndex={first + index} pinned="top" measure={undefined} context={context} />
      ))}
      {rowWindow === undefined || rowWindow.before === 0 ? null : (
        <tr aria-hidden="true" data-slot="data-table-spacer" style={{ height: rowWindow.before }} />
      )}
      {scrolling.map(({ row, index }): React.JSX.Element => (
        <DataTableRow
          key={row.id}
          row={row}
          rowIndex={first + top.length + offset + index}
          pinned={null}
          measure={rowWindow?.measure}
          context={context}
        />
      ))}
      {rowWindow === undefined || rowWindow.after === 0 ? null : (
        <tr aria-hidden="true" data-slot="data-table-spacer" style={{ height: rowWindow.after }} />
      )}
      {bottom.map((row: Row<GridTableFeatures, TData>, index: number): React.JSX.Element => (
        <DataTableRow
          key={row.id}
          row={row}
          rowIndex={first + top.length + offset + center.length + index}
          pinned="bottom"
          measure={undefined}
          context={context}
        />
      ))}
    </TableBody>
  );
}
