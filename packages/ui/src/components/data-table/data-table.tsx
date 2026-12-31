"use client";

// The new DataTable (#51, ADR-0031): a records table on the grid engine. With no `features` it is a plain, accessible
// table: a header row and one row per record, addressed by `getRowId`. Each capability arrives as a feature the
// consumer lists, and only listed features are registered with TanStack Table. A different list remounts the table,
// because TanStack's `features` object must stay the same for a table's life.

import { consoleGridWarnings, type GridWarnings } from "@repo/ui-kit-logic";
import { DataTableAnalyticsView, hasAnalyticsFeatures } from "@repo/ui/components/data-table/analytics/data-table-analytics-view";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@repo/ui/components/table";
import { useGrid, type GridColumnDef, type GridFeature, gridFeatureSignature } from "@repo/ui/internal/data-grid";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid";
import type { DataTableAnalyticsProps } from "@repo/ui/internal/data-grid/features/analytics/analytics-state";
import { cn } from "@repo/ui/lib/utils";
import { type Cell, flexRender, type Header, type HeaderGroup, type Row, type RowData } from "@tanstack/react-table";
import * as React from "react";

/** A column of a `DataTable`: TanStack's column definition with the grid's `meta` (`label`, `align`). */
export type DataTableColumnDef<TData extends RowData> = GridColumnDef<TData>;

/** A feature a `DataTable` can be given. */
export type DataTableFeature = GridFeature;

/** The props of `DataTable`. */
export interface DataTableProps<TData extends RowData> extends DataTableAnalyticsProps {
  readonly data: readonly TData[];
  readonly columns: readonly DataTableColumnDef<TData>[];
  /** The row's stable id. Two rows with one id throw, because selection and edits are keyed by it. */
  readonly getRowId: (row: TData, index: number) => string;
  /** The optional features, in any order. None by default. */
  readonly features?: readonly DataTableFeature[];
  /** Where configuration warnings go. The console by default, in every environment. */
  readonly warnings?: GridWarnings;
  /** A visible caption, which also names the table. Give this or `aria-label`. */
  readonly caption?: React.ReactNode;
  readonly "aria-label"?: string;
  /** What the body says when there are no rows. */
  readonly emptyMessage?: React.ReactNode;
  readonly className?: string;
}

const NO_FEATURES: readonly DataTableFeature[] = [];
const ALIGN_CLASS = { start: "text-start", center: "text-center", end: "text-end" } satisfies Record<string, string>;

/** The text alignment class of a column. */
function alignOf(align: "start" | "center" | "end" | undefined): string {
  return ALIGN_CLASS[align ?? "start"];
}

/** The table itself, built once per feature list. */
function DataTableGrid<TData extends RowData>(props: DataTableProps<TData>): React.JSX.Element {
  const { data, columns, getRowId, features = NO_FEATURES, warnings = consoleGridWarnings } = props;
  const { caption, "aria-label": ariaLabel, emptyMessage = "No rows", className } = props;
  const { table, config } = useGrid<TData>({ data, columns, getRowId, features, warnings });
  if (hasAnalyticsFeatures(config)) {
    // Grouping, aggregation, totals and the other analytics features draw their own body (ADR draft in #51's log).
    return <DataTableAnalyticsView<TData> {...props} table={table} config={config} warnings={warnings} />;
  }
  const rows = table.getRowModel().rows;
  const columnCount = table.getAllLeafColumns().length;

  return (
    <Table data-slot="data-table" aria-label={ariaLabel} className={cn(className)}>
      {caption === undefined ? null : <TableCaption>{caption}</TableCaption>}
      <TableHeader>
        {table.getHeaderGroups().map((group: HeaderGroup<GridTableFeatures, TData>): React.JSX.Element => (
          <TableRow key={group.id}>
            {group.headers.map((header: Header<GridTableFeatures, TData>): React.JSX.Element => (
              <TableHead
                key={header.id}
                colSpan={header.colSpan}
                scope="col"
                className={alignOf(header.column.columnDef.meta?.align)}
              >
                {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
              </TableHead>
            ))}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {rows.length === 0 ? (
          <TableRow>
            <TableCell colSpan={columnCount} className="h-24 text-center text-muted-foreground">
              {emptyMessage}
            </TableCell>
          </TableRow>
        ) : (
          rows.map((row: Row<GridTableFeatures, TData>): React.JSX.Element => (
            <TableRow key={row.id} data-row-id={row.id}>
              {row.getAllCells().map((cell: Cell<GridTableFeatures, TData>): React.JSX.Element => (
                <TableCell key={cell.id} className={alignOf(cell.column.columnDef.meta?.align)}>
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </TableCell>
              ))}
            </TableRow>
          ))
        )}
      </TableBody>
    </Table>
  );
}

/**
 * A records table on the grid engine. With no `features` it renders a plain accessible table; each capability is a
 * feature passed in `features`. Rows are addressed by `getRowId`.
 */
export function DataTable<TData extends RowData>(props: DataTableProps<TData>): React.JSX.Element {
  return <DataTableGrid<TData> key={gridFeatureSignature(props.features ?? NO_FEATURES)} {...props} />;
}
