// Advanced scenario 24, Category Margin (#51, PRESETS.md): four departments, their twelve categories and 36 lines as
// one tree, with the year's margin rate, its month-on-month and year-on-year moves in basis points, a 52-week
// promotion band, the margin and the revenue of each month under two collapsible headers, and the year's money. A
// parent's figures are its own sums, made by the dataset, so a department's margin is its profit over its revenue,
// never an average of its lines' rates. The key figures come from the departments alone, so no level counts twice.
//
// Built on the plain view, not `financialPreset`: that preset's grouping draws the analytics view, which groups flat
// rows by a column, while this table is a tree whose parents carry their own, ready-made figures.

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
import type * as React from "react";

import {
  CATEGORY_MARGIN_MONTHS,
  categoryMarginDataset,
  SAMPLE_MONTHS,
  type CategoryMarginRow,
} from "@/features/showcase/sample-data/data-grid";

import { ScenarioKpiBand } from "./data-table-scenario-kit-16-30";

/** The 52 seeded rows of the tree, departments first, the same every time. */
export const CATEGORY_MARGIN_ROWS: readonly CategoryMarginRow[] = categoryMarginDataset.rows().toArray();

/** Each row's children, by the parent's id. */
const CHILDREN: ReadonlyMap<string, readonly CategoryMarginRow[]> = CATEGORY_MARGIN_ROWS.reduce(
  (children: Map<string, CategoryMarginRow[]>, row: CategoryMarginRow): Map<string, CategoryMarginRow[]> => {
    if (row.parentId !== null) children.set(row.parentId, [...(children.get(row.parentId) ?? []), row]);
    return children;
  },
  new Map<string, CategoryMarginRow[]>(),
);

/** The departments: the tree's roots. */
export const DEPARTMENT_ROWS: readonly CategoryMarginRow[] = CATEGORY_MARGIN_ROWS.filter(
  (row: CategoryMarginRow): boolean => row.parentId === null,
);

/** A row's categories or lines; none for a line. */
export function childrenOf(row: CategoryMarginRow): readonly CategoryMarginRow[] | undefined {
  return CHILDREN.get(row.id);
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
    columns: SAMPLE_MONTHS.map(marginColumn),
    meta: { collapsedColumn: `margin-${LAST_MONTH}` },
  },
  {
    id: "revenueByMonth",
    header: "Revenue by month",
    columns: SAMPLE_MONTHS.map(revenueColumn),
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
  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <ScenarioKpiBand
        kpis={categoryMarginDataset.kpis(CATEGORY_MARGIN_ROWS)}
        label="Key figures"
        previousLabel="vs prior year"
      />
      <DataTable
        data={DEPARTMENT_ROWS}
        columns={CATEGORY_MARGIN_COLUMNS}
        getRowId={categoryMarginDataset.rowId}
        getSubRows={childrenOf}
        features={FEATURES}
        initialState={INITIAL_STATE}
        aria-label="Category margin"
      />
    </div>
  );
}
