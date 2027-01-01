import { type KpiUnit, type WeeklyKpiRow, WeeklyKpiRowSchema } from "@repo/contracts/showcase";
import type { CellTone } from "@repo/ui-kit-logic";
import { analyticsCell, DataTable, type DataTableColumnDef, type GridState } from "@repo/ui/components/data-table";
import {
  cellRenderer,
  TrendCell,
  type CellRendererSpec,
  type TrendCellConfig,
} from "@repo/ui/components/data-table-cells/data-table-cells";
import type * as React from "react";

import { useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";

import { DataTableFrame } from "./data-table-frame";
import { percentChange, trendOf } from "./data-table-recipe-helpers";

/** One metric, with its last eight weeks and its unit: the API's `weekly-kpis` dataset. */
type Kpi = WeeklyKpiRow;

/** The API's dataset of the five metrics. */
const KPIS_DATASET = "weekly-kpis";
const KPI_COUNT = 5;

/** Each unit's way of writing a figure. */
const FORMATS: Readonly<Record<KpiUnit, Intl.NumberFormat>> = {
  money: new Intl.NumberFormat("en-MY", { style: "currency", currency: "MYR", maximumFractionDigits: 0 }),
  count: new Intl.NumberFormat("en-MY"),
  share: new Intl.NumberFormat("en-MY", { style: "percent", maximumFractionDigits: 1 }),
};

/** A metric's figure, written in its unit. */
export function formatKpi(kpi: Kpi, value: number): string {
  return FORMATS[kpi.unit].format(value);
}

/** Every metric in one read (the table has no pager). */
const EVERY_KPI: Partial<GridState> = { pagination: { kind: "offset", pageIndex: 0, pageSize: KPI_COUNT } };

/** The last two weeks of a metric: what it is now, and what it was. */
export function lastTwo(kpi: Kpi): { readonly previous: number; readonly current: number } {
  const [previous = 0, current = 0] = kpi.weeks.slice(-2);
  return { previous, current };
}

/** Whether a move is good news, bad news or neither. */
export type MoveTone = "good" | "bad" | "neutral";

/** Whether the latest move is good, bad or neither, for a metric that is better going `better`. */
export function moveTone(kpi: Kpi): MoveTone {
  const { previous, current } = lastTwo(kpi);
  const trend = trendOf(previous, current);
  if (trend === "flat") {
    return "neutral";
  }
  return trend === kpi.better ? "good" : "bad";
}

/** The change since last week in percent, or `null` for a metric that had nothing the week before. */
export function weeklyChange(kpi: Kpi): number | null {
  const { previous, current } = lastTwo(kpi);
  return percentChange(previous, current);
}

/** The sparkline's tone: the good or bad news of the latest move, so the line and the change agree. */
const SPARK_TONE: Readonly<Record<MoveTone, CellTone>> = { good: "success", bad: "danger", neutral: "neutral" };

/** Eight weeks as a line, named with its direction and both ends. */
const LAST_EIGHT_WEEKS: CellRendererSpec<Kpi> = cellRenderer<Kpi, "sparkline">("sparkline", {
  points: (kpi: Kpi): readonly number[] => kpi.weeks,
  toneFor: (kpi: Kpi): CellTone => SPARK_TONE[moveTone(kpi)],
});

/** The change, coloured by whether a rise is good news for the metric: a rise in tickets is bad. */
const CHANGE_CONFIG: Readonly<Record<Kpi["better"], TrendCellConfig>> = {
  up: { unit: "percent", polarity: "higher" },
  down: { unit: "percent", polarity: "lower" },
};

/** A metric's id. */
function getKpiId(kpi: Kpi): string {
  return kpi.id;
}

const COLUMNS: readonly DataTableColumnDef<Kpi>[] = [
  { accessorKey: "name", header: "Metric", size: 180 },
  {
    id: "current",
    header: "This week",
    size: 130,
    cell: ({ row }): React.JSX.Element => (
      <span className="font-medium tabular-nums">{formatKpi(row.original, lastTwo(row.original).current)}</span>
    ),
    meta: { align: "end" },
  },
  {
    id: "change",
    header: "Change",
    size: 110,
    accessorFn: weeklyChange,
    // The polarity is the metric's own, so this cell picks the renderer's config by row.
    cell: ({ row }): React.JSX.Element => (
      <TrendCell row={row.original} value={weeklyChange(row.original)} config={CHANGE_CONFIG[row.original.better]} />
    ),
    meta: { align: "end" },
  },
  { id: "trend", header: "Last 8 weeks", size: 130, accessorFn: getKpiId, cell: analyticsCell(LAST_EIGHT_WEEKS) },
];

/**
 * Recipe: KPIs with sparklines. Each metric shows this week, the change since last week coloured by whether that is
 * good news for that metric (a rise in tickets is bad), and an eight-week sparkline from the kit's renderer.
 */
export function DataTableRecipeKpi(): React.JSX.Element {
  const source = useShowcaseDatasetSource(KPIS_DATASET, WeeklyKpiRowSchema);
  return (
    <DataTableFrame title="Key figures" description="This week against last, and the last eight weeks.">
      <DataTable source={source} initialState={EVERY_KPI} columns={COLUMNS} getRowId={getKpiId} aria-label="Key figures" />
    </DataTableFrame>
  );
}
