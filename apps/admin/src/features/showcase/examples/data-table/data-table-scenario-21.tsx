// Advanced scenario 21, Sales to Target (#51, PRESETS.md): sixteen territories, one per state, under their region's
// rail, with actual, target, signed variance and a heat-filled attainment for December, October to December and the
// year to date, and a strip of each month's attainment. The rails, subtotal rows, the grand total pinned to the bottom
// and the key figures are the financial preset's; every figure comes ready-made from the seeded dataset, in MYR.

import {
  SALES_TO_TARGET_MONTHS,
  type SalesToTargetRow,
  SalesToTargetRowSchema,
  SHOWCASE_CURRENCY,
} from "@repo/contracts/showcase";
import {
  analyticsCell,
  DataTable,
  financialPreset,
  type DataTableAnalyticsState,
  type DataTableColumnDef,
  type DataTableFeature,
  type FinancialPresetOptions,
  type MeasureOptions,
} from "@repo/ui/components/data-table";
import { cellRenderer, type StripTile } from "@repo/ui/components/data-table-cells/data-table-cells";
import type * as React from "react";

import {
  useShowcaseDatasetMeta,
  useShowcaseDatasetRowsForAnalytics,
} from "@/features/showcase/application/showcase-dataset-source";
import { showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { dataTableKpis } from "./data-table-scenario-kit-16-30";

/** The dataset the scenario reads: the territories, on the API. */
export const SALES_TO_TARGET_DATASET = "sales-to-target";

/** A row's id. */
function salesToTargetId(row: SalesToTargetRow): string {
  return row.id;
}

/** One span of the board: its column prefix, its header, and how a row's attainment over it is read. */
interface Span {
  readonly prefix: "month" | "quarter" | "ytd";
  readonly label: string;
  readonly attainment: (row: SalesToTargetRow) => number;
}

/** December, the last three months and the year to date. */
const SPANS: readonly Span[] = [
  { prefix: "month", label: "December", attainment: (row: SalesToTargetRow): number => row.monthAttainment },
  { prefix: "quarter", label: "Oct–Dec", attainment: (row: SalesToTargetRow): number => row.quarterAttainment },
  { prefix: "ytd", label: "Year to date", attainment: (row: SalesToTargetRow): number => row.ytdAttainment },
];

/** Attainment at or over this is on target. */
const ON_TARGET = 100;
/** Attainment at or over this, but under target, is close. */
const NEAR_TARGET = 90;

/** How an attainment reads: on target, close, or below. */
export function attainmentTone(attainment: number): "success" | "warning" | "danger" {
  if (attainment >= ON_TARGET) return "success";
  return attainment >= NEAR_TARGET ? "warning" : "danger";
}

/** One month's tile: its words, tone and fill, so a state is never told by colour alone. */
export function attainmentTile(attainment: number): StripTile {
  switch (attainmentTone(attainment)) {
    case "success":
      return { label: "On target", tone: "success", fill: "solid" };
    case "warning":
      return { label: "Within 10% of target", tone: "warning", fill: "soft" };
    case "danger":
      return { label: "Below target", tone: "danger", fill: "outline" };
  }
}

/** A territory's monthly attainment as tiles, oldest first; a month the record lacks is left out. */
export function monthTiles(attainment: Readonly<Record<string, number>>, months: readonly string[]): StripTile[] {
  const byMonth = new Map(Object.entries(attainment));
  return months.flatMap((month): StripTile[] => {
    const value = byMonth.get(month);
    return value === undefined ? [] : [attainmentTile(value)];
  });
}

/** An actual, target or variance: whole ringgit, compact enough for twelve money columns side by side. */
function moneyCell(signed: boolean): DataTableColumnDef<SalesToTargetRow>["cell"] {
  return analyticsCell(
    cellRenderer<SalesToTargetRow, "currency">("currency", {
      currency: SHOWCASE_CURRENCY,
      format: { notation: "compact", signDisplay: signed ? "exceptZero" : "auto" },
    }),
  );
}

/** One span's four columns under its header: actual, target, signed variance and the heat-filled attainment. */
function spanColumns({ prefix, label, attainment }: Span): DataTableColumnDef<SalesToTargetRow> {
  return {
    id: prefix,
    header: label,
    columns: [
      {
        accessorKey: `${prefix}Actual`,
        header: "Actual",
        cell: moneyCell(false),
        meta: { label: `${label} actual`, align: "end" },
      },
      {
        accessorKey: `${prefix}Target`,
        header: "Target",
        cell: moneyCell(false),
        meta: { label: `${label} target`, align: "end" },
      },
      {
        accessorKey: `${prefix}Variance`,
        header: "Variance",
        cell: moneyCell(true),
        meta: { label: `${label} variance`, align: "end" },
      },
      {
        accessorKey: `${prefix}Attainment`,
        header: "%",
        cell: analyticsCell(
          cellRenderer<SalesToTargetRow, "heatmap">("heatmap", {
            min: 70,
            max: 130,
            percentage: { maximumFractionDigits: 0 },
            toneFor: (row: SalesToTargetRow): "success" | "warning" | "danger" => attainmentTone(attainment(row)),
          }),
        ),
        meta: { label: `${label} attainment`, align: "end" },
      },
    ],
  };
}

/** The board's columns: the territory, its region and rep, the three spans, then the months' strip. */
export const SALES_TO_TARGET_COLUMNS: readonly DataTableColumnDef<SalesToTargetRow>[] = [
  {
    accessorKey: "territory",
    header: "Territory",
    cell: analyticsCell(cellRenderer<SalesToTargetRow, "text">("text", {})),
    meta: { label: "Territory" },
  },
  {
    accessorKey: "region",
    header: "Region",
    cell: analyticsCell(cellRenderer<SalesToTargetRow, "badge">("badge", { variant: "outline" })),
    meta: { label: "Region" },
  },
  {
    accessorKey: "rep",
    header: "Rep",
    cell: analyticsCell(cellRenderer<SalesToTargetRow, "avatar">("avatar", {})),
    meta: { label: "Rep" },
  },
  ...SPANS.map(spanColumns),
  {
    accessorKey: "monthlyAttainment",
    header: "Jan–Dec",
    cell: analyticsCell(
      cellRenderer<SalesToTargetRow, "strip">("strip", {
        tiles: (row: SalesToTargetRow): StripTile[] => monthTiles(row.monthlyAttainment, SALES_TO_TARGET_MONTHS),
      }),
    ),
    meta: { label: "Attainment by month" },
  },
];

/** A money measure summed over a region, written compactly. */
function moneySum(column: string): MeasureOptions {
  return {
    column,
    kind: "money",
    currency: SHOWCASE_CURRENCY,
    aggregations: ["sum"],
    format: { type: "currency", currency: SHOWCASE_CURRENCY, notation: "compact" },
  };
}

/** A span's attainment over a region: each territory's weighted by its target, which is the region's actual ÷ target. */
function attainmentOfRegion(prefix: string): MeasureOptions {
  return {
    column: `${prefix}Attainment`,
    aggregations: ["weightedAverage"],
    weightColumn: `${prefix}Target`,
    format: { type: "percentage", maximumFractionDigits: 0 },
  };
}

/** A negative variance is written strong in the danger tone, so a miss reads before its number does. */
const RULES: FinancialPresetOptions["rules"] = SPANS.map(({ prefix }) => ({
  id: `${prefix}-miss`,
  columnId: `${prefix}Variance`,
  condition: { kind: "threshold", operator: "lt", value: 0 },
  style: { tone: "danger", weight: "strong" },
}));

/** Region rails with a subtotal row under each, the grand total pinned at the bottom, the key figures, the rules. */
const FEATURES: readonly DataTableFeature[] = financialPreset({
  grouping: { columns: ["region"] },
  measures: SPANS.flatMap(({ prefix }): MeasureOptions[] => [
    moneySum(`${prefix}Actual`),
    moneySum(`${prefix}Target`),
    moneySum(`${prefix}Variance`),
    attainmentOfRegion(prefix),
  ]),
  analytics: { chart: false },
  rules: RULES,
});

/** One rail per region. */
const INITIAL_ANALYTICS: Partial<DataTableAnalyticsState> = { grouping: [{ column: "region" }] };

/** The board under its key figures: the year-to-date actual, target, variance and attainment. */
export function DataTableScenario21Example(): React.JSX.Element {
  // analytics: wired by the analytics track. The regional sections, subtotals and rules still run in the browser, over every row, until the
  // analytics track gives this table a server port.
  const rows = useShowcaseDatasetRowsForAnalytics(SALES_TO_TARGET_DATASET, SalesToTargetRowSchema);
  const kpis = showcaseKpisOf(useShowcaseDatasetMeta(SALES_TO_TARGET_DATASET).kpis);
  return (
    <DataTable
      data={rows}
      columns={SALES_TO_TARGET_COLUMNS}
      getRowId={salesToTargetId}
      features={FEATURES}
      initialAnalyticsState={INITIAL_ANALYTICS}
      kpis={dataTableKpis(kpis)}
      aria-label="Sales to target"
    />
  );
}
