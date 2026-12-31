// The built-in aggregators, on exact decimals. Money samples hold minor units, so a money sum, minimum or maximum is
// exact integer arithmetic, and a money average, median or weighted average is rounded once, to a whole minor unit,
// with the request's rounding mode. Decimal results that divide (average, median of an even count, percentage of
// total, weighted average) are rounded to the request's scale; sums, minimums, maximums and running totals are exact.

import { GridDecimal } from "../decimal/decimal";
import type { GridRoundingMode } from "../decimal/rounding";
import type { CurrencyUnit } from "../money/currency";
import { Money } from "../money/money";
import { DIVISION_BY_ZERO_AGGREGATE, EMPTY_AGGREGATE, type AggregateValue } from "./aggregate-value";
import type { MeasureSample } from "./measure";

/** A sample of a decimal or money measure. */
export type NumericSample = Exclude<MeasureSample, { readonly kind: "category" }>;

/** What a percentage of total divides by: the grand total, or the total of the group's parent. */
export type PercentOfTotalBase = "grand" | "parent";

/** An aggregation request with every default filled in. */
export interface ResolvedAggregationRequest {
  readonly aggregator: string;
  /** Places kept by the results that divide, for decimal measures. Money is always rounded to whole minor units. */
  readonly scale: number;
  readonly rounding: GridRoundingMode;
  readonly percentOf: PercentOfTotalBase;
}

/**
 * The totals around a sample that some aggregators need, as sums in the sample's units (minor units for money):
 * `grandTotal` and `parentTotal` for a percentage of total, `precedingTotal` (the siblings before it) for a running
 * total. A percentage of total with no base given divides by the sample's own sum.
 */
export interface AggregationContext {
  readonly grandTotal?: GridDecimal;
  readonly parentTotal?: GridDecimal;
  readonly precedingTotal?: GridDecimal;
}

/**
 * An aggregator: a numeric one reads decimal and money samples only, so a category measure gets an
 * `unsupported-measure` error from it; one that accepts any sample reads categories too.
 */
export type GridAggregator =
  | {
      readonly id: string;
      readonly accepts: "numeric";
      readonly aggregate: (
        sample: NumericSample,
        request: ResolvedAggregationRequest,
        context: AggregationContext,
      ) => AggregateValue;
    }
  | {
      readonly id: string;
      readonly accepts: "any";
      readonly aggregate: (
        sample: MeasureSample,
        request: ResolvedAggregationRequest,
        context: AggregationContext,
      ) => AggregateValue;
    };

/** Sums already computed, by sample: samples are immutable, so a sum never goes stale, and it goes with its sample. */
const SAMPLE_SUMS = new WeakMap<NumericSample, GridDecimal>();

/** The exact sum of a numeric sample's values, in its units; zero for none. Computed once per sample. */
export function sumOfSample(sample: NumericSample): GridDecimal {
  const known = SAMPLE_SUMS.get(sample);
  if (known !== undefined) {
    return known;
  }
  let total = GridDecimal.zero();
  for (const value of sample.values) {
    total = total.plus(value);
  }
  SAMPLE_SUMS.set(sample, total);
  return total;
}

/** The units of a numeric measure: plain decimals, or minor units of a currency. */
export type NumericUnits = { readonly kind: "decimal" } | { readonly kind: "money"; readonly unit: CurrencyUnit };

/** A number in these units as an aggregate: a decimal, or money from whole minor units (rounded with `rounding`). */
export function numericAggregate(units: NumericUnits, value: GridDecimal, rounding: GridRoundingMode): AggregateValue {
  return units.kind === "money"
    ? { kind: "money", value: Money.ofMinor(value.toBigInt(rounding), units.unit) }
    : { kind: "decimal", value };
}

/** `numerator / denominator` in the sample's units: to the request's scale, or to whole minor units for money. */
function divideInUnits(
  sample: NumericSample,
  numerator: GridDecimal,
  denominator: GridDecimal,
  request: ResolvedAggregationRequest,
): AggregateValue {
  const quotient = numerator.dividedBy(denominator, sample.kind === "money" ? 0 : request.scale, request.rounding);
  return quotient === null ? DIVISION_BY_ZERO_AGGREGATE : numericAggregate(sample, quotient, request.rounding);
}

/** The smallest or largest value (`direction` -1 or 1), without spreading the values into arguments. */
function extreme(sample: NumericSample, direction: -1 | 1, rounding: GridRoundingMode): AggregateValue {
  let best: GridDecimal | null = null;
  for (const value of sample.values) {
    if (best === null || value.compare(best) === direction) {
      best = value;
    }
  }
  return best === null ? EMPTY_AGGREGATE : numericAggregate(sample, best, rounding);
}

/** The median: the middle value, or the mean of the two middle values of an even count. */
function median(sample: NumericSample, request: ResolvedAggregationRequest): AggregateValue {
  // A copy sorted as a statement: Hermes, React Native's engine, has no `toSorted`.
  const sorted = [...sample.values];
  sorted.sort((left, right) => left.compare(right));
  const upper = sorted.at(Math.floor(sorted.length / 2));
  const lower = sorted.at(Math.floor((sorted.length - 1) / 2));
  if (upper === undefined || lower === undefined) {
    return EMPTY_AGGREGATE;
  }
  return divideInUnits(sample, lower.plus(upper), GridDecimal.fromBigInt(2n), request);
}

/** Σ(value × weight) / Σ weight over the values whose weight is valid. */
function weightedAverage(sample: NumericSample, request: ResolvedAggregationRequest): AggregateValue {
  if (sample.values.length === 0) {
    return EMPTY_AGGREGATE;
  }
  if (sample.weighted === null) {
    return { kind: "error", code: "unsupported-measure", message: "A weighted average needs a measure with a weight." };
  }
  let products = GridDecimal.zero();
  let weights = GridDecimal.zero();
  for (const { value, weight } of sample.weighted) {
    products = products.plus(value.times(weight));
    weights = weights.plus(weight);
  }
  return sample.weighted.length === 0 ? EMPTY_AGGREGATE : divideInUnits(sample, products, weights, request);
}

/** The sample's share of its base total, as a fraction (0.25 is 25%). */
function percentOfTotal(sample: NumericSample, request: ResolvedAggregationRequest, context: AggregationContext): AggregateValue {
  if (sample.values.length === 0) {
    return EMPTY_AGGREGATE;
  }
  const own = sumOfSample(sample);
  const base = (request.percentOf === "parent" ? context.parentTotal : context.grandTotal) ?? own;
  const ratio = own.dividedBy(base, request.scale, request.rounding);
  return ratio === null ? DIVISION_BY_ZERO_AGGREGATE : { kind: "decimal", value: ratio };
}

/** The total of the siblings before this sample plus its own sum; the sum alone when nothing precedes it. */
function runningTotal(sample: NumericSample, request: ResolvedAggregationRequest, context: AggregationContext): AggregateValue {
  const preceding = context.precedingTotal;
  if (sample.values.length === 0 && preceding === undefined) {
    return EMPTY_AGGREGATE;
  }
  return numericAggregate(sample, (preceding ?? GridDecimal.zero()).plus(sumOfSample(sample)), request.rounding);
}

/** The built-in aggregators, by id. */
export const BUILT_IN_AGGREGATORS: readonly GridAggregator[] = [
  {
    id: "sum",
    accepts: "numeric",
    aggregate: (sample, request): AggregateValue =>
      sample.values.length === 0 ? EMPTY_AGGREGATE : numericAggregate(sample, sumOfSample(sample), request.rounding),
  },
  {
    id: "average",
    accepts: "numeric",
    aggregate: (sample, request): AggregateValue =>
      sample.values.length === 0
        ? EMPTY_AGGREGATE
        : divideInUnits(sample, sumOfSample(sample), GridDecimal.fromBigInt(BigInt(sample.values.length)), request),
  },
  { id: "min", accepts: "numeric", aggregate: (sample, request): AggregateValue => extreme(sample, -1, request.rounding) },
  { id: "max", accepts: "numeric", aggregate: (sample, request): AggregateValue => extreme(sample, 1, request.rounding) },
  { id: "count", accepts: "any", aggregate: (sample): AggregateValue => ({ kind: "count", value: sample.values.length }) },
  {
    id: "distinctCount",
    accepts: "any",
    aggregate: (sample): AggregateValue => ({
      kind: "count",
      value: new Set(sample.kind === "category" ? sample.values : sample.values.map((value) => value.toString())).size,
    }),
  },
  { id: "median", accepts: "numeric", aggregate: median },
  { id: "percentOfTotal", accepts: "numeric", aggregate: percentOfTotal },
  { id: "runningTotal", accepts: "numeric", aggregate: runningTotal },
  { id: "weightedAverage", accepts: "numeric", aggregate: weightedAverage },
];

/** The ids of the built-in aggregators. */
export const BUILT_IN_AGGREGATOR_IDS: readonly string[] = BUILT_IN_AGGREGATORS.map((aggregator) => aggregator.id);
