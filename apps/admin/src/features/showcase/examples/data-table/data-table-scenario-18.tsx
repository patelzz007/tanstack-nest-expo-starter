// Advanced scenario 18, Supplier Quality Board (#51, PRESETS.md): one row per supplier, with every inspected lot
// plotted as a dot on one shared 0–100 score axis (the dashed line is the accept score, 70), the accept rate against
// its 90 % target, defects per million as a heat tint, and twelve months of accept rate and spend as sparklines.
// Sorting, the category filter (each choice with its supplier count), resizable columns and the pinned supplier are
// the grid's.
//
// PRESETS.md lists `conditionalFormatting()`. It would draw the analytics view, where the filter, the pinning and the
// resize handles do not reach, so the renderers' own tones flag the weak suppliers instead.

import {
  SUPPLIER_ACCEPT_SCORE,
  SUPPLIER_CATEGORIES,
  SUPPLIER_SCORE_AXIS,
  type SupplierQualityRow,
  SupplierQualityRowSchema,
} from "@repo/contracts/showcase";
import {
  analyticsCell,
  columnPinning,
  columnSizing,
  DataTable,
  faceting,
  filtering,
  keyboardNavigation,
  sorting,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridFilterOption,
  type GridState,
} from "@repo/ui/components/data-table";
import { cellRenderer, type ProgressCellConfig } from "@repo/ui/components/data-table-cells/data-table-cells";
import { useMemo } from "react";
import type * as React from "react";

import {
  useShowcaseDatasetFacets,
  useShowcaseDatasetMeta,
  useShowcaseDatasetSource,
} from "@/features/showcase/application/showcase-dataset-source";
import { showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { EVERY_ROW, ScenarioKpiBand } from "./data-table-scenario-kit-16-30";

/** The dataset the board reads: the 28 suppliers, on the API. */
export const SUPPLIER_DATASET = "supplier-quality-board";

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
export const CATEGORY_OPTIONS: readonly GridFilterOption[] = SUPPLIER_CATEGORIES.map((category): GridFilterOption => ({
  value: category,
  label: category,
}));

/** A supplier's id. */
function supplierId(row: SupplierQualityRow): string {
  return row.id;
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

/** Opens with the lowest accept rate first, so the weakest suppliers are on top, and the supplier frozen. */
const INITIAL_STATE: Partial<GridState> = {
  pagination: EVERY_ROW,
  sorting: [{ id: "acceptRate", desc: false }],
  columnPinning: { start: ["supplier"], end: [] },
};

/** The suppliers under their three key figures: spend, lots inspected and the share of lots accepted. */
export function DataTableScenario18Example(): React.JSX.Element {
  const source = useShowcaseDatasetSource(SUPPLIER_DATASET, SupplierQualityRowSchema);
  const facets = useShowcaseDatasetFacets(SUPPLIER_DATASET);
  const kpis = showcaseKpisOf(useShowcaseDatasetMeta(SUPPLIER_DATASET).kpis);
  // Sorting, a category filter with each category's supplier count from the API, resizable columns, the supplier
  // pinned, and keys.
  const features = useMemo(
    (): readonly DataTableFeature[] => [
      sorting(),
      faceting({ port: facets }),
      filtering({ columns: { category: { kind: "select", options: [...CATEGORY_OPTIONS] } } }),
      columnSizing(),
      columnPinning(),
      keyboardNavigation(),
    ],
    [facets],
  );
  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <ScenarioKpiBand kpis={kpis} label="Supplier quality key figures" />
      <DataTable
        source={source}
        columns={SUPPLIER_COLUMNS}
        getRowId={supplierId}
        features={features}
        initialState={INITIAL_STATE}
        maxHeight={560}
        aria-label="Supplier quality board"
      />
    </div>
  );
}
