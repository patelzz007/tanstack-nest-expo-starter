// The stock rules of the showcase's sheets (#51): a product line's stock is a whole number of units, never below
// nought, and its price is never negative; an allocation never promises more than is on the shelf. The rules are the
// API's, so a sheet's save, a paste or a fill meets them whatever the browser checked.

import { type DatasetField, type DatasetRow, type DatasetWriteGuard, isDatasetNumber } from "./showcase-dataset.js";

/** Whether every field of `wanted` is a field of `fields` of its kind. */
function hasFields(fields: readonly DatasetField[], wanted: ReadonlyMap<string, string>): boolean {
  const kinds = new Map(fields.map((field: DatasetField): [string, string] => [field.name, field.kind]));
  return [...wanted].every(([name, kind]: [string, string]): boolean => kinds.get(name) === kind);
}

/** The fields of a product line that the rule reads. */
const PRODUCT_FIELDS: ReadonlyMap<string, string> = new Map([
  ["sku", "text"],
  ["stock", "number"],
  ["price", "number"],
]);

/** Whether a dataset's fields make product lines: a SKU, a number stock and a number price. */
export function isProductLineSet(fields: readonly DatasetField[]): boolean {
  return hasFields(fields, PRODUCT_FIELDS);
}

/** Whether a value is empty or a whole number of at least nought. */
function isUnits(value: DatasetRow[string]): boolean {
  return value === null || (isDatasetNumber(value) && Number.isInteger(value) && value >= 0);
}

/** A product line breaks the rule on a stock that is not a whole number of at least 0, or a negative price. */
export const productLineGuard: DatasetWriteGuard = (row: DatasetRow): ReadonlyMap<string, string> => {
  const issues = new Map<string, string>();
  if (!isUnits(row["stock"] ?? null)) issues.set("stock", "Stock is a whole number of at least 0");
  const price = row["price"] ?? null;
  if (price !== null && (!isDatasetNumber(price) || price < 0)) issues.set("price", "A price can't be negative");
  return issues;
};

/** The fields of an allocation that the rule reads. */
const ALLOCATION_FIELDS: ReadonlyMap<string, string> = new Map([
  ["onHand", "number"],
  ["allocated", "number"],
  ["reserved", "number"],
]);

/** Whether a dataset's fields make stock allocations: units on hand, allocated and reserved. */
export function isStockAllocationSet(fields: readonly DatasetField[]): boolean {
  return hasFields(fields, ALLOCATION_FIELDS);
}

/** A number a row holds, or 0. */
function unitsOf(row: DatasetRow, name: string): number {
  const value = row[name];
  return isDatasetNumber(value) ? value : 0;
}

/**
 * An allocation breaks the rule on a commitment that is not a whole number of units, or when what is allocated and
 * reserved together is more than is on hand: on both commitments, each saying how many it could be at most.
 */
export const stockAllocationGuard: DatasetWriteGuard = (row: DatasetRow): ReadonlyMap<string, string> => {
  const issues = new Map<string, string>();
  for (const name of ["allocated", "reserved"]) {
    if (!isUnits(row[name] ?? null)) issues.set(name, "Enter a whole number of units");
  }
  if (issues.size > 0) return issues;
  const onHand = unitsOf(row, "onHand");
  const allocated = unitsOf(row, "allocated");
  const reserved = unitsOf(row, "reserved");
  if (allocated + reserved <= onHand) return issues;
  issues.set("allocated", `At most ${String(onHand - reserved)} can be allocated here`);
  issues.set("reserved", `At most ${String(onHand - allocated)} can be reserved here`);
  return issues;
};
