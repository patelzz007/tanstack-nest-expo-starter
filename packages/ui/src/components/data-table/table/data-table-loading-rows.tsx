"use client";
"use no memo";
// ADR-0037: this module reads TanStack's builder methods during render, so the React Compiler must not cache them.

// The body of a DataTable whose first page is still loading: a few rows of bones shaped like the columns (rule 07, "a
// skeleton shaped like the content that is coming", not a spinner), in the kit's `Skeleton`, whose one sweep runs
// across every bone and stops under reduced motion. The rows hold back for a beat before fading in
// (`skeleton-region`), so a fast load never flashes them. The grid's own live region says "Loading rows"; the words
// are here too, for a reader who moves into the table, and the bones are hidden from assistive technology.

import { Skeleton } from "@repo/ui/components/skeleton";
import { TableCell } from "@repo/ui/components/table";
import { type GridTableFeatures, type GridView, gridVisibleLeafColumns } from "@repo/ui/internal/data-grid";
import { cn } from "@repo/ui/lib/utils";
import type { Column, RowData } from "@tanstack/react-table";
import type * as React from "react";

import { densityCellClassOf } from "./data-table-cells";

/** The most bone rows drawn, whatever the page size: enough to show the shape, not a wall of placeholders. */
export const LOADING_ROW_LIMIT = 5;

/** The widths the bones take in turn, so the rows look like text of different lengths rather than a grid of bars. */
const BONE_WIDTHS: readonly string[] = ["w-3/5", "w-4/5", "w-2/5", "w-1/2", "w-2/3"];

/** The props of `DataTableLoadingRows`. */
export interface DataTableLoadingRowsProps<TData extends RowData> {
  readonly view: GridView<TData>;
  /** How many cells a row spans (the mounted columns), for a table with no visible columns yet. */
  readonly columnCount: number;
}

/** The bone width class of the cell at (`row`, `column`), taking the widths in turn. */
function boneWidthOf(row: number, column: number): string | undefined {
  return BONE_WIDTHS.at((row + column) % BONE_WIDTHS.length);
}

/** Rows of bones, one cell per visible column, standing in for the first page while it loads. */
export function DataTableLoadingRows<TData extends RowData>(props: DataTableLoadingRowsProps<TData>): React.JSX.Element {
  const { view, columnCount } = props;
  const { runtime, table } = view;
  const columns = gridVisibleLeafColumns(table);
  const pageSize = runtime.state.pagination.kind === "offset" ? runtime.state.pagination.pageSize : LOADING_ROW_LIMIT;
  const count = Math.max(1, Math.min(pageSize, LOADING_ROW_LIMIT));
  const density = densityCellClassOf(runtime.state.density);
  return (
    <>
      {Array.from({ length: count }, (_, row): React.JSX.Element => (
        <tr
          key={row}
          data-slot="data-table-loading-row"
          aria-hidden={row === 0 ? undefined : "true"}
          className="skeleton-region border-b hover:bg-transparent"
        >
          {columns.length === 0 ? (
            <TableCell colSpan={columnCount} className={density}>
              {row === 0 ? <LoadingWords label={runtime.labels.loading} /> : null}
              <Skeleton aria-hidden="true" className="h-4 w-1/2" />
            </TableCell>
          ) : (
            columns.map((column: Column<GridTableFeatures, TData>, index: number): React.JSX.Element => (
              <TableCell key={column.id} className={density}>
                {row === 0 && index === 0 ? <LoadingWords label={runtime.labels.loading} /> : null}
                <Skeleton
                  aria-hidden="true"
                  className={cn("h-4", boneWidthOf(row, index), column.columnDef.meta?.align === "end" ? "ms-auto" : "")}
                />
              </TableCell>
            ))
          )}
        </tr>
      ))}
    </>
  );
}

/** The loading words, for assistive technology only: the bones say it to the eye. */
function LoadingWords({ label }: { readonly label: string }): React.JSX.Element {
  return (
    <span data-slot="data-table-loading" className="sr-only">
      {label}
    </span>
  );
}
