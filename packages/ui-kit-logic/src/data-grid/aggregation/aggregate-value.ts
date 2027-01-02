// The result of an aggregation, as a value object: an exact decimal, money, a count, or a named reason there is no
// number. Never a raw float. Formatting it for display is the formatting module's job; this module only compares
// results (for sorting groups) and exposes them as decimals (for filters and ratios).

import { GridDecimal } from "../decimal/decimal";
import type { Money } from "../money/money";
import type { AggregationStats } from "./measure";

/**
 * One aggregate:
 * - `decimal`: an exact decimal (sums, averages, medians, ratios: a percentage of total is a fraction, 0.25 for 25%).
 * - `money`: an amount in the measure's currency, in whole minor units.
 * - `count`: a count of values (`count`, `distinctCount`). Zero is a count, not an absence.
 * - `empty`: nothing to aggregate: an empty group, or one whose cells are all blank or invalid. Not zero.
 * - `division-by-zero`: a ratio whose denominator is zero (weights summing to zero, a total of zero).
 * - `error`: the aggregator is unknown, does not apply to the measure, (a custom one) failed, or a server sent a
 *   value the grid cannot read.
 */
export type AggregateValue =
  | { readonly kind: "decimal"; readonly value: GridDecimal }
  | { readonly kind: "money"; readonly value: Money }
  | { readonly kind: "count"; readonly value: number }
  | { readonly kind: "empty" }
  | { readonly kind: "division-by-zero" }
  | { readonly kind: "error"; readonly code: AggregateErrorCode; readonly message: string };

/** Why an aggregate is an error. */
export type AggregateErrorCode = "unknown-aggregator" | "unsupported-measure" | "aggregator-failed" | "invalid-response";

/** One aggregate of one measure, with the stats of the cells it read. */
export interface AggregateEntry {
  readonly measure: string;
  readonly aggregator: string;
  readonly value: AggregateValue;
  readonly stats: AggregationStats;
}

/** The shared `empty` aggregate. */
export const EMPTY_AGGREGATE: AggregateValue = { kind: "empty" };

/** The shared `division-by-zero` aggregate. */
export const DIVISION_BY_ZERO_AGGREGATE: AggregateValue = { kind: "division-by-zero" };

/** The number an aggregate stands for (money in major units), or `null` when it is not a number. */
export function aggregateValueAsDecimal(value: AggregateValue): GridDecimal | null {
  switch (value.kind) {
    case "decimal":
      return value.value;
    case "money":
      return value.value.toDecimal();
    case "count":
      return GridDecimal.fromBigInt(BigInt(value.value));
    case "empty":
    case "division-by-zero":
    case "error":
      return null;
  }
}

/**
 * Orders two aggregates ascending by the number they stand for. Aggregates that are not numbers (`empty`,
 * `division-by-zero`, `error`) come after every number, and tie with each other, whichever way a caller then sorts:
 * a caller sorting descending reverses only the numbers (see {@link compareAggregatesForSort}).
 */
export function compareAggregateValues(left: AggregateValue, right: AggregateValue): number {
  const leftNumber = aggregateValueAsDecimal(left);
  const rightNumber = aggregateValueAsDecimal(right);
  if (leftNumber === null || rightNumber === null) {
    return (leftNumber === null ? 1 : 0) - (rightNumber === null ? 1 : 0);
  }
  return leftNumber.compare(rightNumber);
}

/** Orders two aggregates in `direction`, keeping the ones that are not numbers last either way. */
export function compareAggregatesForSort(left: AggregateValue, right: AggregateValue, direction: "asc" | "desc"): number {
  const leftNumber = aggregateValueAsDecimal(left);
  const rightNumber = aggregateValueAsDecimal(right);
  if (leftNumber === null || rightNumber === null) {
    return compareAggregateValues(left, right);
  }
  return direction === "asc" ? leftNumber.compare(rightNumber) : rightNumber.compare(leftNumber);
}

/** The aggregate `aggregator` of `measure` in a list of entries, when it is there. */
export function findAggregate(
  aggregates: readonly Pick<AggregateEntry, "measure" | "aggregator" | "value">[],
  measure: string,
  aggregator: string,
): AggregateValue | undefined {
  return aggregates.find((entry) => entry.measure === measure && entry.aggregator === aggregator)?.value;
}
