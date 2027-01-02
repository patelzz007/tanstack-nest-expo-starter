import { type CohortRow, CohortRowSchema } from "@repo/contracts/showcase";
import { analyticsCell, DataTable, type DataTableColumnDef, type GridState } from "@repo/ui/components/data-table";
import { cellRenderer, type CellRendererSpec } from "@repo/ui/components/data-table-cells/data-table-cells";
import type * as React from "react";

import { useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";

import { DataTableFrame } from "./data-table-frame";

/** One signup month: how many signed up, and how many were still active each month after (the API's `cohort-retention`). */
type Cohort = CohortRow;

/** The API's dataset of the recipe's 6 rows. */
const COHORTS_DATASET = "cohort-retention";
/** How many rows it holds: all of them fit on one page, as the table has no pager. */
const COHORT_COUNT = 6;
/** The months after signing up that the grid has a column for. */
const PERIODS = 6;

/** The share of a cohort still active in a period, from 0 to 1, or `null` for a period that has not happened yet. */
export function retentionShare(cohort: Cohort, period: number): number | null {
  const active = cohort.active.at(period);
  return active === undefined ? null : active / cohort.signups;
}

/** A cohort's id: its signup month. */
function getCohortId(cohort: Cohort): string {
  return cohort.month;
}

/**
 * A share on the heat scale from 0 to 1, written as a whole percentage. A month not reached yet is `null`, which the
 * renderer draws as a dash named "No value", so the grid reads as a triangle.
 */
const RETENTION: CellRendererSpec<Cohort> = cellRenderer<Cohort, "heatmap">("heatmap", {
  min: 0,
  max: 1,
  percentage: { input: "ratio", maximumFractionDigits: 0 },
});

const SIGNUPS: CellRendererSpec<Cohort> = cellRenderer<Cohort, "number">("number", {});

const COLUMNS: readonly DataTableColumnDef<Cohort>[] = [
  { accessorKey: "month", header: "Cohort", size: 90 },
  { accessorKey: "signups", header: "Signups", size: 90, cell: analyticsCell(SIGNUPS), meta: { align: "end" } },
  ...Array.from({ length: PERIODS }, (_period, period): DataTableColumnDef<Cohort> => ({
    id: `month-${String(period + 1)}`,
    header: `M${String(period + 1)}`,
    size: 72,
    accessorFn: (cohort: Cohort): number | null => retentionShare(cohort, period),
    cell: analyticsCell(RETENTION),
    meta: { align: "end", description: `Share still active ${String(period + 1)} months after signing up` },
  })),
];

/** Compact rows, so every cohort fits the frame. */
const INITIAL_STATE: Partial<GridState> = {
  pagination: { kind: "offset", pageIndex: 0, pageSize: COHORT_COUNT },
  density: "compact",
};

/**
 * Recipe: cohort retention. Each row is a signup month; each column the share still active that many months later, on
 * the kit's heatmap renderer. The recipe works the shares out; months that have not happened yet show a dash.
 */
export function DataTableRecipeCohortRetention(): React.JSX.Element {
  const source = useShowcaseDatasetSource(COHORTS_DATASET, CohortRowSchema);
  return (
    <DataTableFrame title="Retention by signup month" description="The share of each cohort still active, month by month.">
      <DataTable
        source={source}
        columns={COLUMNS}
        getRowId={getCohortId}
        aria-label="Retention by signup month"
        initialState={INITIAL_STATE}
      />
    </DataTableFrame>
  );
}
