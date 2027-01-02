// Advanced scenario 16, Store KPI Board (#51, PRESETS.md): 94 stores in ten markets, read as a country rail whose
// header rows carry each market's subtotals, with this month's sales, transactions, basket, conversion and margin
// against the prior year, a twelve-month dot matrix of sales change and a goal-pace gauge. The rails, subtotals, grand
// total and key figures are the scorecard preset's; every figure comes ready-made from the seeded dataset, in MYR.
// One preset per store format (Flagship, Mall, Street, Outlet, Express) narrows the board to it in one press; the
// presets are quick filters over the filter builder's tree, which `quickFilters()` needs.

import { SHOWCASE_CURRENCY, STORE_KPI_MONTHS, type StoreKpiRow, StoreKpiRowSchema } from "@repo/contracts/showcase";
import { Avatar, AvatarFallback } from "@repo/ui/components/avatar";
import type { BadgeVariant } from "@repo/ui/components/badge";
import {
  analyticsCell,
  DataTable,
  filterBuilder,
  filtering,
  quickFilters,
  scorecardPreset,
  sorting,
  type DataTableAnalyticsState,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridState,
  type MeasureOptions,
} from "@repo/ui/components/data-table";
import { cellRenderer, type CellRendererSpecOf, DataTableCell } from "@repo/ui/components/data-table-cells/data-table-cells";
import { useMemo } from "react";
import type * as React from "react";

import {
  type ShowcaseDatasetFigure,
  useShowcaseDatasetAnalytics,
  useShowcaseDatasetFigures,
  useShowcaseDatasetMeta,
} from "@/features/showcase/application/showcase-dataset-source";
import { dataTableKpis } from "@/features/showcase/examples/data-table/data-table-scenario-kit-16-30";
import { choicePresets } from "@/features/showcase/examples/data-table/data-table-scenario-parts";
import { showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

/** The dataset the board reads: the 94 stores, on the API. */
export const STORE_KPI_DATASET = "store-kpi-board";

/** A store's id. */
function storeId(row: StoreKpiRow): string {
  return row.id;
}

/** The market that opens first: the home market; the other nine start as closed rails with their subtotals. */
export const HOME_MARKET = "Malaysia";

/** Sen in a ringgit: the sales bar is drawn in ringgit, so its compact label reads "1.2M", not sen. */
const SEN_PER_RINGGIT = 100;

/** Each store format's badge tone, so a format reads the same on every row. */
const FORMAT_TONES: ReadonlyMap<string, BadgeVariant> = new Map<string, BadgeVariant>([
  ["Flagship", "violet"],
  ["Mall", "blue"],
  ["Street", "teal"],
  ["Outlet", "orange"],
  ["Express", "green"],
]);

/** The store formats, as the filter builder and the format presets offer them. */
const FORMATS = [...FORMAT_TONES.keys()].map((format) => ({ value: format, label: format }));

/** A store format's badge tone; an unknown format is plain. */
export function formatTone(format: string): BadgeVariant {
  return FORMAT_TONES.get(format) ?? "secondary";
}

/** The id the grouping gives a top-level group: the JSON list of its keys, each written `v` and the value. */
export function groupIdOf(key: string): string {
  return JSON.stringify([`v${key}`]);
}

/** A store's sales change for each month of `months`, oldest first; a month the record lacks is left out. */
export function monthlySeries(changes: Readonly<Record<string, number>>, months: readonly string[]): number[] {
  const byMonth = new Map(Object.entries(changes));
  return months.flatMap((month): number[] => {
    const change = byMonth.get(month);
    return change === undefined ? [] : [change];
  });
}

/** The figure the sales bars are scaled by: the highest sales of any store, which the API works out. */
export const SALES_MAX: ShowcaseDatasetFigure = { field: "sales", aggregation: "max" };

/** The highest sales among `figures`, in ringgit (none: 0): every sales bar is drawn on the same scale. */
export function salesMaxRinggit(figures: ReadonlyMap<string, number>): number {
  return Math.max(0, figures.get("sales:max") ?? 0) / SEN_PER_RINGGIT;
}

/** The sales bar: ringgit on one scale up to `max`, written compactly. */
function salesBar(max: number): CellRendererSpecOf<StoreKpiRow, "bar"> {
  return cellRenderer<StoreKpiRow, "bar">("bar", {
    max,
    format: { notation: "compact", maximumFractionDigits: 1 },
  });
}

/** Goal pace under 85 % is behind, under 100 % close, at or over 100 % on pace. */
export function paceTone(pace: number): "danger" | "warning" | "success" {
  if (pace < 85) return "danger";
  return pace < 100 ? "warning" : "success";
}

/** The market's flag on a square avatar, then its name and ISO code. */
function CountryCell({ row }: { readonly row: StoreKpiRow }): React.JSX.Element {
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <Avatar className="size-6 shrink-0 rounded-md after:rounded-md" aria-hidden="true">
        <AvatarFallback className="rounded-md bg-muted text-sm">{row.flag}</AvatarFallback>
      </Avatar>
      <span className="truncate">{row.country}</span>
      <span className="text-xs text-muted-foreground">{row.countryCode}</span>
    </span>
  );
}

/** This month's figures against the prior year, under one header, the sales bars drawn by `bar`. */
function thisMonthColumns(bar: CellRendererSpecOf<StoreKpiRow, "bar">): DataTableColumnDef<StoreKpiRow>[] {
  return [
    {
      accessorKey: "sales",
      header: "Sales, RM",
      cell: ({ row }): React.JSX.Element => (
        <DataTableCell<StoreKpiRow> row={row.original} value={row.original.sales / SEN_PER_RINGGIT} spec={bar} />
      ),
      meta: { label: "Sales" },
    },
    {
      accessorKey: "salesChange",
      header: "vs prior year, %",
      cell: analyticsCell(
        cellRenderer<StoreKpiRow, "bar">("bar", {
          variant: "diverging",
          max: 25,
          format: { maximumFractionDigits: 1, signDisplay: "exceptZero" },
        }),
      ),
      meta: { label: "Sales vs prior year" },
    },
    {
      accessorKey: "transactions",
      header: "Transactions",
      cell: analyticsCell(cellRenderer<StoreKpiRow, "number">("number", {})),
      meta: { label: "Transactions", align: "end" },
    },
    {
      accessorKey: "basket",
      header: "Basket",
      cell: analyticsCell(cellRenderer<StoreKpiRow, "currency">("currency", { currency: SHOWCASE_CURRENCY })),
      meta: { label: "Basket", align: "end" },
    },
    {
      accessorKey: "conversion",
      header: "Conversion",
      cell: analyticsCell(cellRenderer<StoreKpiRow, "percentage">("percentage", {})),
      meta: { label: "Conversion", align: "end" },
    },
    {
      accessorKey: "margin",
      header: "Margin",
      cell: analyticsCell(cellRenderer<StoreKpiRow, "percentage">("percentage", {})),
      meta: { label: "Margin", align: "end" },
    },
  ];
}

/** The store column's first width: the longest name, 26 characters, at the table's text size and padding. */
export const STORE_COLUMN_WIDTH = 230;

/** The board's columns: the store, its market and format, this month's figures, the year's dot matrix, the pace, with every sales bar on the scale of `salesMax`, in ringgit. */
export function storeKpiColumns(salesMax: number): DataTableColumnDef<StoreKpiRow>[] {
  return [
    {
      accessorKey: "store",
      header: "Store",
      cell: analyticsCell(cellRenderer<StoreKpiRow, "text">("text", {})),
      // Wide enough for the longest store name, "Ho Chi Minh City Express 6", so no name is cut at first.
      size: STORE_COLUMN_WIDTH,
      meta: { label: "Store" },
    },
    {
      accessorKey: "country",
      header: "Country",
      cell: ({ row }): React.JSX.Element => <CountryCell row={row.original} />,
      meta: { label: "Country" },
    },
    {
      accessorKey: "format",
      header: "Format",
      cell: analyticsCell(
        cellRenderer<StoreKpiRow, "badge">("badge", { variantFor: (row: StoreKpiRow): BadgeVariant => formatTone(row.format) }),
      ),
      meta: { label: "Format" },
    },
    { id: "thisMonth", header: "This month against the prior year", columns: thisMonthColumns(salesBar(salesMax)) },
    {
      accessorKey: "monthlySalesChange",
      header: "Sales change, Jan–Dec",
      cell: analyticsCell(
        cellRenderer<StoreKpiRow, "sparkline">("sparkline", {
          variant: "dot-matrix",
          points: (row: StoreKpiRow): number[] => monthlySeries(row.monthlySalesChange, STORE_KPI_MONTHS),
          min: -18,
          max: 22,
          format: { maximumFractionDigits: 1, signDisplay: "exceptZero" },
        }),
      ),
      enableSorting: false,
      meta: { label: "Sales change by month" },
    },
    {
      accessorKey: "goalPace",
      header: "Goal pace, %",
      cell: analyticsCell(
        cellRenderer<StoreKpiRow, "progress">("progress", {
          variant: "gauge",
          max: 150,
          target: 100,
          toneFor: (row: StoreKpiRow): "danger" | "warning" | "success" => paceTone(row.goalPace),
          format: { maximumFractionDigits: 0 },
        }),
      ),
      meta: { label: "Goal pace" },
    },
  ];
}

/** A rate averaged over a market's stores, written as a percentage. */
function averageRate(column: string): MeasureOptions {
  return { column, aggregations: ["average"], format: { type: "percentage", maximumFractionDigits: 1 } };
}

/**
 * A rail per market, ordered by its sales, with each market's sums and averages in its header row and the grand total
 * under the board; stores are ranked by sales inside their market. A format preset narrows every rail to one format.
 */
const FEATURES: readonly DataTableFeature[] = [
  sorting(),
  ...scorecardPreset({
    grouping: { columns: ["country", "format"] },
    measures: [
      {
        column: "sales",
        kind: "money",
        currency: SHOWCASE_CURRENCY,
        aggregations: ["sum"],
        format: { type: "currency", currency: SHOWCASE_CURRENCY, notation: "compact" },
      },
      { column: "transactions", aggregations: ["sum"], format: { type: "number" } },
      { column: "basket", kind: "money", currency: SHOWCASE_CURRENCY, aggregations: ["average"] },
      averageRate("conversion"),
      averageRate("margin"),
      averageRate("goalPace"),
    ],
  }),
  filtering(),
  filterBuilder({ columns: { format: { kind: "enum", options: FORMATS }, country: { kind: "text", label: "Market" } } }),
  quickFilters({ presets: choicePresets("format", FORMATS), labels: { presets: "Store format" } }),
];

/** Stores ranked by sales inside each market. */
const INITIAL_STATE: Partial<GridState> = { sorting: [{ id: "sales", desc: true }] };

/** One rail per market, the best-selling first; only the home market starts open. */
const INITIAL_ANALYTICS: Partial<DataTableAnalyticsState> = {
  grouping: [{ column: "country", sort: { by: "aggregate", column: "sales", aggregator: "sum", direction: "desc" } }],
  groupExpansion: { default: "collapsed", except: [groupIdOf(HOME_MARKET)] },
};

/** The figures the board asks the API for. */
const SCALE_FIGURES: readonly ShowcaseDatasetFigure[] = [SALES_MAX];

/** The board under its key figures: sales against the prior year, the average goal pace and the store count. */
export function DataTableScenario16Example(): React.JSX.Element {
  // The API groups, totals and pivots the rows (QUERY /showcase-datasets/:id/analytics); the table draws its answer.
  const rows = useShowcaseDatasetAnalytics(STORE_KPI_DATASET, StoreKpiRowSchema);
  const kpis = showcaseKpisOf(useShowcaseDatasetMeta(STORE_KPI_DATASET).kpis);
  const figures = useShowcaseDatasetFigures(STORE_KPI_DATASET, SCALE_FIGURES);
  const columns = useMemo((): DataTableColumnDef<StoreKpiRow>[] => storeKpiColumns(salesMaxRinggit(figures)), [figures]);
  return (
    <DataTable
      analyticsSource={rows}
      columns={columns}
      getRowId={storeId}
      features={FEATURES}
      initialState={INITIAL_STATE}
      initialAnalyticsState={INITIAL_ANALYTICS}
      kpis={dataTableKpis(kpis)}
      aria-label="Store KPI board"
    />
  );
}
