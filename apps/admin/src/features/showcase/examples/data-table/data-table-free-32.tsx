import { PERFORMANCE_MATRIX_WEEKS, type PerformanceMatrixRow, PerformanceMatrixRowSchema } from "@repo/contracts/showcase";
import {
  analyticsCell,
  columnPinning,
  columnSizing,
  DataTable,
  sorting,
  virtualization,
  type DataTableColumnDef,
  type GridState,
} from "@repo/ui/components/data-table";
import { cellRenderer } from "@repo/ui/components/data-table-cells/data-table-cells";
import type * as React from "react";

import { useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";

/** The matrix's dataset: a thousand people, each with 36 weekly scores. */
export const MATRIX_ROWS = "performance-matrix";
/** How many people it holds: one server page, the most a page carries. */
export const MATRIX_SIZE = 1000;

/** A person's id, which the table addresses the row by. */
function getPersonId(row: PerformanceMatrixRow): string {
  return row.id;
}

const SHORT_DAY = new Intl.DateTimeFormat("en-MY", { day: "numeric", month: "short", timeZone: "UTC" });

/** A week's column header: the day its Monday falls on, such as "5 Jan". Local dates never shift across zones. */
export function weekHeader(week: string): string {
  return SHORT_DAY.format(new Date(`${week}T00:00:00Z`));
}

/** A person's score for `week`, or `null` (an empty cell) when they have none for it. */
export function weekScore(row: PerformanceMatrixRow, week: string): number | null {
  return row.scores[week] ?? null;
}

/** One week's score, drawn on the heatmap's five tints with the number written in the cell. */
function weekColumn(week: string, position: number): DataTableColumnDef<PerformanceMatrixRow> {
  return {
    id: `week${String(position + 1)}`,
    accessorFn: (row: PerformanceMatrixRow): number | null => weekScore(row, week),
    header: weekHeader(week),
    meta: { label: `Week of ${weekHeader(week)}`, align: "end" },
    // The API sorts by the person, the team and the total; a week's score is a key inside `scores`, not a field of its own.
    enableSorting: false,
    // Wide enough for "12 Jan" beside the header menu.
    size: 120,
    cell: analyticsCell(cellRenderer<PerformanceMatrixRow, "heatmap">("heatmap", { min: 0, max: 100, tone: "info" })),
  };
}

const COLUMNS: readonly DataTableColumnDef<PerformanceMatrixRow>[] = [
  {
    accessorKey: "name",
    header: "Person",
    meta: { label: "Person" },
    size: 200,
    cell: analyticsCell(cellRenderer<PerformanceMatrixRow, "avatar">("avatar", {})),
  },
  { accessorKey: "team", header: "Team", meta: { label: "Team" }, size: 110 },
  ...PERFORMANCE_MATRIX_WEEKS.map(weekColumn),
  {
    accessorKey: "total",
    header: "Total",
    meta: { label: "Total", align: "end" },
    size: 112,
    cell: analyticsCell(cellRenderer<PerformanceMatrixRow, "number">("number", {})),
  },
];

const FEATURES = [sorting(), columnSizing(), columnPinning(), virtualization({ rows: true, columns: { overscan: 3 } })];
const INITIAL_STATE: Partial<GridState> = {
  density: "compact",
  columnPinning: { start: ["name"], end: ["total"] },
  pagination: { kind: "offset", pageIndex: 0, pageSize: MATRIX_SIZE },
};

/**
 * Free example 32: a performance matrix of 1,000 people by 36 weeks. Only the rows and the week columns in view are
 * mounted, so it scrolls smoothly both ways; the person stays pinned at the start and the total at the end, the
 * header sticks, and the rows are compact. The API sends all 1,000 in one page, sorted as asked: click the person, team or
 * total header to sort, or drag a header's edge to resize it.
 */
export function DataTableFree32Example(): React.JSX.Element {
  const matrix = useShowcaseDatasetSource(MATRIX_ROWS, PerformanceMatrixRowSchema);
  return (
    <DataTable
      source={matrix}
      columns={COLUMNS}
      getRowId={getPersonId}
      aria-label="Weekly performance scores"
      features={FEATURES}
      initialState={INITIAL_STATE}
      maxHeight={480}
    />
  );
}
