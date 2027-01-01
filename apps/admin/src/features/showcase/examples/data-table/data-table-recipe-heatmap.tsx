import { itemAt } from "@repo/ui-kit-logic";
import { analyticsCell, DataTable, type DataTableColumnDef, type GridState } from "@repo/ui/components/data-table";
import { cellRenderer, type CellRendererSpec } from "@repo/ui/components/data-table-cells/data-table-cells";
import type * as React from "react";

import { DataTableFrame } from "./data-table-frame";
import { extentOf } from "./data-table-recipe-helpers";

/** Orders taken in one hour of each weekday. */
interface HourRow {
  readonly hour: string;
  readonly days: readonly number[];
}

const DAYS: readonly string[] = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const FIRST_HOUR = 8;
const HOUR_COUNT = 10;
/** Sample figures: busiest around lunch, quieter at the weekend, so the heat has a shape to show. */
const LUNCH_HOUR = 12;
const PEAK_ORDERS = 60;
const DROP_PER_HOUR = 9;
const WEEKEND_FACTOR = 0.6;
const WEEKEND_START = 5;

export const HOURS: readonly HourRow[] = Array.from({ length: HOUR_COUNT }, (_hour, index) => {
  const hour = FIRST_HOUR + index;
  const base = Math.max(4, PEAK_ORDERS - Math.abs(hour - LUNCH_HOUR) * DROP_PER_HOUR);
  return {
    hour: `${String(hour).padStart(2, "0")}:00`,
    days: DAYS.map((_day, day) => Math.round(base * (day >= WEEKEND_START ? WEEKEND_FACTOR : 1) + ((day * 7 + index * 3) % 9))),
  };
});

/** A row's id: its hour. */
function getHourId(row: HourRow): string {
  return row.hour;
}

/** One extent over the whole grid, so a tint means the same number in every column. */
const EXTENT = extentOf(HOURS.flatMap((row) => row.days));

/** Every day's cell on the heat scale: the renderer picks one of five tints from where the value sits in the extent. */
const HEAT: CellRendererSpec<HourRow> = cellRenderer<HourRow, "heatmap">("heatmap", {
  min: EXTENT.min,
  max: EXTENT.max,
  format: { maximumFractionDigits: 0 },
});

const COLUMNS: readonly DataTableColumnDef<HourRow>[] = [
  { accessorKey: "hour", header: "Hour", size: 90 },
  ...DAYS.map((day, index): DataTableColumnDef<HourRow> => ({
    id: day,
    header: day,
    size: 72,
    accessorFn: (row: HourRow): number => itemAt(row.days, index, 0),
    cell: analyticsCell(HEAT),
    meta: { align: "end", label: day },
  })),
];

/** Compact rows, so the whole week fits the frame. */
const INITIAL_STATE: Partial<GridState> = { density: "compact" };

/**
 * Recipe: a heatmap. The recipe works out one extent for the whole grid; the kit's heatmap renderer tints each cell by
 * where its number sits in it, in token tones that hold in light and dark mode, and names the level for screen readers.
 */
export function DataTableRecipeHeatmap(): React.JSX.Element {
  return (
    <DataTableFrame title="Orders by hour" description="Each weekday's orders in each opening hour; darker is busier.">
      <DataTable data={HOURS} columns={COLUMNS} getRowId={getHourId} aria-label="Orders by hour" initialState={INITIAL_STATE} />
    </DataTableFrame>
  );
}
