// Client-side sorting (#51, spec §5.4: multi-column, stable, explicit null order, custom comparators). Rows are
// ordered by the plan's `orderBy`, one column after another. Empty cells go first or last as each sort says, whatever
// the direction, so a server and the client agree. Rows that compare equal keep their order: the sort is stable.
//
// Each kind has a default order, the API's own: text as `Intl.Collator("en", { numeric: true, sensitivity: "base" })`
// orders it (case and accents aside, "Todo 9" before "Todo 10"), ties by code unit; numbers and instants
// numerically, `false` before `true`, dates as calendar days, enum keys with numbers before text. A field may name a comparator from a registry instead, such as a locale's collation; a server sorts
// such a field the same way only if it implements the same order.

import type { GridPlanOrder } from "@repo/contracts";

import { type GridCatalogField, type GridCell, type GridFieldCatalog, readGridCell } from "../filtering/grid-field";
import type { GridWarnings } from "../ports/grid-ports";
import { gridWarning } from "../types/grid-warning";

/** Orders two cells that are not empty: negative when `left` comes first, positive when `right` does, zero for a tie. */
export type GridCellComparator = (left: GridCell, right: GridCell) => number;

/** The comparators fields may name, by id. */
export interface GridComparatorRegistry {
  get(id: string): GridCellComparator | undefined;
}

/** A registry holding `comparators`. A `Map`, so an id from configuration never reaches a prototype. */
export function createGridComparatorRegistry(
  comparators: readonly (readonly [string, GridCellComparator])[],
): GridComparatorRegistry {
  const byId = new Map(comparators);
  return { get: (id: string): GridCellComparator | undefined => byId.get(id) };
}

/** −1, 0 or 1 as `left` sorts before, with or after `right`, by code unit. */
function compareText(left: string, right: string): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

/** Orders two keys: numbers numerically and before text, text by code unit. */
function compareKeys(left: string | number, right: string | number): number {
  const leftIsNumber = Number.isFinite(left);
  const rightIsNumber = Number.isFinite(right);
  if (leftIsNumber && rightIsNumber) return Math.sign(Number(left) - Number(right));
  if (leftIsNumber !== rightIsNumber) return leftIsNumber ? -1 : 1;
  return compareText(String(left), String(right));
}

/** The API's order of text. */
const API_TEXT_ORDER = new Intl.Collator("en", { sensitivity: "base", numeric: true });

/** The values a cell sorts by, in order: its text, a number, a day, a key, a flag as 0 or 1, or a list. */
function sortValue(cell: GridCell): readonly (string | number)[] {
  switch (cell.kind) {
    case "text":
    case "number":
    case "date":
    case "key":
      return [cell.value];
    case "boolean":
      return [cell.value ? 1 : 0];
    case "list":
      return cell.values;
    case "empty":
      return [];
  }
}

/** The kind's own order: text as the API orders it; else value by value, a shorter list first when one list starts the other. */
export const defaultGridCellComparator: GridCellComparator = (left: GridCell, right: GridCell): number => {
  if (left.kind === "text" && right.kind === "text") {
    return API_TEXT_ORDER.compare(left.value, right.value) || compareText(left.value, right.value);
  }
  const leftValues = sortValue(left);
  const rightValues = sortValue(right);
  for (const [position, value] of leftValues.entries()) {
    const other = rightValues.at(position);
    if (other === undefined) return 1;
    const result = compareKeys(value, other);
    if (result !== 0) return result;
  }
  return leftValues.length === rightValues.length ? 0 : -1;
};

/** Text in a locale's collation (base letters, numbers by value); cells that are not text sort by their kind's order. */
export function createGridLocaleTextComparator(locale: string): GridCellComparator {
  const collator = new Intl.Collator(locale, { sensitivity: "base", numeric: true });
  return (left: GridCell, right: GridCell): number => {
    if (left.kind !== "text" || right.kind !== "text") return defaultGridCellComparator(left, right);
    return collator.compare(left.value, right.value) || compareText(left.value, right.value);
  };
}

/** One column of the order, ready to compare. */
interface SortKey<TRow> {
  readonly order: GridPlanOrder;
  readonly field: GridCatalogField<TRow>;
  readonly compare: GridCellComparator;
}

/** A row with its place and the cells it sorts by, read once. */
interface Decorated<TRow> {
  readonly row: TRow;
  readonly index: number;
  readonly cells: readonly GridCell[];
}

/** How a sort reads its options. */
export interface GridSortOptions {
  readonly comparators?: GridComparatorRegistry;
  readonly warnings?: GridWarnings;
}

/** The comparator a field names, or the default, with a warning when the name is unknown. */
function comparatorOf<TRow>(field: GridCatalogField<TRow>, options: GridSortOptions): GridCellComparator {
  if (field.comparator === null) return defaultGridCellComparator;
  const named = options.comparators?.get(field.comparator);
  if (named !== undefined) return named;
  options.warnings?.warn(
    gridWarning("invalid-option", field.id, `No comparator "${field.comparator}" is registered; "${field.id}" sorts by its kind`),
  );
  return defaultGridCellComparator;
}

/** Orders two cells of one column: empty cells where the sort puts them, then the comparator in the sort's direction. */
function compareCells<TRow>(key: SortKey<TRow>, left: GridCell, right: GridCell): number {
  const leftEmpty = left.kind === "empty";
  const rightEmpty = right.kind === "empty";
  if (leftEmpty || rightEmpty) {
    if (leftEmpty && rightEmpty) return 0;
    return leftEmpty === (key.order.nulls === "first") ? -1 : 1;
  }
  const result = key.compare(left, right);
  return key.order.direction === "asc" ? result : -result;
}

/**
 * The rows in the order `orderBy` gives, as a new array. A column the catalogue lacks is skipped: a plan made from
 * the same catalogue never has one. Equal rows keep their order.
 */
export function sortGridRows<TRow>(
  rows: readonly TRow[],
  orderBy: readonly GridPlanOrder[],
  catalog: GridFieldCatalog<TRow>,
  options: GridSortOptions = {},
): TRow[] {
  const keys = orderBy.flatMap((order: GridPlanOrder): SortKey<TRow>[] => {
    const field = catalog.get(order.field);
    return field === undefined ? [] : [{ order, field, compare: comparatorOf(field, options) }];
  });
  if (keys.length === 0) return [...rows];
  const decorated = rows.map((row: TRow, index: number): Decorated<TRow> => ({
    row,
    index,
    cells: keys.map((key: SortKey<TRow>): GridCell => readGridCell(key.field, row)),
  }));
  decorated.sort((left: Decorated<TRow>, right: Decorated<TRow>): number => {
    for (const [position, key] of keys.entries()) {
      const result = compareCells(key, left.cells[position], right.cells[position]);
      if (result !== 0) return result;
    }
    return left.index - right.index;
  });
  return decorated.map((entry: Decorated<TRow>): TRow => entry.row);
}
