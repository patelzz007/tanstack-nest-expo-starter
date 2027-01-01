// Scenario 29, Inventory Manager: stock lines in department rails, with the month's receipts, sales and adjustments,
// the book closing stock, the month-end count and its variance, the stock value at cost, a twelve-month stock-flow
// series, and a reorder view that drafts purchase orders. Up to 100,000 lines, each made from its own stream. Every
// draw is in the admin showcase's order, so a line here is the line it showed.

import { companyName } from "./sample-names.js";
import type { NonEmptyList, SampleRandom } from "./sample-random.js";
import { moneyBetween, recordId, sampleSeries, sampleSku } from "./sample-values.js";

/** The dataset's id, also its seed text. */
export const INVENTORY_MANAGER_ID = "inventory-manager";
/** The lines a page shows when it asks for no size, and the most there are. */
export const INVENTORY_MANAGER_DEFAULT_SIZE = 10_000;
export const INVENTORY_MANAGER_MAX_SIZE = 100_000;

/** A department (rail). */
export type InventoryDepartment = "Homeware" | "Kitchen" | "Pantry" | "Stationery" | "Outdoor";

/** A line's stock against its reorder point. */
export type InventoryStatus = "in stock" | "low" | "out of stock";

/** One stock line. Quantities are units; money is in sen. The keys are in the order the admin wrote them. */
export type InventoryRow = {
  readonly id: string;
  readonly sku: string;
  readonly name: string;
  readonly department: InventoryDepartment;
  readonly supplier: string;
  readonly opening: number;
  readonly receipts: number;
  readonly sales: number;
  readonly adjustments: number;
  readonly closing: number;
  readonly monthEndCount: number;
  readonly countVariance: number;
  readonly unitCost: number;
  readonly stockValue: number;
  readonly stockFlow: number[];
  readonly reorderPoint: number;
  readonly reorderQuantity: number;
  readonly needsReorder: boolean;
  readonly poValue: number;
  readonly status: InventoryStatus;
};

/** A department, with the SKU code and the products of each. */
interface Department {
  readonly name: InventoryDepartment;
  readonly code: string;
  readonly products: NonEmptyList<string>;
}

/** The departments, with the SKU code and the products of each. */
export const INVENTORY_DEPARTMENTS: NonEmptyList<Department> = [
  { name: "Homeware", code: "HW", products: ["Rattan basket", "Teak tray", "Batik cushion", "Clay pot", "Glass jar"] },
  { name: "Kitchen", code: "KT", products: ["Wok", "Rice cooker", "Steamer", "Knife set", "Kettle"] },
  { name: "Pantry", code: "PN", products: ["Pandan syrup", "Sambal jar", "Kopi beans", "Gula melaka", "Coconut milk"] },
  { name: "Stationery", code: "ST", products: ["Notebook", "Gel pens", "Planner", "Washi tape", "Sketchbook"] },
  { name: "Outdoor", code: "OD", products: ["Umbrella", "Rain poncho", "Cooler box", "Picnic mat", "Torchlight"] },
];
const SIZES: NonEmptyList<string> = ["S", "M", "L", "Pack of 2", "Pack of 6"];

/** The status of a counted quantity against its reorder point. */
function statusOf(count: number, reorderPoint: number): InventoryStatus {
  if (count === 0) {
    return "out of stock";
  }
  return count <= reorderPoint ? "low" : "in stock";
}

/** The stock line at `index`, from its own stream. */
export function inventoryRowAt(random: SampleRandom, index: number): InventoryRow {
  const department = random.pick(INVENTORY_DEPARTMENTS);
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
