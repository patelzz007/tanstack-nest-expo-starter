import { type StockItemRow, StockItemRowSchema } from "@repo/contracts/showcase";
import type { CellScalar, CellStyleToken, ConditionalRuleInput, RowPredicate } from "@repo/ui-kit-logic";
import {
  analyticsCell,
  conditionalFormatting,
  DataTable,
  type ConditionRow,
  type DataTableColumnDef,
  type GridState,
} from "@repo/ui/components/data-table";
import { cellRenderer, type CellRendererSpec } from "@repo/ui/components/data-table-cells/data-table-cells";
import type * as React from "react";

import { useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";

import { DataTableFrame } from "./data-table-frame";

/** A product's stock position: the API's `stock-levels` dataset. */
type StockItem = StockItemRow;

/** The API's dataset of the six stock lines. */
const STOCK_DATASET = "stock-levels";
const STOCK_COUNT = 6;

/** The figures a rule reads, so a rule runs on a stored line and on the cells of a drawn row alike. */
type StockFigures = Pick<StockItem, "onHand" | "reorderPoint" | "daysOfCover">;

/** Reads a drawn row's figures from its cells. */
const StockFiguresSchema = StockItemRowSchema.pick({ onHand: true, reorderPoint: true, daysOfCover: true });

/** How a stock line looks: one rule list, first match wins. */
export type StockLevel = "out" | "reorder" | "low" | "healthy";

/** One warning rule: the level it gives, when it matches, and the style the on-hand figure takes. */
export interface StockRule {
  readonly level: Exclude<StockLevel, "healthy">;
  readonly matches: (item: StockFigures) => boolean;
  /** A style token (a tone, its surface, a weight), never a colour: the design system turns it into classes. */
  readonly style: CellStyleToken;
}

/** Fewer days of cover than this is low, even above the reorder point. */
const LOW_COVER_DAYS = 15;

/** The warning rules in order: the first one that matches decides the level. */
export const STOCK_RULES: readonly StockRule[] = [
  { level: "out", matches: (item) => item.onHand === 0, style: { tone: "danger", surface: "soft", weight: "strong" } },
  { level: "reorder", matches: (item) => item.onHand <= item.reorderPoint, style: { tone: "warning", weight: "strong" } },
  { level: "low", matches: (item) => item.daysOfCover < LOW_COVER_DAYS, style: { tone: "info" } },
];

/** The level of a stock line by the first rule it meets; a line no warning rule matches is healthy. */
export function stockLevelOf(item: StockFigures): StockLevel {
  return STOCK_RULES.find((rule) => rule.matches(item))?.level ?? "healthy";
}

/** The recipe's rules as the table's: each one styles the on-hand figure, in order, and the first match stops the rest. */
const RULES: readonly ConditionalRuleInput[] = STOCK_RULES.map((rule, index): ConditionalRuleInput => ({
  id: rule.level,
  priority: index,
  columnId: "onHand",
  condition: { kind: "predicate", predicateId: rule.level },
  style: rule.style,
  stopIfTrue: true,
}));

/** Whether the drawn row whose cells `getValue` reads meets `rule`: the rule sees the row's own figures, nothing held aside. */
export function meetsStockRule(rule: StockRule, getValue: (columnId: string) => CellScalar): boolean {
  return rule.matches(
    StockFiguresSchema.parse({
      onHand: getValue("onHand"),
      reorderPoint: getValue("reorderPoint"),
      daysOfCover: getValue("daysOfCover"),
    }),
  );
}

/** Each rule's test, by the id its condition names. */
const PREDICATES: ReadonlyMap<string, RowPredicate<ConditionRow>> = new Map(
  STOCK_RULES.map((rule): [string, RowPredicate<ConditionRow>] => [
    rule.level,
    ({ getValue }): boolean => meetsStockRule(rule, getValue),
  ]),
);

/** The level as a status pill: the words and a tone, so colour is never the only signal. */
const LEVEL: CellRendererSpec<StockItem> = cellRenderer<StockItem, "status">("status", {
  options: [
    { value: "out", label: "Out of stock", tone: "danger" },
    { value: "reorder", label: "Reorder now", tone: "warning" },
    { value: "low", label: "Running low", tone: "info" },
    { value: "healthy", label: "Healthy", tone: "success" },
  ],
});

/** Whole units, with the kit's separators and figures that line up. */
const UNITS: CellRendererSpec<StockItem> = cellRenderer<StockItem, "number">("number", { format: { maximumFractionDigits: 0 } });

/** A line's id: its SKU. */
function getSku(item: StockItem): string {
  return item.sku;
}

const COLUMNS: readonly DataTableColumnDef<StockItem>[] = [
  { accessorKey: "name", header: "Product", size: 220 },
  { accessorKey: "onHand", header: "On hand", size: 100, cell: analyticsCell(UNITS), meta: { align: "end" } },
  { accessorKey: "reorderPoint", header: "Reorder at", size: 110, cell: analyticsCell(UNITS), meta: { align: "end" } },
  { accessorKey: "daysOfCover", header: "Days of cover", size: 120, cell: analyticsCell(UNITS), meta: { align: "end" } },
  { id: "level", header: "Status", size: 140, accessorFn: stockLevelOf, cell: analyticsCell(LEVEL) },
];

/** Every line in one read (the table has no pager). */
const EVERY_LINE: Partial<GridState> = { pagination: { kind: "offset", pageIndex: 0, pageSize: STOCK_COUNT } };

/** The rules. At module scope: the table reads its feature list once. */
const FEATURES = [conditionalFormatting({ rules: RULES, predicates: PREDICATES })];

/**
 * Recipe: conditional formatting. The recipe's small rule list (first match wins) becomes `conditionalFormatting()`
 * rules on the on-hand figure, so the numbers that need action take the level's tone and weight; the status column
 * shows the same level as a pill. Records are never changed: the styles are worked out as the cells draw.
 */
export function DataTableRecipeConditionalFormatting(): React.JSX.Element {
  const source = useShowcaseDatasetSource(STOCK_DATASET, StockItemRowSchema);
  return (
    <DataTableFrame title="Stock levels" description="Lines that need action stand out by their on-hand figure.">
      <DataTable
        source={source}
        initialState={EVERY_LINE}
        columns={COLUMNS}
        getRowId={getSku}
        aria-label="Stock levels"
        features={FEATURES}
      />
    </DataTableFrame>
  );
}
