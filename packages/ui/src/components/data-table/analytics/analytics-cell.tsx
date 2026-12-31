"use client";

// Binding a DataTable column to a renderer of the cell registry (spec §5.9):
// `cell: analyticsCell(cellRenderer("sparkline", { ... }))`. The renderer key picks the config's type, so a wrong
// option fails to compile; the cell's value is read through the column's accessor and checked as a scalar, never cast.

import { DataTableCell, type CellRendererSpec } from "@repo/ui/components/data-table-cells/registry/cell-registry";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid";
import { readCell } from "@repo/ui/internal/data-grid/features/analytics/cell-values";
import type { Column, Row, RowData } from "@tanstack/react-table";
import * as React from "react";

/** What a column's cell function receives, as far as a renderer needs it. */
export interface AnalyticsCellContext<TData extends RowData> {
  readonly row: Row<GridTableFeatures, TData>;
  readonly column: Column<GridTableFeatures, TData>;
}

/** A column's `cell` that draws the registry renderer `spec` names, with its config. */
export function analyticsCell<TData extends RowData>(
  spec: CellRendererSpec<TData>,
): (context: AnalyticsCellContext<TData>) => React.JSX.Element {
  return ({ row, column }: AnalyticsCellContext<TData>): React.JSX.Element => (
    <DataTableCell<TData> row={row.original} value={readCell(row, column.id)} spec={spec} />
  );
}
