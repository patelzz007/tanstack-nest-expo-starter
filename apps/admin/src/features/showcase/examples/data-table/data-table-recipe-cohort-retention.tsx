import { analyticsCell, DataTable, type DataTableColumnDef, type GridState } from "@repo/ui/components/data-table";
import { cellRenderer, type CellRendererSpec } from "@repo/ui/components/data-table-cells/data-table-cells";
import type * as React from "react";

import { DataTableFrame } from "./data-table-frame";

/** One signup month: how many signed up, and how many were still active each month after. */
interface Cohort {
  readonly month: string;
  readonly signups: number;
  /** Active members in month 1, 2, … after signing up. Shorter for recent cohorts: those months have not happened. */
  readonly active: readonly number[];
}

const MONTHS: readonly string[] = ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov"];
const PERIODS = 6;
const BASE_SIGNUPS = 400;
const SIGNUP_GROWTH = 35;
/** Sample retention: most leave in month one, then a slow decline, a little better for newer cohorts. */
const FIRST_MONTH_KEPT = 0.62;
const MONTHLY_KEPT = 0.88;
const COHORT_IMPROVEMENT = 0.015;

export const COHORTS: readonly Cohort[] = MONTHS.map((month, index) => {
  const signups = BASE_SIGNUPS + index * SIGNUP_GROWTH;
  const reached = PERIODS - index;
  const kept = FIRST_MONTH_KEPT + index * COHORT_IMPROVEMENT;
  return {
    month,
    signups,
    active: Array.from({ length: reached }, (_period, period) => Math.round(signups * kept * MONTHLY_KEPT ** period)),
  };
});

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
const INITIAL_STATE: Partial<GridState> = { density: "compact" };

/**
 * Recipe: cohort retention. Each row is a signup month; each column the share still active that many months later, on
 * the kit's heatmap renderer. The recipe works the shares out; months that have not happened yet show a dash.
 */
export function DataTableRecipeCohortRetention(): React.JSX.Element {
  return (
    <DataTableFrame title="Retention by signup month" description="The share of each cohort still active, month by month.">
      <DataTable
        data={COHORTS}
        columns={COLUMNS}
        getRowId={getCohortId}
        aria-label="Retention by signup month"
        initialState={INITIAL_STATE}
      />
    </DataTableFrame>
  );
}
