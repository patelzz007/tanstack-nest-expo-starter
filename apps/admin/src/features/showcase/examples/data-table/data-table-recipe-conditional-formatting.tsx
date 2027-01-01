import type { CellStyleToken, ConditionalRuleInput, RowPredicate } from "@repo/ui-kit-logic";
import {
  analyticsCell,
  conditionalFormatting,
  DataTable,
  type ConditionRow,
  type DataTableColumnDef,
} from "@repo/ui/components/data-table";
import { cellRenderer, type CellRendererSpec } from "@repo/ui/components/data-table-cells/data-table-cells";
import type * as React from "react";

import { DataTableFrame } from "./data-table-frame";

/** A product's stock position. */
interface StockItem {
  readonly sku: string;
  readonly name: string;
  readonly onHand: number;
  readonly reorderPoint: number;
  readonly daysOfCover: number;
}

export const STOCK: readonly StockItem[] = [
  { sku: "PAP-A4", name: "A4 paper, 500 sheets", onHand: 340, reorderPoint: 120, daysOfCover: 41 },
  { sku: "INK-BLK", name: "Black ink cartridge", onHand: 18, reorderPoint: 25, daysOfCover: 6 },
  { sku: "STP-26", name: "Staples 26/6", onHand: 0, reorderPoint: 40, daysOfCover: 0 },
  { sku: "PEN-BLU", name: "Ballpoint pen, blue", onHand: 95, reorderPoint: 80, daysOfCover: 14 },
  { sku: "ENV-C5", name: "C5 envelopes", onHand: 410, reorderPoint: 150, daysOfCover: 58 },
  { sku: "TAP-CLR", name: "Clear tape", onHand: 31, reorderPoint: 30, daysOfCover: 9 },
];

/** The stock lines by SKU, for the predicates, which see a row by its id. A `Map`, so no SKU reaches a prototype. */
const STOCK_BY_SKU: ReadonlyMap<string, StockItem> = new Map(STOCK.map((item): [string, StockItem] => [item.sku, item]));

/** How a stock line looks: one rule list, first match wins. */
export type StockLevel = "out" | "reorder" | "low" | "healthy";

/** One warning rule: the level it gives, when it matches, and the style the on-hand figure takes. */
export interface StockRule {
  readonly level: Exclude<StockLevel, "healthy">;
  readonly matches: (item: StockItem) => boolean;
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
export function stockLevelOf(item: StockItem): StockLevel {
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

/** Whether the stock line with this id meets `rule`. A line the recipe does not know meets none. */
export function meetsStockRule(rule: StockRule, rowId: string): boolean {
  const item = STOCK_BY_SKU.get(rowId);
  return item !== undefined && rule.matches(item);
}

/** Each rule's test, by the id its condition names. */
const PREDICATES: ReadonlyMap<string, RowPredicate<ConditionRow>> = new Map(
  STOCK_RULES.map((rule): [string, RowPredicate<ConditionRow>] => [
    rule.level,
    ({ rowId }): boolean => meetsStockRule(rule, rowId),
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

/** The rules. At module scope: the table reads its feature list once. */
const FEATURES = [conditionalFormatting({ rules: RULES, predicates: PREDICATES })];

/**
 * Recipe: conditional formatting. The recipe's small rule list (first match wins) becomes `conditionalFormatting()`
 * rules on the on-hand figure, so the numbers that need action take the level's tone and weight; the status column
 * shows the same level as a pill. Records are never changed: the styles are worked out as the cells draw.
 */
export function DataTableRecipeConditionalFormatting(): React.JSX.Element {
  return (
    <DataTableFrame title="Stock levels" description="Lines that need action stand out by their on-hand figure.">
      <DataTable data={STOCK} columns={COLUMNS} getRowId={getSku} aria-label="Stock levels" features={FEATURES} />
    </DataTableFrame>
  );
}
