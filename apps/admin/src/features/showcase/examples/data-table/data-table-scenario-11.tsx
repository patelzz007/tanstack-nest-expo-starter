// ReUI Advanced scenario 11, Factory Scorecard (PRESETS.md §11): 26 supplying factories ranked by spend, with how many
// places each moved since the last ranking, on-time-in-full on one shared lane against the common goal, and the
// next-buy call with the reason for it. A band of key figures rolls up the factories the search leaves.
//
// The plain path, not `scorecardPreset()`: the scenario asks for sorting by spend and pinned rank and factory columns,
// and the analytics view draws neither sort buttons nor pinning. Its conditional formatting (OTIF against the goal) is
// the bullet's per-row tone, so nothing needs the analytics view.

import type { CellTone } from "@repo/ui-kit-logic";
import type { BadgeVariant } from "@repo/ui/components/badge";
import {
  analyticsCell,
  columnPinning,
  columnVisibility,
  DataTable,
  globalSearch,
  keyboardNavigation,
  sorting,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridState,
} from "@repo/ui/components/data-table";
import { cellRenderer } from "@repo/ui/components/data-table-cells/data-table-cells";
import * as React from "react";

import {
  FACTORY_OTIF_GOAL,
  factoryScorecardDataset,
  FactoryRowSchema,
  SAMPLE_CURRENCY,
  type FactoryRow,
} from "@/features/showcase/sample-data/data-grid";

import { scenarioKpiBand } from "./data-table-scenario-parts";

/** The factories, the same every time: ranked by spend, highest first. */
const FACTORIES: readonly FactoryRow[] = factoryScorecardDataset.rows().toArray();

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
    cell: analyticsCell(cellRenderer<FactoryRow, "currency">("currency", { currency: SAMPLE_CURRENCY })),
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
function factoryFeatures(): readonly DataTableFeature[] {
  return [
    scenarioKpiBand({
      label: "Key figures of the factories shown",
      schema: FactoryRowSchema,
      kpis: factoryScorecardDataset.kpis,
    }),
    globalSearch(),
    // TODO(#51 wiring): quickFilters() — one segment per next-buy call, so a buyer sees every Exit at once.
    sorting(),
    columnVisibility(),
    columnPinning(),
    keyboardNavigation(),
    // TODO(#51 wiring): exporting({ formats: ["csv", "xlsx"] }) — the scorecard as shown, for the sourcing review.
  ];
}

/**
 * Scenario 11. Sort by spend (the default), OTIF or the move; the rank and factory stay pinned while the lane scrolls.
 * Each OTIF bullet shares one lane with the goal tick, tinted green at the goal, amber within three points, red below.
 */
export function DataTableScenario11Example(): React.JSX.Element {
  const [features] = React.useState(factoryFeatures);
  return (
    <DataTable
      data={FACTORIES}
      columns={COLUMNS}
      getRowId={(factory: FactoryRow): string => factory.id}
      aria-label="Factory scorecard"
      features={features}
      initialState={INITIAL_STATE}
      className="w-full"
    />
  );
}
