// Advanced scenario 20, Scale-up Index (#51, PRESETS.md): twelve states ranked by an invented scale-up score, with a
// medal for the top three and the places each moved since last year, the state's code and region as its map rail,
// and Yes / No / N/A cells for what it offers growing companies. Sorting, the two pinned columns and the key figures
// are the grid's; the ranking itself comes ready-made from the seeded dataset.

import { SCALE_UP_CHECKS, type ScaleUpRow, ScaleUpRowSchema } from "@repo/contracts/showcase";
import type { BadgeVariant } from "@repo/ui/components/badge";
import {
  analyticsCell,
  columnPinning,
  DataTable,
  keyboardNavigation,
  sorting,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridState,
} from "@repo/ui/components/data-table";
import { cellRenderer } from "@repo/ui/components/data-table-cells/data-table-cells";
import type * as React from "react";

import { useShowcaseDatasetMeta, useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";
import { showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { EVERY_ROW, ScenarioKpiBand } from "./data-table-scenario-kit-16-30";

/** The dataset the index reads: the 12 ranked states, on the API. */
export const SCALE_UP_DATASET = "scale-up-index";

/** A state's id. */
function stateId(row: ScaleUpRow): string {
  return row.id;
}

/** Each region's badge tone, so a region reads the same on every row. */
const REGION_TONES: ReadonlyMap<string, BadgeVariant> = new Map<string, BadgeVariant>([
  ["Northern", "blue"],
  ["Central", "violet"],
  ["Southern", "teal"],
  ["East Coast", "orange"],
  ["East Malaysia", "green"],
]);

/** A region's badge tone; an unknown region is plain. */
export function regionTone(region: string): BadgeVariant {
  return REGION_TONES.get(region) ?? "secondary";
}

/** One check column per question, under one header. */
const CHECK_COLUMNS: readonly DataTableColumnDef<ScaleUpRow>[] = SCALE_UP_CHECKS.map((check): DataTableColumnDef<ScaleUpRow> => ({
  id: check.id,
  accessorFn: (row: ScaleUpRow): string | undefined => row.checks[check.id],
  header: check.label,
  cell: analyticsCell(cellRenderer<ScaleUpRow, "check">("check", { showLabel: true })),
  enableSorting: false,
  meta: { label: check.label },
}));

/** The index's columns: rank and state pinned at the start, the score and money, then the offers. */
export const SCALE_UP_COLUMNS: readonly DataTableColumnDef<ScaleUpRow>[] = [
  {
    accessorKey: "rank",
    header: "Rank",
    cell: analyticsCell(
      cellRenderer<ScaleUpRow, "rank">("rank", { medals: true, movementFor: (row: ScaleUpRow): number => row.rankChange }),
    ),
    meta: { label: "Rank" },
  },
  {
    accessorKey: "state",
    header: "State",
    cell: analyticsCell(
      cellRenderer<ScaleUpRow, "avatar">("avatar", {
        shape: "square",
        descriptionFor: (row: ScaleUpRow): string => row.code,
      }),
    ),
    meta: { label: "State" },
  },
  {
    accessorKey: "region",
    header: "Region",
    cell: analyticsCell(
      cellRenderer<ScaleUpRow, "badge">("badge", { variantFor: (row: ScaleUpRow): BadgeVariant => regionTone(row.region) }),
    ),
    meta: { label: "Region" },
  },
  {
    accessorKey: "score",
    header: "Score",
    cell: analyticsCell(
      cellRenderer<ScaleUpRow, "progress">("progress", { max: 100, tone: "info", format: { maximumFractionDigits: 1 } }),
    ),
    meta: { label: "Score", align: "end" },
  },
  {
    accessorKey: "scaleUps",
    header: "Scale-ups",
    cell: analyticsCell(cellRenderer<ScaleUpRow, "number">("number", {})),
    meta: { label: "Scale-ups", align: "end" },
  },
  {
    accessorKey: "fundingRaised",
    header: "Funding raised",
    cell: analyticsCell(cellRenderer<ScaleUpRow, "currency">("currency", { currency: "MYR", format: { notation: "compact" } })),
    meta: { label: "Funding raised", align: "end" },
  },
  { id: "offers", header: "What the state offers", columns: [...CHECK_COLUMNS] },
];

/** Sorting (by rank to start), the rank and state pinned while the rest scroll, and the grid's keys. */
const FEATURES: readonly DataTableFeature[] = [sorting(), columnPinning(), keyboardNavigation()];

/** Opens ranked, with the rank and the state frozen at the start. */
const INITIAL_STATE: Partial<GridState> = {
  pagination: EVERY_ROW,
  sorting: [{ id: "rank", desc: false }],
  columnPinning: { start: ["rank", "state"], end: [] },
};

/** The ranked index under its two key figures: scale-ups and funding raised across the states shown. */
export function DataTableScenario20Example(): React.JSX.Element {
  const source = useShowcaseDatasetSource(SCALE_UP_DATASET, ScaleUpRowSchema);
  const kpis = showcaseKpisOf(useShowcaseDatasetMeta(SCALE_UP_DATASET).kpis);
  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <ScenarioKpiBand kpis={kpis} label="Scale-up index key figures" />
      <DataTable
        source={source}
        columns={SCALE_UP_COLUMNS}
        getRowId={stateId}
        features={FEATURES}
        initialState={INITIAL_STATE}
        aria-label="Scale-up index"
      />
    </div>
  );
}
