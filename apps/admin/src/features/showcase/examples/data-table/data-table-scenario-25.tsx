// Advanced scenario 25, Brand Scorecard (#51, PRESETS.md): a transposed grid. The rows are ten metrics and the eight
// brands are the columns, each under its two-letter mark. A cell is the brand's latest value, heat-tinted against the
// row's own range (green: higher is better; amber: lower is better, so the deepest tint is always the point to look
// at), with the brand's twelve-month range band under it. The portfolio average and the metric's leader close the row.
// Sorting, the pinned metric and the grid's keys are the table's; the values and the leader come from the dataset.
//
// PRESETS.md lists `conditionalFormatting()` for the heat. It would draw the analytics view, where the pinning does not
// reach, so each cell builds its heatmap from its own row's range instead.

import {
  type BrandColumn,
  BRAND_SCORECARD_BRANDS,
  type BrandScorecardRow,
  BrandScorecardRowSchema,
} from "@repo/contracts/showcase";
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
import {
  cellRenderer,
  DataTableCell,
  type CellRendererSpec,
  type HeatmapCellConfig,
} from "@repo/ui/components/data-table-cells/data-table-cells";
import type * as React from "react";

import { useShowcaseDatasetMeta, useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";
import { showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { EVERY_ROW, ScenarioKpiBand } from "./data-table-scenario-kit-16-30";

/** The dataset the scorecard reads: the ten metric rows, on the API. */
export const BRAND_DATASET = "brand-scorecard";

/** A metric's id. */
function metricId(row: BrandScorecardRow): string {
  return row.id;
}

/** The brands by id, so a leader's id reads as its name. */
const BRANDS_BY_ID: ReadonlyMap<string, BrandColumn> = new Map(
  BRAND_SCORECARD_BRANDS.map((brand): [string, BrandColumn] => [brand.id, brand]),
);

/** Sen in a ringgit: the revenue row is written in ringgit. */
const SEN_PER_RINGGIT = 100;

/** A tone a renderer takes. */
type Tone = NonNullable<HeatmapCellConfig<BrandScorecardRow>["tone"]>;

/** A brand's name; an unknown id stays as it is. */
export function brandName(id: string): string {
  return BRANDS_BY_ID.get(id)?.name ?? id;
}

/** A metric's name as the board writes it: the revenue row is in ringgit, not the dataset's sen. */
export function metricLabel(row: BrandScorecardRow): string {
  return row.format === "currency" ? row.metric.replace(" (sen)", " (RM)") : row.metric;
}

/** A value as the board draws it: money in ringgit, everything else as it is. */
export function displayValue(row: BrandScorecardRow, value: number): number {
  return row.format === "currency" ? value / SEN_PER_RINGGIT : value;
}

/** The heat's tone: green where more is better, amber where less is. */
export function heatTone(row: BrandScorecardRow): Tone {
  return row.polarity === "higher" ? "success" : "warning";
}

/** The lowest and highest of a metric's values across the brands: the heat's range. */
export function rowRange(values: readonly number[]): { readonly min: number; readonly max: number } {
  const min = Math.min(...values);
  const max = Math.max(...values);
  // A row whose brands all score the same still needs a range above its minimum.
  return { min, max: max > min ? max : min + 1 };
}

/** A brand's cell: its latest value as a heat tint against the row's range. */
export function heatSpec(row: BrandScorecardRow): CellRendererSpec<BrandScorecardRow> {
  const { min, max } = rowRange(Object.values(row.values).map((value): number => displayValue(row, value)));
  const base = { min, max, tone: heatTone(row) };
  if (row.format === "percentage") return cellRenderer<BrandScorecardRow, "heatmap">("heatmap", { ...base, percentage: {} });
  if (row.format === "currency") {
    return cellRenderer<BrandScorecardRow, "heatmap">("heatmap", { ...base, format: { notation: "compact" } });
  }
  return cellRenderer<BrandScorecardRow, "heatmap">("heatmap", { ...base, format: { maximumFractionDigits: 1 } });
}

/** A brand's range band: its twelve months, on the row's shared range so brands compare. */
export function bandSpec(row: BrandScorecardRow, brandId: string): CellRendererSpec<BrandScorecardRow> {
  const all = Object.values(row.monthly).flatMap((series): number[] => series.map((value) => displayValue(row, value)));
  const { min, max } = rowRange(all);
  return cellRenderer<BrandScorecardRow, "sparkline">("sparkline", {
    variant: "range-band",
    min,
    max,
    tone: "neutral",
    points: (metric: BrandScorecardRow): readonly number[] =>
      metric.monthly[brandId].map((value): number => displayValue(metric, value)),
    format: { notation: "compact", maximumFractionDigits: 1 },
  });
}

/** A brand's header: its mark, then its name. */
function BrandHeader({ brand }: { readonly brand: BrandColumn }): React.JSX.Element {
  return (
    <span className="inline-flex items-center gap-2">
      <span
        aria-hidden="true"
        className="inline-flex size-6 items-center justify-center rounded-md bg-muted text-xs font-semibold text-muted-foreground"
      >
        {brand.mark}
      </span>
      <span>{brand.name}</span>
    </span>
  );
}

/** A brand's cell: the heat-tinted value, and the brand's range band for the year under it. */
function BrandCell({ row, brand }: { readonly row: BrandScorecardRow; readonly brand: BrandColumn }): React.JSX.Element {
  return (
    <div className="flex flex-col gap-1">
      <DataTableCell<BrandScorecardRow> row={row} value={displayValue(row, row.values[brand.id])} spec={heatSpec(row)} />
      <DataTableCell<BrandScorecardRow> row={row} value={null} spec={bandSpec(row, brand.id)} />
    </div>
  );
}

/** The portfolio average, written in its metric's own format. */
export function portfolioSpec(row: BrandScorecardRow): CellRendererSpec<BrandScorecardRow> {
  if (row.format === "percentage") return cellRenderer<BrandScorecardRow, "percentage">("percentage", {});
  if (row.format === "currency") {
    return cellRenderer<BrandScorecardRow, "currency">("currency", { currency: "MYR", format: { notation: "compact" } });
  }
  return cellRenderer<BrandScorecardRow, "number">("number", { format: { maximumFractionDigits: 1 } });
}

/** One column per brand, under its mark. */
const BRAND_COLUMNS: readonly DataTableColumnDef<BrandScorecardRow>[] = BRAND_SCORECARD_BRANDS.map(
  (brand): DataTableColumnDef<BrandScorecardRow> => ({
    id: brand.id,
    header: (): React.JSX.Element => <BrandHeader brand={brand} />,
    size: 136,
    enableSorting: false,
    cell: ({ row }): React.JSX.Element => <BrandCell row={row.original} brand={brand} />,
    meta: { label: brand.name, align: "end" },
  }),
);

/** The scorecard's columns: the metric pinned, a column per brand, then the portfolio and its leader. */
export const BRAND_COLUMNS_ALL: readonly DataTableColumnDef<BrandScorecardRow>[] = [
  {
    id: "metric",
    accessorFn: metricLabel,
    header: "Metric",
    size: 220,
    cell: ({ row }): React.JSX.Element => (
      <span className="flex flex-col">
        <span className="text-sm font-medium">{metricLabel(row.original)}</span>
        <span className="text-xs text-muted-foreground">
          {row.original.polarity === "higher" ? "Higher is better" : "Lower is better"}
        </span>
      </span>
    ),
    meta: { label: "Metric" },
  },
  { id: "brands", header: "Brands", columns: [...BRAND_COLUMNS] },
  {
    accessorKey: "portfolioAverage",
    header: "Portfolio",
    size: 112,
    enableSorting: false,
    cell: ({ row }): React.JSX.Element => (
      <DataTableCell<BrandScorecardRow>
        row={row.original}
        value={row.original.portfolioAverage}
        spec={portfolioSpec(row.original)}
      />
    ),
    meta: { label: "Portfolio average", align: "end" },
  },
  {
    id: "leader",
    accessorFn: (row: BrandScorecardRow): string => brandName(row.leader),
    header: "Leader",
    size: 128,
    cell: analyticsCell(cellRenderer<BrandScorecardRow, "badge">("badge", { variant: "success-light" })),
    meta: { label: "Leader" },
  },
];

/** Sorting (by metric or leader), the metric pinned while the brands scroll, and the grid's keys. */
const FEATURES: readonly DataTableFeature[] = [sorting(), columnPinning(), keyboardNavigation()];

/** Opens in the dataset's order, with the metric frozen at the start. */
const INITIAL_STATE: Partial<GridState> = {
  pagination: EVERY_ROW,
  columnPinning: { start: ["metric"], end: [] },
};

/** The brands side by side under two key figures: the metrics and the most any one brand leads. */
export function DataTableScenario25Example(): React.JSX.Element {
  const source = useShowcaseDatasetSource(BRAND_DATASET, BrandScorecardRowSchema);
  const kpis = showcaseKpisOf(useShowcaseDatasetMeta(BRAND_DATASET).kpis);
  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <ScenarioKpiBand kpis={kpis} label="Brand scorecard key figures" />
      <DataTable
        source={source}
        columns={BRAND_COLUMNS_ALL}
        getRowId={metricId}
        features={FEATURES}
        initialState={INITIAL_STATE}
        aria-label="Brand scorecard"
      />
    </div>
  );
}
