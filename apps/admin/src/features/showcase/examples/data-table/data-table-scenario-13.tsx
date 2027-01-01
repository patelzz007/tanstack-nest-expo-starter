// ReUI Advanced scenario 13, HR Scorecard (PRESETS.md §13): 24 people KPIs in six collapsible groups. Each KPI shows its
// actual against its target, an index (100 is on target, above it is better whichever way the KPI is good), its status
// and a 12-month trend. Every group row carries its average index; off-track KPIs are set in bold across the row, and
// a strip of key figures counts the KPIs and those on track.
//
// The analytics path (scorecardPreset): grouping, the average on each group row, the tint rules and the key figures.

import { type HrScorecardRow, HrScorecardRowSchema } from "@repo/contracts/showcase";
import {
  analyticsCell,
  DataTable,
  scorecardPreset,
  sorting,
  type DataTableAnalyticsState,
  type DataTableColumnDef,
  type DataTableFeature,
  type DataTableKpi,
  type GridState,
} from "@repo/ui/components/data-table";
import { cellRenderer, type StatusCellOption } from "@repo/ui/components/data-table-cells/data-table-cells";
import * as React from "react";

import {
  useShowcaseDatasetMeta,
  useShowcaseDatasetRowsForAnalytics,
} from "@/features/showcase/application/showcase-dataset-source";
import { tableKpiOf } from "@/features/showcase/examples/data-table/data-table-scenario-parts";
import { showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

/** The dataset the scenario reads: the people KPIs, on the API. */
export const HR_SCORECARD_DATASET = "hr-scorecard";

/** The statuses an index reads as, and their tones. */
const STATUSES: readonly StatusCellOption[] = [
  { value: "on-track", label: "On track", tone: "success" },
  { value: "at-risk", label: "At risk", tone: "warning" },
  { value: "off-track", label: "Off track", tone: "danger" },
];

/** The words for each unit. */
const UNIT_LABELS: Readonly<Record<HrScorecardRow["unit"], string>> = {
  percent: "%",
  days: "Days",
  count: "Count",
  score: "Score of 5",
};

/** How a KPI is measured and which way is good, in a few words: "Days, lower is better". */
export function measuredAs(row: HrScorecardRow): string {
  return `${UNIT_LABELS[row.unit]}, ${row.polarity} is better`;
}

/** The latest value of a series, oldest first; 0 for an empty one. */
export function latestOf(series: readonly number[]): number {
  return series.at(-1) ?? 0;
}

/** Whether the last 12 months moved the good way for the KPI: up for a higher-is-better KPI, down for the others. */
export function trendIsGood(row: HrScorecardRow): boolean {
  const first = row.trend.at(0) ?? 0;
  const last = latestOf(row.trend);
  return row.polarity === "higher" ? last >= first : last <= first;
}

/** The tone of an index's tint: its status's. */
function indexTone(row: HrScorecardRow): "success" | "warning" | "danger" {
  if (row.status === "on-track") {
    return "success";
  }
  return row.status === "at-risk" ? "warning" : "danger";
}

/** One decimal, as the dataset measures actuals and targets. */
const ONE_DECIMAL = { maximumFractionDigits: 1 };

/** The columns: the KPI, how it is measured, its owner, actual and target, the index, the status and the trend. */
const COLUMNS: readonly DataTableColumnDef<HrScorecardRow>[] = [
  { accessorKey: "kpi", header: "KPI", size: 220 },
  {
    accessorKey: "group",
    header: "Group",
    size: 180,
    cell: analyticsCell(cellRenderer<HrScorecardRow, "badge">("badge", { variant: "outline" })),
  },
  {
    id: "measure",
    accessorFn: measuredAs,
    header: "Measured as",
    size: 170,
    cell: analyticsCell(cellRenderer<HrScorecardRow, "badge">("badge", { variant: "secondary" })),
  },
  {
    accessorKey: "owner",
    header: "Owner",
    size: 180,
    cell: analyticsCell(cellRenderer<HrScorecardRow, "avatar">("avatar", {})),
  },
  {
    accessorKey: "actual",
    header: "Actual",
    size: 100,
    meta: { align: "end" },
    cell: analyticsCell(cellRenderer<HrScorecardRow, "number">("number", { format: ONE_DECIMAL })),
  },
  {
    accessorKey: "target",
    header: "Target",
    size: 100,
    meta: { align: "end" },
    // TODO(#51 engine): editing() with validation() and history() — the target is editable (a positive number), with
    // Undo; the index and status follow the new target.
    cell: analyticsCell(cellRenderer<HrScorecardRow, "number">("number", { format: ONE_DECIMAL })),
  },
  {
    accessorKey: "index",
    header: "Index",
    size: 110,
    meta: { align: "end", description: "100 is on target; above it is better than target" },
    cell: analyticsCell(
      cellRenderer<HrScorecardRow, "heatmap">("heatmap", {
        thresholds: [80, 90, 100, 110],
        toneFor: indexTone,
        format: ONE_DECIMAL,
      }),
    ),
  },
  {
    accessorKey: "status",
    header: "Status",
    size: 120,
    cell: analyticsCell(cellRenderer<HrScorecardRow, "status">("status", { options: STATUSES })),
  },
  {
    id: "trend",
    accessorFn: (row: HrScorecardRow): number => latestOf(row.trend),
    header: "12 months",
    size: 140,
    cell: analyticsCell(
      cellRenderer<HrScorecardRow, "sparkline">("sparkline", {
        points: (row: HrScorecardRow): readonly number[] => row.trend,
        toneFor: (row: HrScorecardRow): "success" | "danger" => (trendIsGood(row) ? "success" : "danger"),
        format: ONE_DECIMAL,
      }),
    ),
  },
];

/** Grouped by KPI group; within a group, the weakest index first. */
const INITIAL_ANALYTICS_STATE: Partial<DataTableAnalyticsState> = { grouping: [{ column: "group" }] };
const INITIAL_STATE: Partial<GridState> = { sorting: [{ id: "index", desc: false }] };

/** The features, built once: the table reads its list on the first render. */
function hrFeatures(): readonly DataTableFeature[] {
  return [
    sorting(),
    ...scorecardPreset({
      grouping: { columns: ["group", "owner", "status"] },
      measures: [{ column: "index", aggregations: ["average", "min"] }],
      // Each group's figures on its own row, and no grand total: a scorecard of indexes averages, it does not add up.
      totals: { subtotals: "header", grandTotal: false },
      rules: [
        {
          id: "off-track-row",
          scope: "row",
          columnId: "index",
          condition: { kind: "threshold", operator: "lt", value: 90 },
          style: { weight: "strong" },
        },
      ],
      analytics: { chart: false, labels: { keyFigures: "Key figures of the HR scorecard" } },
    }),
  ];
}

/**
 * Scenario 13. Each group row shows its average and lowest index; open or close a group from its row. Bold rows are
 * off track (an index under 90). The key figures above count the KPIs, their average index against 100, and those on
 * track.
 */
export function DataTableScenario13Example(): React.JSX.Element {
  // analytics: wired by the analytics track. The group bands and the index rules still run in the browser, over every row, until the
  // analytics track gives this table a server port.
  const rows = useShowcaseDatasetRowsForAnalytics(HR_SCORECARD_DATASET, HrScorecardRowSchema);
  const kpis = showcaseKpisOf(useShowcaseDatasetMeta(HR_SCORECARD_DATASET).kpis);
  const figures = React.useMemo((): DataTableKpi[] => kpis.map(tableKpiOf), [kpis]);
  const [features] = React.useState(hrFeatures);
  return (
    <DataTable
      data={rows}
      columns={COLUMNS}
      getRowId={(row: HrScorecardRow): string => row.id}
      aria-label="HR scorecard"
      features={features}
      initialState={INITIAL_STATE}
      initialAnalyticsState={INITIAL_ANALYTICS_STATE}
      kpis={figures}
    />
  );
}
