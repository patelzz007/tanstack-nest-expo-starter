import { type LineShiftRow, LineShiftRowSchema } from "@repo/contracts/showcase";
import { analyticsCell, DataTable, sorting, type DataTableColumnDef, type GridState } from "@repo/ui/components/data-table";
import { cellRenderer, type CellRendererSpec } from "@repo/ui/components/data-table-cells/data-table-cells";
import type * as React from "react";

import { useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";

import { DataTableFrame } from "./data-table-frame";
import { percentChange } from "./data-table-recipe-helpers";

/** One production line this shift (the API's `line-shifts`). */
type LineShift = LineShiftRow;

/** The API's dataset of the recipe's 5 rows. */
const LINES_DATASET = "line-shifts";
/** How many rows it holds: all of them fit on one page, as the table has no pager. */
const LINE_COUNT = 5;

/** A share of target below this needs attention; at or above it the line is on track. */
const ON_TRACK_SHARE = 0.9;
/** A yield below this is flagged. */
const YIELD_FLOOR = 0.95;
/** Shift-on-shift moves no larger than this many percent read as steady. */
const FLAT_TOLERANCE_PERCENT = 1;

/** How far a line is towards its target, as 0..1 (capped at 1: overproduction still reads as done). */
export function progressShare(shift: LineShift): number {
  return shift.target === 0 ? 0 : Math.min(1, shift.produced / shift.target);
}

/** The change since last shift in percent, or `null` for a line with no last shift. */
export function shiftChange(shift: LineShift): number | null {
  return percentChange(shift.producedLastShift, shift.produced);
}

const yieldFormat = new Intl.NumberFormat("en-MY", { style: "percent", maximumFractionDigits: 1 });

/** Units produced on a bar whose end is the line's own target, amber below 90% of it; named "1,134 of 1,200". */
const AGAINST_TARGET: CellRendererSpec<LineShift> = cellRenderer<LineShift, "bar">("bar", {
  max: 1,
  maxFor: (shift: LineShift): number => shift.target,
  toneFor: (shift: LineShift) => (progressShare(shift) < ON_TRACK_SHARE ? "warning" : "success"),
  format: { maximumFractionDigits: 0 },
});

/** The change with an arrow and a sign; a line with no last shift shows a dash. */
const VERSUS_LAST_SHIFT: CellRendererSpec<LineShift> = cellRenderer<LineShift, "trend">("trend", {
  unit: "percent",
  percentFormat: { maximumFractionDigits: 0 },
  flatTolerance: FLAT_TOLERANCE_PERCENT,
});

/** Yield as a badge, red below the floor. */
const YIELD: CellRendererSpec<LineShift> = cellRenderer<LineShift, "badge">("badge", {
  variantFor: (shift: LineShift) => (shift.yield < YIELD_FLOOR ? "destructive-light" : "success-light"),
  labelFor: (shift: LineShift): string => yieldFormat.format(shift.yield),
});

/** A shift's id: its line. */
function getLine(shift: LineShift): string {
  return shift.line;
}

const COLUMNS: readonly DataTableColumnDef<LineShift>[] = [
  { accessorKey: "line", header: "Line", size: 90 },
  { accessorKey: "product", header: "Product", size: 120 },
  {
    accessorKey: "produced",
    header: "Produced against target",
    size: 240,
    cell: analyticsCell(AGAINST_TARGET),
    meta: { label: "Produced against target" },
  },
  {
    id: "trend",
    header: "vs last shift",
    size: 130,
    // Worked out from two figures, not a stored field: the API cannot sort by it.
    enableSorting: false,
    accessorFn: shiftChange,
    cell: analyticsCell(VERSUS_LAST_SHIFT),
    meta: { align: "end" },
  },
  { accessorKey: "yield", header: "Yield", size: 110, cell: analyticsCell(YIELD) },
];

/** Sorting by a header. At module scope: the table reads its feature list once. */
const FEATURES = [sorting()];

/** Every row in one read. */
const EVERY_LINE: Partial<GridState> = { pagination: { kind: "offset", pageIndex: 0, pageSize: LINE_COUNT } };

/**
 * Recipe: a production dashboard on the kit's renderers. A bar against each line's own target (amber below 90%), the
 * change since last shift with its direction, and yield flagged under 95%. Every rule lives in the recipe; the table
 * and its renderers only draw.
 */
export function DataTableRecipeProductionDashboard(): React.JSX.Element {
  const source = useShowcaseDatasetSource(LINES_DATASET, LineShiftRowSchema);
  return (
    <DataTableFrame title="This shift" description="Each line against its target, with the move since last shift.">
      <DataTable
        source={source}
        initialState={EVERY_LINE}
        columns={COLUMNS}
        getRowId={getLine}
        aria-label="This shift"
        features={FEATURES}
      />
    </DataTableFrame>
  );
}
