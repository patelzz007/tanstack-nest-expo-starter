// ReUI Advanced scenario 11, Factory Scorecard (PRESETS.md §11): 26 supplying factories ranked by spend, with how many
// places each moved since the last ranking, on-time-in-full on one shared lane against the common goal, and the
// next-buy call with the reason for it. A band of key figures rolls up the factories the search and the call leave: one
// preset per next-buy call shows, say, every Exit at once. The Export menu writes the scorecard shown as CSV or Excel.
//
// The plain path, not `scorecardPreset()`: the scenario asks for sorting by spend and pinned rank and factory columns,
// and the analytics view draws neither sort buttons nor pinning. Its conditional formatting (OTIF against the goal) is
// the bullet's per-row tone, so nothing needs the analytics view. The call presets are quick filters over the filter
// builder's tree, which `quickFilters()` needs; the builder also offers the country, the category and OTIF.

import { FACTORY_OTIF_GOAL, type FactoryRow, FactoryRowSchema, SHOWCASE_CURRENCY } from "@repo/contracts/showcase";
import type { CellTone } from "@repo/ui-kit-logic";
import type { BadgeVariant } from "@repo/ui/components/badge";
import {
  analyticsCell,
  columnPinning,
  columnVisibility,
  DataTable,
  filterBuilder,
  filtering,
  globalSearch,
  keyboardNavigation,
  quickFilters,
  sorting,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridState,
} from "@repo/ui/components/data-table";
import { cellRenderer } from "@repo/ui/components/data-table-cells/data-table-cells";
import * as React from "react";

import {
  useShowcaseDatasetMeta,
  useShowcaseDatasetRowsForAnalytics,
} from "@/features/showcase/application/showcase-dataset-source";
import { type ShowcaseKpi, showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { kpisOverRows } from "./data-table-scenario-kit-16-30";
import { choicePresets, exportingTo, scenarioKpiBand, type ExampleExportProps } from "./data-table-scenario-parts";

/** The dataset the scenario reads: the 26 factories, on the API. */
export const FACTORY_DATASET = "factory-scorecard";

/** The OTIF lane every factory shares, in percent, so the bars compare. */
const OTIF_LANE = { min: 70, max: 100 };

/** The OTIF bands behind each bullet, lowest first: they match the bands the calls follow. */
const OTIF_BANDS = [
  { upTo: 85, label: "Far below goal" },
  { upTo: 92, label: "Below goal" },
  { upTo: FACTORY_OTIF_GOAL, label: "Close to goal" },
  { upTo: OTIF_LANE.max, label: "At goal" },
];

/** The tone of a factory's OTIF: at or above the goal, within three points of it, or further below. */
export function otifTone(factory: FactoryRow): CellTone {
  if (factory.otif >= factory.otifGoal) return "success";
  return factory.otif >= factory.otifGoal - 3 ? "warning" : "danger";
}

/** The badge a next-buy call wears. */
export function callVariant(call: FactoryRow["call"]): BadgeVariant {
  switch (call) {
    case "Increase":
      return "success";
    case "Hold":
      return "info";
    case "Reduce":
      return "warning";
    case "Exit":
      return "destructive";
  }
}

/** The next-buy calls, best first, as the filter builder and the call presets offer them. */
const CALLS = ["Increase", "Hold", "Reduce", "Exit"].map((call) => ({ value: call, label: call }));

/** The columns. */
const COLUMNS: readonly DataTableColumnDef<FactoryRow>[] = [
  {
    accessorKey: "rank",
    header: "Rank",
    size: 110,
    meta: { description: "Rank by spend, with the places moved since the last ranking" },
    cell: analyticsCell(
      cellRenderer<FactoryRow, "rank">("rank", {
        medals: true,
        movementFor: (factory: FactoryRow): number => factory.rankChange,
      }),
    ),
  },
  { accessorKey: "factory", header: "Factory", size: 230 },
  { accessorKey: "country", header: "Country", size: 140 },
  {
    accessorKey: "category",
    header: "Category",
    size: 130,
    cell: analyticsCell(cellRenderer<FactoryRow, "badge">("badge", { variant: "outline" })),
  },
  {
    accessorKey: "spend",
    header: "Spend",
    size: 150,
    meta: { align: "end" },
    cell: analyticsCell(cellRenderer<FactoryRow, "currency">("currency", { currency: SHOWCASE_CURRENCY })),
  },
  {
    accessorKey: "rankChange",
    header: "Move",
    size: 124,
    meta: { align: "end", description: "Places moved since the last ranking; up is a better rank" },
    cell: analyticsCell(cellRenderer<FactoryRow, "trend">("trend", {})),
  },
  {
    accessorKey: "otif",
    header: "OTIF",
    size: 220,
    meta: { description: `On time in full, on one lane from 70 % to 100 %, against the ${String(FACTORY_OTIF_GOAL)} % goal` },
    cell: analyticsCell(
      cellRenderer<FactoryRow, "bar">("bar", {
        variant: "bullet",
        min: OTIF_LANE.min,
        max: OTIF_LANE.max,
        targetFor: (factory: FactoryRow): number => factory.otifGoal,
        bands: OTIF_BANDS,
        toneFor: otifTone,
        format: { maximumFractionDigits: 1, minimumFractionDigits: 1 },
      }),
    ),
  },
  {
    accessorKey: "call",
    header: "Next buy",
    size: 120,
    cell: analyticsCell(
      cellRenderer<FactoryRow, "badge">("badge", {
        variantFor: (factory: FactoryRow): BadgeVariant => callVariant(factory.call),
      }),
    ),
  },
  { accessorKey: "callReason", header: "Why", size: 340 },
];

/** Rank and factory pinned at the start, sorted by spend, highest first. */
const INITIAL_STATE: Partial<GridState> = {
  columnPinning: { start: ["rank", "factory"], end: [] },
  sorting: [{ id: "spend", desc: true }],
};

/** The features, built once: the table reads its list on the first render. */
/** The figures with the factories below the OTIF goal counted over `records`, so the band follows the search. */
export function countedFigures(figures: readonly ShowcaseKpi[], records: readonly FactoryRow[]): ShowcaseKpi[] {
  return figures.map((kpi: ShowcaseKpi): ShowcaseKpi => {
    if (kpi.id !== "below-goal") return kpi;
    const current = records.filter((row: FactoryRow): boolean => row.otif < FACTORY_OTIF_GOAL).length;
    return { ...kpi, value: { ...kpi.value, current } };
  });
}

function factoryFeatures(
  figures: readonly ShowcaseKpi[],
  exportSink: ExampleExportProps["exportSink"],
): readonly DataTableFeature[] {
  return [
    scenarioKpiBand({
      label: "Key figures of the factories shown",
      schema: FactoryRowSchema,
      kpis: (records: readonly FactoryRow[]): readonly ShowcaseKpi[] => countedFigures(kpisOverRows(figures, records), records),
    }),
    globalSearch(),
    filtering(),
    filterBuilder({
      columns: {
        call: { kind: "enum", label: "Next buy", options: CALLS },
        country: { kind: "text" },
        category: { kind: "text" },
        otif: { kind: "number", label: "OTIF, %" },
      },
    }),
    quickFilters({ presets: choicePresets("call", CALLS), labels: { presets: "Next-buy call" } }),
    sorting(),
    columnVisibility(),
    columnPinning(),
    keyboardNavigation(),
    exportingTo(exportSink, { title: "Factory scorecard", formats: ["csv", "xlsx"] }),
  ];
}

/**
 * Scenario 11. Sort by spend (the default), OTIF or the move; the rank and factory stay pinned while the lane scrolls.
 * Each OTIF bullet shares one lane with the goal tick, tinted green at the goal, amber within three points, red below.
 * Press a next-buy call to see only its factories; Export writes the scorecard shown for the sourcing review.
 */
export function DataTableScenario11Example({ exportSink }: ExampleExportProps = {}): React.JSX.Element {
  // analytics: wired by the analytics track. The scorecard grouping, totals and the key figures of the rows shown still run in the browser, over every row, until the
  // analytics track gives this table a server port.
  const rows = useShowcaseDatasetRowsForAnalytics(FACTORY_DATASET, FactoryRowSchema);
  const kpis = showcaseKpisOf(useShowcaseDatasetMeta(FACTORY_DATASET).kpis);
  const [features] = React.useState((): readonly DataTableFeature[] => factoryFeatures(kpis, exportSink));
  return (
    <DataTable
      data={rows}
      columns={COLUMNS}
      getRowId={(factory: FactoryRow): string => factory.id}
      aria-label="Factory scorecard"
      features={features}
      initialState={INITIAL_STATE}
      className="w-full"
    />
  );
}
