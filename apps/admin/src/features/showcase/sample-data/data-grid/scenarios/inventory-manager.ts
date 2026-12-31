// Scenario 29, Inventory Manager: stock lines in department rails, with the month's typed receipts, sales and
// adjustments, the book closing stock, the month-end count and its variance, the stock value at cost, a twelve-month
// stock-flow series, and a reorder view that drafts purchase orders against a budget. It is lazy: 10,000 lines by
// default and up to 100,000, each made from its own stream, for virtualisation and grouping at scale.

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { companyName } from "../toolkit/sample-names";
import type { NonEmptyList, SampleRandom } from "../toolkit/sample-random";
import {
  moneyBetween,
  recordId,
  ringgit,
  SAMPLE_CURRENCY,
  sampleSeries,
  sampleSku,
  sumMinorUnits,
} from "../toolkit/sample-values";

/** The departments (rails), with the SKU code and the products of each. */
const DEPARTMENTS: NonEmptyList<{
  readonly name: InventoryRow["department"];
  readonly code: string;
  readonly products: NonEmptyList<string>;
}> = [
  { name: "Homeware", code: "HW", products: ["Rattan basket", "Teak tray", "Batik cushion", "Clay pot", "Glass jar"] },
  { name: "Kitchen", code: "KT", products: ["Wok", "Rice cooker", "Steamer", "Knife set", "Kettle"] },
  { name: "Pantry", code: "PN", products: ["Pandan syrup", "Sambal jar", "Kopi beans", "Gula melaka", "Coconut milk"] },
  { name: "Stationery", code: "ST", products: ["Notebook", "Gel pens", "Planner", "Washi tape", "Sketchbook"] },
  { name: "Outdoor", code: "OD", products: ["Umbrella", "Rain poncho", "Cooler box", "Picnic mat", "Torchlight"] },
];
const SIZES: NonEmptyList<string> = ["S", "M", "L", "Pack of 2", "Pack of 6"];
/** The purchase-order budget the reorder view drafts against, in sen. */
export const INVENTORY_PO_BUDGET = ringgit(250_000);

/** One stock line. Quantities are units; money is in sen. */
export const InventoryRowSchema = z.object({
  id: z.string(),
  sku: z.string(),
  name: z.string(),
  department: z.enum(["Homeware", "Kitchen", "Pantry", "Stationery", "Outdoor"]),
  supplier: z.string(),
  opening: z.int().min(0),
  receipts: z.int().min(0),
  sales: z.int().min(0),
  adjustments: z.int().max(0),
  closing: z.int().min(0),
  monthEndCount: z.int().min(0),
  countVariance: z.int(),
  unitCost: z.int().positive(),
  stockValue: z.int().min(0),
  stockFlow: z.array(z.int().min(0)).length(12),
  reorderPoint: z.int().min(0),
  reorderQuantity: z.int().positive(),
  needsReorder: z.boolean(),
  poValue: z.int().min(0),
  status: z.enum(["in stock", "low", "out of stock"]),
});

/** One stock line. */
export type InventoryRow = z.output<typeof InventoryRowSchema>;

/** The status of a counted quantity against its reorder point. */
function statusOf(count: number, reorderPoint: number): InventoryRow["status"] {
  if (count === 0) {
    return "out of stock";
  }
  return count <= reorderPoint ? "low" : "in stock";
}

/** The stock line at `index`, from its own stream. */
function rowAt(random: SampleRandom, index: number): InventoryRow {
  const department = random.pick(DEPARTMENTS);
  const opening = random.integer(0, 400);
  const receipts = random.chance(0.4) ? random.integer(10, 300) : 0;
  // A few lines sell out; the rest sell part of what they had.
  const available = opening + receipts;
  const sales = random.chance(0.05) ? available : random.integer(0, available);
  const adjustments = -Math.min(
    available - sales,
    random.weighted<number>([
      { value: 0, weight: 8 },
      { value: 1, weight: 1 },
      { value: 3, weight: 1 },
    ]),
  );
  const closing = available - sales + adjustments;
  const monthEndCount = closing === 0 ? 0 : Math.max(0, closing + random.integer(-3, 2));
  const unitCost = moneyBetween(random, 2, 180);
  const reorderPoint = random.integer(10, 60);
  const reorderQuantity = random.integer(2, 12) * 12;
  const needsReorder = monthEndCount <= reorderPoint;
  return {
    id: recordId("ITM", index + 1, 6),
    sku: sampleSku(random, department.code),
    name: `${random.pick(department.products)}, ${random.pick(SIZES)}`,
    department: department.name,
    supplier: companyName(random),
    opening,
    receipts,
    sales,
    adjustments,
    closing,
    monthEndCount,
    countVariance: monthEndCount - closing,
    unitCost,
    stockValue: monthEndCount * unitCost,
    stockFlow: sampleSeries(random, { length: 12, start: opening, volatility: 60, min: 0, decimals: 0 }),
    reorderPoint,
    reorderQuantity,
    needsReorder,
    poValue: needsReorder ? reorderQuantity * unitCost : 0,
    status: statusOf(monthEndCount, reorderPoint),
  };
}

/** The KPIs over the rows given (the visible window): stock value, lines to reorder, and the PO draft vs its budget. */
function kpis(rows: readonly InventoryRow[]): SampleKpiInput[] {
  return [
    {
      id: "stockValue",
      label: "Stock value",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      value: { current: sumMinorUnits(rows.map((row): number => row.stockValue)) },
      source: { columnId: "stockValue", aggregation: "sum" },
    },
    {
      id: "reorder",
      label: "Lines to reorder",
      format: { type: "number" },
      value: { current: rows.filter((row): boolean => row.needsReorder).length, polarity: "lower" },
    },
    {
      id: "poDraft",
      label: "PO draft",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      value: { current: sumMinorUnits(rows.map((row): number => row.poValue)), target: INVENTORY_PO_BUDGET, polarity: "lower" },
      source: { columnId: "poValue", aggregation: "sum" },
    },
    {
      id: "countVariance",
      label: "Count variance (units)",
      format: { type: "number", signDisplay: "exceptZero" },
      value: { current: rows.reduce((sum, row): number => sum + row.countVariance, 0), polarity: "neutral" },
      source: { columnId: "countVariance", aggregation: "sum" },
    },
  ];
}

/** Scenario 29's dataset. */
export const inventoryManagerDataset = defineSampleDataset<InventoryRow>({
  scenario: {
    id: "inventory-manager",
    number: "29",
    title: "Inventory Manager",
    catalogue: "advanced",
    entry: "DataTable",
    preset: "inventory",
  },
  mode: "lazy",
  rowSchema: InventoryRowSchema,
  rowId: (row): string => row.id,
  defaultSize: 10_000,
  maxSize: 100_000,
  columns: [
    { id: "sku", header: "SKU", renderer: "text", pin: "left" },
    { id: "name", header: "Item", renderer: "text" },
    { id: "department", header: "Department", renderer: "badge" },
    { id: "supplier", header: "Supplier", renderer: "text" },
    { id: "opening", header: "Opening", renderer: "number", format: { type: "number" }, aggregation: "sum" },
    { id: "receipts", header: "Receipts", renderer: "number", format: { type: "number" }, aggregation: "sum", editable: true },
    { id: "sales", header: "Sales", renderer: "number", format: { type: "number" }, aggregation: "sum", editable: true },
    {
      id: "adjustments",
      header: "Adjustments",
      renderer: "number",
      format: { type: "number" },
      aggregation: "sum",
      editable: true,
    },
    { id: "closing", header: "Book closing", renderer: "number", format: { type: "number" }, aggregation: "sum" },
    {
      id: "monthEndCount",
      header: "Month-end count",
      renderer: "number",
      format: { type: "number" },
      aggregation: "sum",
      editable: true,
    },
    { id: "countVariance", header: "Variance", renderer: "trend", format: { type: "number" }, aggregation: "sum" },
    {
      id: "unitCost",
      header: "Unit cost",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "average",
      editable: true,
    },
    {
      id: "stockValue",
      header: "Stock value",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    { id: "stockFlow", header: "Stock flow", renderer: "sparkline", variant: "bars" },
    { id: "status", header: "Status", renderer: "status" },
    { id: "needsReorder", header: "Reorder", renderer: "badge", planned: "check" },
    {
      id: "poValue",
      header: "PO value",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
  ],
  rowAt,
  kpis,
});
