// The approval rule of purchase order lines: past a number of units, a line needs a manager's approval, which the
// showcase has no way to give, so such a line is not written. The rule is the API's, so every client meets it.
import { type DatasetField, type DatasetRow, type DatasetWriteGuard, isDatasetNumber } from "./showcase-dataset.js";

/** The most units one line may order before a manager must approve it. */
export const APPROVAL_LIMIT = 500;

/** The field a line's units are kept in. */
const QUANTITY_FIELD = "quantity";

/** The fields a set of purchase order lines has, by kind. */
const LINE_FIELDS: ReadonlyMap<string, string> = new Map([
  [QUANTITY_FIELD, "number"],
  ["unitPrice", "number"],
  ["supplier", "text"],
]);

/** Whether a dataset's fields make a set of purchase order lines: a number quantity and unit price, and a supplier. */
export function isPurchaseLineSet(fields: readonly DatasetField[]): boolean {
  const kinds = new Map(fields.map((field): [string, string] => [field.name, field.kind]));
  return [...LINE_FIELDS].every(([name, kind]): boolean => kinds.get(name) === kind);
}

/** A line of more units than the approval limit breaks the rule, on its quantity. */
export const purchaseApproval: DatasetWriteGuard = (row: DatasetRow): ReadonlyMap<string, string> => {
  const quantity = row[QUANTITY_FIELD];
  return isDatasetNumber(quantity) && quantity > APPROVAL_LIMIT
    ? new Map([[QUANTITY_FIELD, `More than ${String(APPROVAL_LIMIT)} units needs a manager's approval`]])
    : new Map();
};
