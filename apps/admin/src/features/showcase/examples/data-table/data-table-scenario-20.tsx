// Advanced scenario 20, Scale-up Index (#51, PRESETS.md): twelve states ranked by an invented scale-up score, with a
// medal for the top three and the places each moved since last year, the state's code and region as its map rail,
// and Yes / No / N/A cells for what it offers growing companies. Sorting, the two pinned columns and the key figures
// are the grid's; the ranking itself comes ready-made from the seeded dataset.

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

import { scaleUpIndexDataset, SCALE_UP_CHECKS, type ScaleUpRow } from "@/features/showcase/sample-data/data-grid";

import { ScenarioKpiBand } from "./data-table-scenario-kit-16-30";

/** The twelve ranked states, the same every time. */
export const SCALE_UP_ROWS: readonly ScaleUpRow[] = scaleUpIndexDataset.rows().toArray();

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
  sorting: [{ id: "rank", desc: false }],
  columnPinning: { start: ["rank", "state"], end: [] },
};

/** The ranked index under its two key figures: scale-ups and funding raised across the states shown. */
export function DataTableScenario20Example(): React.JSX.Element {
  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <ScenarioKpiBand kpis={scaleUpIndexDataset.kpis(SCALE_UP_ROWS)} label="Scale-up index key figures" />
      <DataTable
        data={SCALE_UP_ROWS}
        columns={SCALE_UP_COLUMNS}
        getRowId={scaleUpIndexDataset.rowId}
        features={FEATURES}
        initialState={INITIAL_STATE}
        aria-label="Scale-up index"
      />
    </div>
  );
}
