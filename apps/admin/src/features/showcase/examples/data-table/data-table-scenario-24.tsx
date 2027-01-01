// Advanced scenario 24, Category Margin (#51, PRESETS.md): four departments, their twelve categories and 36 lines as
// one tree, with the year's margin rate, its month-on-month and year-on-year moves in basis points, a 52-week
// promotion band, the margin and the revenue of each month under two collapsible headers, and the year's money. A
// parent's figures are its own sums, stored with the dataset, so a department's margin is its profit over its revenue,
// never an average of its lines' rates. The key figures come from the departments alone, so no level counts twice.
//
// Built on the plain view, not `financialPreset`: that preset's grouping draws the analytics view, which groups flat
// rows by a column, while this table is a tree whose parents carry their own, ready-made figures.

import {
  CATEGORY_MARGIN_MONTHS,
  type CategoryMarginRow,
  CategoryMarginRowSchema,
  SHOWCASE_MONTHS,
} from "@repo/contracts/showcase";
import {
  analyticsCell,
  columnGroups,
  columnPinning,
  DataTable,
  expanding,
  sorting,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridState,
} from "@repo/ui/components/data-table";
import { cellRenderer, type StripTile } from "@repo/ui/components/data-table-cells/data-table-cells";
import { useMemo } from "react";
import type * as React from "react";

import {
  useShowcaseDatasetMeta,
  useShowcaseDatasetRowsForAnalytics,
} from "@/features/showcase/application/showcase-dataset-source";
import { showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { ScenarioKpiBand } from "./data-table-scenario-kit-16-30";

/** The dataset the tree reads: its 52 rows, departments first, on the API. */
export const CATEGORY_MARGIN_DATASET = "category-margin";

/** A tree: its roots, and each row's children. */
export interface CategoryMarginTree {
  /** The departments: the tree's roots. */
  readonly roots: readonly CategoryMarginRow[];
  /** A row's categories or lines; none for a line. */
  readonly childrenOf: (row: CategoryMarginRow) => readonly CategoryMarginRow[] | undefined;
}

/** The tree of `rows`, by each row's `parentId`. */
export function treeOf(rows: readonly CategoryMarginRow[]): CategoryMarginTree {
  const children = new Map<string, CategoryMarginRow[]>();
  for (const row of rows) {
    if (row.parentId !== null) children.set(row.parentId, [...(children.get(row.parentId) ?? []), row]);
  }
  return {
    roots: rows.filter((row: CategoryMarginRow): boolean => row.parentId === null),
    childrenOf: (row: CategoryMarginRow): readonly CategoryMarginRow[] | undefined => children.get(row.id),
  };
}

/** A row's id. */
function marginRowId(row: CategoryMarginRow): string {
  return row.id;
}

/** The promotion band's tiles: one per week, filled in the weeks with a promotion. */
export function promotionTiles(row: CategoryMarginRow): readonly StripTile[] {
  return row.promoWeeks.map((promoted: number, week: number): StripTile =>
    promoted === 1
      ? { label: `Week ${String(week + 1)}: promotion`, tone: "info", fill: "solid" }
      : { label: `Week ${String(week + 1)}: no promotion`, tone: "muted", fill: "soft" },
  );
}

/** One month's margin rate. */
function marginColumn(month: { readonly id: string; readonly label: string }): DataTableColumnDef<CategoryMarginRow> {
  return {
    id: `margin-${month.id}`,
    accessorFn: (row: CategoryMarginRow): number | undefined => row.margin[month.id],
    header: month.label,
    size: 80,
    cell: analyticsCell(cellRenderer<CategoryMarginRow, "percentage">("percentage", { format: { maximumFractionDigits: 1 } })),
    meta: { label: `Margin, ${month.label}`, align: "end" },
  };
}

/** One month's revenue. */
function revenueColumn(month: { readonly id: string; readonly label: string }): DataTableColumnDef<CategoryMarginRow> {
  return {
    id: `revenue-${month.id}`,
    accessorFn: (row: CategoryMarginRow): number | undefined => row.revenue[month.id],
    header: month.label,
    size: 100,
    cell: analyticsCell(
      cellRenderer<CategoryMarginRow, "currency">("currency", { currency: "MYR", format: { notation: "compact" } }),
    ),
    meta: { label: `Revenue, ${month.label}`, align: "end" },
  };
}

/** The last month, which a collapsed month group keeps on screen. */
const LAST_MONTH = CATEGORY_MARGIN_MONTHS.slice(-1).join("");

/** The tree's columns: the name pinned, the year's rate and moves, the promotions, then the months and the year's money. */
export const CATEGORY_MARGIN_COLUMNS: readonly DataTableColumnDef<CategoryMarginRow>[] = [
  { accessorKey: "name", header: "Department / category / line", size: 240, meta: { label: "Name" } },
  {
    accessorKey: "marginRate",
    header: "Year margin",
    size: 110,
    cell: analyticsCell(cellRenderer<CategoryMarginRow, "percentage">("percentage", { format: { maximumFractionDigits: 2 } })),
    meta: { label: "Year margin", align: "end" },
  },
  {
    accessorKey: "momBps",
    header: "MoM (bps)",
    size: 110,
    cell: analyticsCell(cellRenderer<CategoryMarginRow, "trend">("trend", { unit: "number", polarity: "higher" })),
    meta: { label: "Month on month, basis points", align: "end" },
  },
  {
    accessorKey: "yoyBps",
    header: "YoY (bps)",
    size: 110,
    cell: analyticsCell(cellRenderer<CategoryMarginRow, "trend">("trend", { unit: "number", polarity: "higher" })),
    meta: { label: "Year on year, basis points", align: "end" },
  },
  {
    accessorKey: "promoWeeks",
    header: "Promotions, 52 weeks",
    size: 200,
    enableSorting: false,
    cell: analyticsCell(cellRenderer<CategoryMarginRow, "strip">("strip", { tiles: promotionTiles })),
    meta: { label: "Promotions, 52 weeks" },
  },
  {
    id: "marginByMonth",
    header: "Margin by month",
    columns: SHOWCASE_MONTHS.map(marginColumn),
    meta: { collapsedColumn: `margin-${LAST_MONTH}` },
  },
  {
    id: "revenueByMonth",
    header: "Revenue by month",
    columns: SHOWCASE_MONTHS.map(revenueColumn),
    meta: { collapsedColumn: `revenue-${LAST_MONTH}` },
  },
  {
    accessorKey: "yearRevenue",
    header: "Year revenue",
    size: 150,
    cell: analyticsCell(cellRenderer<CategoryMarginRow, "currency">("currency", { currency: "MYR" })),
    meta: { label: "Year revenue", align: "end" },
  },
  {
    accessorKey: "yearProfit",
    header: "Year gross profit",
    size: 150,
    cell: analyticsCell(cellRenderer<CategoryMarginRow, "currency">("currency", { currency: "MYR" })),
    meta: { label: "Year gross profit", align: "end" },
  },
];

/** The tree's toggles, sorting among siblings, the name pinned, and collapsible month headers. */
const FEATURES: readonly DataTableFeature[] = [expanding(), sorting(), columnPinning(), columnGroups()];

/** Opens on the departments, the name frozen at the start and the revenue months folded to December. */
const INITIAL_STATE: Partial<GridState> = {
  columnPinning: { start: ["name"], end: [] },
  collapsedColumnGroups: ["revenueByMonth"],
};

/** The margin tree under the year's revenue, gross profit and margin, each against the prior year. */
export function DataTableScenario24Example(): React.JSX.Element {
  // analytics: wired by the analytics track. The tree's expanding and its sorting among siblings still run in the
  // browser, over every row, until the analytics track gives trees a server port.
  const rows = useShowcaseDatasetRowsForAnalytics(CATEGORY_MARGIN_DATASET, CategoryMarginRowSchema);
  const tree = useMemo((): CategoryMarginTree => treeOf(rows), [rows]);
  const kpis = showcaseKpisOf(useShowcaseDatasetMeta(CATEGORY_MARGIN_DATASET).kpis);
  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <ScenarioKpiBand kpis={kpis} label="Key figures" previousLabel="vs prior year" />
      <DataTable
        data={tree.roots}
        columns={CATEGORY_MARGIN_COLUMNS}
        getRowId={marginRowId}
        getSubRows={tree.childrenOf}
        features={FEATURES}
        initialState={INITIAL_STATE}
        aria-label="Category margin"
      />
    </div>
  );
}
