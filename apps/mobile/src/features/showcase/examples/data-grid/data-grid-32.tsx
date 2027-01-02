import { DataGrid, DataGridContainer, DataGridTable } from "@repo/ui-native/components/data-grid";
import type { DataGridFeatures, DataGridTableLayout } from "@repo/ui-native/lib/data-grid";
import type { ColumnDef } from "@tanstack/react-table";
import * as React from "react";

import { useShowcaseDatasetSource } from "../../application/showcase-datasets";
import { useServerGrid } from "./data-grid-sample";
import { METRIC_FIELDS, METRIC_ROWS, METRICS_DATASET, type MetricRow } from "./data-grid-sample-records";

const WIDTH = { row: 72, metric: 84, total: 96 } satisfies Record<string, number>;
const HEIGHT = 420;
/** All thousand rows in one page, the server's largest. */
const PAGE_SIZE = 1000;

/** The sum of a row's metrics: its own figures, added for the Total column. */
export function metricTotal(row: MetricRow): number {
  return row.metrics.reduce((sum: number, value: number): number => sum + value, 0);
}

/** A row's position, counted from one. */
function rowNumber(row: MetricRow): number {
  return row.index + 1;
}

/** A row's id. */
function metricRowId(row: MetricRow): string {
  return row.id;
}

/** A row's figure in one metric column; 0 for a column the row does not have. */
export function metricAt(row: MetricRow, column: number): number {
  return row.metrics.at(column) ?? 0;
}

const METRIC_COLUMNS: ColumnDef<DataGridFeatures, MetricRow>[] = METRIC_FIELDS.map(
  (field: string, column: number): ColumnDef<DataGridFeatures, MetricRow> => ({
    id: field,
    header: field.toUpperCase(),
    accessorFn: (row: MetricRow): number => metricAt(row, column),
    size: WIDTH.metric,
    meta: { align: "end" },
  }),
);

const COLUMNS: ColumnDef<DataGridFeatures, MetricRow>[] = [
  { id: "row", header: "Row", accessorFn: rowNumber, size: WIDTH.row },
  ...METRIC_COLUMNS,
  { id: "total", header: "Total", accessorFn: metricTotal, size: WIDTH.total, meta: { align: "end" } },
];

const LAYOUT: DataGridTableLayout = { dense: true, cellBorder: true, headerSticky: true, headerBackground: true };
const OPTIONS = { initialState: { columnPinning: { start: ["row"], end: ["total"] } } };

// A thousand rows by thirty-six metrics from the API: rows and columns drawn only as they come into view, Row and Total
// pinned.
export function DataGrid32Example(): React.JSX.Element {
  const source = useShowcaseDatasetSource(METRICS_DATASET, METRIC_ROWS);
  const grid = useServerGrid({ source, columns: COLUMNS, getRowId: metricRowId, pageSize: PAGE_SIZE, options: OPTIONS });
  return (
    <DataGrid table={grid.table} recordCount={grid.recordCount} isLoading={grid.isLoading} tableLayout={LAYOUT}>
      <DataGridContainer>
        <DataGridTable virtualized virtualizeColumns height={HEIGHT} />
      </DataGridContainer>
    </DataGrid>
  );
}
