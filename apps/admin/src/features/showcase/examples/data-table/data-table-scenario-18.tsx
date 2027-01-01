// Advanced scenario 18, Supplier Quality Board (#51, PRESETS.md): one row per supplier, with every inspected lot
// plotted as a dot on one shared 0–100 score axis (the dashed line is the accept score, 70), the accept rate against
// its 90 % target, defects per million as a heat tint, and twelve months of accept rate and spend as sparklines.
// Sorting, the category filter, resizable columns and the pinned supplier are the grid's.
//
// PRESETS.md lists `conditionalFormatting()`. It would draw the analytics view, where the filter, the pinning and the
// resize handles do not reach, so the renderers' own tones flag the weak suppliers instead.

import {
  analyticsCell,
  columnPinning,
  columnSizing,
  DataTable,
  filtering,
  keyboardNavigation,
  sorting,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridFilterOption,
  type GridState,
} from "@repo/ui/components/data-table";
import { cellRenderer, type ProgressCellConfig } from "@repo/ui/components/data-table-cells/data-table-cells";
import type * as React from "react";

import {
  SUPPLIER_ACCEPT_SCORE,
  SUPPLIER_SCORE_AXIS,
  supplierQualityBoardDataset,
  type SupplierQualityRow,
} from "@/features/showcase/sample-data/data-grid";

import { ScenarioKpiBand } from "./data-table-scenario-kit-16-30";

/** The 28 suppliers, the same every time. */
export const SUPPLIER_ROWS: readonly SupplierQualityRow[] = supplierQualityBoardDataset.rows().toArray();

/** The accept rate a supplier aims for, the same as the key figure's target. */
export const ACCEPT_RATE_TARGET = 90;

/** Sen in a ringgit: the spend sparkline is drawn in ringgit. */
const SEN_PER_RINGGIT = 100;

/** A tone a renderer takes. */
type Tone = NonNullable<ProgressCellConfig<SupplierQualityRow>["tone"]>;

/** An accept rate against the target: at or above it is good, within fifteen points a warning, else a miss. */
export function acceptTone(rate: number): Tone {
  if (rate >= ACCEPT_RATE_TARGET) return "success";
  return rate >= ACCEPT_RATE_TARGET - 15 ? "warning" : "danger";
}

/** The categories the suppliers fall in, in alphabetical order, as the filter's choices. */
export function categoryOptions(rows: readonly SupplierQualityRow[]): GridFilterOption[] {
  return [...new Set(rows.map((row): string => row.category))]
    .toSorted((left, right): number => left.localeCompare(right))
    .map((category): GridFilterOption => ({ value: category, label: category }));
}

/** The board's columns: the supplier pinned, who they are, the lots on the shared axis, then the trends. */
export const SUPPLIER_COLUMNS: readonly DataTableColumnDef<SupplierQualityRow>[] = [
  { accessorKey: "supplier", header: "Supplier", size: 200, meta: { label: "Supplier" } },
  {
    accessorKey: "category",
    header: "Category",
    cell: analyticsCell(cellRenderer<SupplierQualityRow, "badge">("badge", { variant: "outline" })),
    meta: { label: "Category" },
  },
  { accessorKey: "country", header: "Country", meta: { label: "Country" } },
  {
    id: "lotScores",
    accessorFn: (row: SupplierQualityRow): number => row.lotScores.length,
    header: `Lot scores (accept at ${String(SUPPLIER_ACCEPT_SCORE)})`,
    size: 220,
    enableSorting: false,
    cell: analyticsCell(
      cellRenderer<SupplierQualityRow, "strip">("strip", {
        variant: "swarm",
        min: SUPPLIER_SCORE_AXIS.min,
        max: SUPPLIER_SCORE_AXIS.max,
        threshold: SUPPLIER_ACCEPT_SCORE,
        points: (row: SupplierQualityRow): readonly number[] => row.lotScores,
        toneFor: (row: SupplierQualityRow): Tone => acceptTone(row.acceptRate),
        format: { type: "number", maximumFractionDigits: 0 },
      }),
    ),
    meta: { label: "Lot scores" },
  },
  {
    accessorKey: "lotsInspected",
    header: "Lots",
    cell: analyticsCell(cellRenderer<SupplierQualityRow, "number">("number", {})),
    meta: { label: "Lots inspected", align: "end" },
  },
  {
    accessorKey: "acceptRate",
    header: "Accept rate %",
    cell: analyticsCell(
      cellRenderer<SupplierQualityRow, "progress">("progress", {
        max: 100,
        target: ACCEPT_RATE_TARGET,
        toneFor: (row: SupplierQualityRow): Tone => acceptTone(row.acceptRate),
        format: { maximumFractionDigits: 1 },
      }),
    ),
    meta: { label: "Accept rate", align: "end" },
  },
  {
    id: "acceptRateTrend",
    accessorFn: (row: SupplierQualityRow): number => row.acceptRate,
    header: "Accept rate, 12 months",
    enableSorting: false,
    cell: analyticsCell(
      cellRenderer<SupplierQualityRow, "sparkline">("sparkline", {
        variant: "line",
        points: (row: SupplierQualityRow): readonly number[] => row.acceptRateTrend,
        toneFor: (row: SupplierQualityRow): Tone => acceptTone(row.acceptRate),
        format: { maximumFractionDigits: 1 },
      }),
    ),
    meta: { label: "Accept rate trend" },
  },
  {
    accessorKey: "defectPpm",
    header: "Defects (ppm)",
    cell: analyticsCell(
      cellRenderer<SupplierQualityRow, "heatmap">("heatmap", { min: 0, max: 6000, tone: "danger", format: {} }),
    ),
    meta: { label: "Defects per million", align: "end" },
  },
  {
    accessorKey: "spend",
    header: "Spend",
    cell: analyticsCell(
      cellRenderer<SupplierQualityRow, "currency">("currency", { currency: "MYR", format: { notation: "compact" } }),
    ),
    meta: { label: "Spend", align: "end" },
  },
  {
    id: "spendTrend",
    accessorFn: (row: SupplierQualityRow): number => row.spend,
    header: "Spend, 12 months (RM)",
    enableSorting: false,
    cell: analyticsCell(
      cellRenderer<SupplierQualityRow, "sparkline">("sparkline", {
        variant: "area",
        points: (row: SupplierQualityRow): readonly number[] => row.spendTrend.map((sen): number => sen / SEN_PER_RINGGIT),
        tone: "neutral",
        format: { notation: "compact" },
      }),
    ),
    meta: { label: "Spend trend" },
  },
];

/** Sorting, a category filter, resizable columns, the supplier pinned, and the grid's keys. */
const FEATURES: readonly DataTableFeature[] = [
  sorting(),
  // TODO(#51 wiring): faceting() adds each category's supplier count to this filter's choices.
  filtering({ columns: { category: { kind: "select", options: categoryOptions(SUPPLIER_ROWS) } } }),
  columnSizing(),
  columnPinning(),
  keyboardNavigation(),
];

/** Opens with the lowest accept rate first, so the weakest suppliers are on top, and the supplier frozen. */
const INITIAL_STATE: Partial<GridState> = {
  sorting: [{ id: "acceptRate", desc: false }],
  columnPinning: { start: ["supplier"], end: [] },
};

/** The suppliers under their three key figures: spend, lots inspected and the share of lots accepted. */
export function DataTableScenario18Example(): React.JSX.Element {
  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <ScenarioKpiBand kpis={supplierQualityBoardDataset.kpis(SUPPLIER_ROWS)} label="Supplier quality key figures" />
      <DataTable
        data={SUPPLIER_ROWS}
        columns={SUPPLIER_COLUMNS}
        getRowId={supplierQualityBoardDataset.rowId}
        features={FEATURES}
        initialState={INITIAL_STATE}
        maxHeight={560}
        aria-label="Supplier quality board"
      />
    </div>
  );
}
