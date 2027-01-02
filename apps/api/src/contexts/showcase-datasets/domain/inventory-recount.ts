// The stock figures of the showcase's inventory (#51, scenario 29): a line's book closing follows its month's
// movements, and its count variance, value at cost, reorder flag, purchase order value and status follow its
// month-end count. They are the API's to work out on every write, never a client's to send, so a recount sends a
// count alone and every figure that depends on it follows, and none can be set by hand.

import { type DatasetField, type DatasetRow, type DatasetWriteRule, isDatasetNumber } from "./showcase-dataset.js";

/** The fields a stock line's figures are worked out from. */
const INPUT_FIELDS: readonly string[] = [
  "opening",
  "receipts",
  "sales",
  "adjustments",
  "monthEndCount",
  "unitCost",
  "reorderPoint",
  "reorderQuantity",
];

/** The fields worked out from them. */
const WORKED_OUT: ReadonlyMap<string, string> = new Map([
  ["closing", "number"],
  ["countVariance", "number"],
  ["stockValue", "number"],
  ["needsReorder", "boolean"],
  ["poValue", "number"],
  ["status", "text"],
]);

/** Whether a dataset's fields make stock lines: every input a number, and every worked-out field of its kind. */
export function isInventorySet(fields: readonly DatasetField[]): boolean {
  const kinds = new Map(fields.map((field: DatasetField): [string, string] => [field.name, field.kind]));
  return (
    INPUT_FIELDS.every((name: string): boolean => kinds.get(name) === "number") &&
    [...WORKED_OUT].every(([name, kind]: [string, string]): boolean => kinds.get(name) === kind)
  );
}

/** A number a line holds, or 0. */
function unitsOf(row: DatasetRow, name: string): number {
  const value = row[name];
  return isDatasetNumber(value) ? value : 0;
}

/** A line's status: out of stock at a count of 0, low at or under its reorder point, otherwise in stock. */
export function inventoryStatus(count: number, reorderPoint: number): string {
  if (count === 0) return "out of stock";
  return count <= reorderPoint ? "low" : "in stock";
}

/**
 * A line with its figures worked out from its inputs: the book closing (opening, receipts less sales, adjustments),
 * the count's variance against it, the stock value at cost, whether it needs reordering, the purchase order that
 * would draft (its reorder quantity at cost) and its status.
 */
export function workedOutLine(row: DatasetRow): DatasetRow {
  const count = unitsOf(row, "monthEndCount");
  const unitCost = unitsOf(row, "unitCost");
  const reorderPoint = unitsOf(row, "reorderPoint");
  const closing = unitsOf(row, "opening") + unitsOf(row, "receipts") - unitsOf(row, "sales") + unitsOf(row, "adjustments");
  const needsReorder = count <= reorderPoint;
  return {
    ...row,
    closing,
    countVariance: count - closing,
    stockValue: count * unitCost,
    needsReorder,
    poValue: needsReorder ? unitsOf(row, "reorderQuantity") * unitCost : 0,
    status: inventoryStatus(count, reorderPoint),
  };
}

/** The write rule of stock lines: a write of any input works the line's figures out again; any other leaves them. */
export const inventoryAfterWrite: DatasetWriteRule = (row: DatasetRow, changed: ReadonlySet<string>): DatasetRow =>
  INPUT_FIELDS.some((name: string): boolean => changed.has(name)) ? workedOutLine(row) : row;
