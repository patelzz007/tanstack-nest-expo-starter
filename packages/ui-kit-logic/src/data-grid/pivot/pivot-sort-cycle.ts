// How a pivot's headers sort it (#51, round 2), as a table's headers sort a table: one press moves a dimension along
// its cycle. The row headers' corner orders the row groups by key, ascending then descending; a row-totals measure
// header orders them by that aggregate, descending (the largest first, as a number column does), then ascending, then
// back to key order; the column-totals row header orders the column groups the same way. Every level of the axis
// takes the order, so the groups inside a group follow it too. The state a header shows is its axis's outermost order.

import type { PivotDimension } from "./pivot-config";

/** How a dimension orders its keys. */
export type PivotDimensionSort = PivotDimension["sort"];

/** What a sorting header says: its `aria-sort`. */
export type PivotHeaderSortState = "ascending" | "descending" | "none";

/** The state of an axis's key order. */
export function pivotKeySortState(dimensions: readonly PivotDimension[]): PivotHeaderSortState {
  const sort = dimensions.at(0)?.sort;
  if (sort?.by !== "key") return "none";
  return sort.direction === "asc" ? "ascending" : "descending";
}

/** The state of an axis's order by one value's aggregate. */
export function pivotValueSortState(
  dimensions: readonly PivotDimension[],
  value: string,
  aggregator: string,
): PivotHeaderSortState {
  const sort = dimensions.at(0)?.sort;
  if (sort?.by !== "value" || sort.value !== value || sort.aggregator !== aggregator) return "none";
  return sort.direction === "asc" ? "ascending" : "descending";
}

/** The key order after a press on the corner: ascending, then descending, then ascending again. */
export function nextPivotKeySort(dimensions: readonly PivotDimension[]): PivotDimensionSort {
  const direction = pivotKeySortState(dimensions) === "ascending" ? "desc" : "asc";
  return { by: "key", direction, nulls: "last" };
}

/** The order after a press on a value's header: by it descending, then ascending, then by key. */
export function nextPivotValueSort(dimensions: readonly PivotDimension[], value: string, aggregator: string): PivotDimensionSort {
  switch (pivotValueSortState(dimensions, value, aggregator)) {
    case "none":
      return { by: "value", value, aggregator, direction: "desc" };
    case "descending":
      return { by: "value", value, aggregator, direction: "asc" };
    case "ascending":
      return { by: "key", direction: "asc", nulls: "last" };
  }
}

/** Every level of an axis with `sort`. */
export function withPivotSort(dimensions: readonly PivotDimension[], sort: PivotDimensionSort): PivotDimension[] {
  return dimensions.map((dimension: PivotDimension): PivotDimension => ({ ...dimension, sort }));
}
