// Running an aggregation: a request (which aggregator, at which scale, rounded how) applied to a sample, with every
// failure returned as an aggregate value, never thrown. An aggregator that throws gives an `aggregator-failed` value,
// so one bad aggregate cannot break a whole grid. The aggregators are the built-in ones, by id.

import { AggregationRequestSchema, AggregatorIdSchema } from "@repo/contracts";
import { z } from "zod";

import { itemAt } from "../../list/item-at";
import { GridDecimal } from "../decimal/decimal";
import { DEFAULT_GRID_ROUNDING_MODE } from "../decimal/rounding";
import { EMPTY_AGGREGATE, type AggregateEntry, type AggregateValue } from "./aggregate-value";
import {
  BUILT_IN_AGGREGATORS,
  numericAggregate,
  type AggregationContext,
  type GridAggregator,
  type ResolvedAggregationRequest,
} from "./aggregators";
import {
  classifyMeasure,
  sampleMeasure,
  type ClassifiedMeasure,
  type GridMeasure,
  type MeasureSample,
  type NumericCell,
} from "./measure";

/** Places kept by a decimal result that divides, when a request names none. */
export const DEFAULT_AGGREGATION_SCALE = 10;

/** The built-in aggregators, by id: a Map, so an id from a saved configuration can never reach a prototype. */
const AGGREGATORS: ReadonlyMap<string, GridAggregator> = new Map(
  BUILT_IN_AGGREGATORS.map((aggregator: GridAggregator): [string, GridAggregator] => [aggregator.id, aggregator]),
);

/** What a row index past the rows reads as. */
const BLANK_CELL: NumericCell = { kind: "blank" };

/** An aggregator id (a letter, then letters, digits, `_` or `-`; at most 64 characters): the wire's, in `@repo/contracts`. */
export { AggregatorIdSchema };

/** Which aggregation to run, as a saved configuration holds it: the wire's schema, in `@repo/contracts`. */
export { AggregationRequestSchema };

/** One aggregation request. */
export type AggregationRequest = z.infer<typeof AggregationRequestSchema>;

/** Where an aggregation runs: the totals around the sample. */
export interface AggregationOptions {
  readonly context?: AggregationContext;
}

/** A request with its defaults filled in. */
export function resolveAggregationRequest(request: AggregationRequest): ResolvedAggregationRequest {
  return {
    aggregator: request.aggregator,
    scale: request.scale ?? DEFAULT_AGGREGATION_SCALE,
    rounding: request.rounding ?? DEFAULT_GRID_ROUNDING_MODE,
    percentOf: request.percentOf ?? "grand",
  };
}

/** Runs one request on a sample. Unknown aggregators, unsupported measures and thrown errors come back as values. */
export function computeAggregate(
  sample: MeasureSample,
  request: AggregationRequest,
  options: AggregationOptions = {},
): AggregateValue {
  const aggregator = AGGREGATORS.get(request.aggregator);
  if (aggregator === undefined) {
    return { kind: "error", code: "unknown-aggregator", message: `There is no aggregator "${request.aggregator}".` };
  }
  const resolved = resolveAggregationRequest(request);
  const context = options.context ?? {};
  try {
    if (aggregator.accepts === "any") {
      return aggregator.aggregate(sample, resolved, context);
    }
    if (sample.kind === "category") {
      return {
        kind: "error",
        code: "unsupported-measure",
        message: `The aggregator "${request.aggregator}" needs numbers; a category measure only counts.`,
      };
    }
    return aggregator.aggregate(sample, resolved, context);
  } catch (thrown) {
    const error = z.instanceof(Error).safeParse(thrown);
    return { kind: "error", code: "aggregator-failed", message: error.success ? error.data.message : String(thrown) };
  }
}

/** Runs every request on one sample of `measure`, returning one entry per request, in order. */
export function aggregateSample(
  measure: string,
  sample: MeasureSample,
  requests: readonly AggregationRequest[],
  options: AggregationOptions = {},
): readonly AggregateEntry[] {
  return requests.map((request) => ({
    measure,
    aggregator: request.aggregator,
    value: computeAggregate(sample, request, options),
    stats: sample.stats,
  }));
}

/** Aggregates every row of `measure` with each request: the one call for a flat list of rows. */
export function aggregateRows<TRow>(
  rows: readonly TRow[],
  measure: GridMeasure<TRow>,
  requests: readonly AggregationRequest[],
  options: AggregationOptions = {},
): readonly AggregateEntry[] {
  return aggregateSample(measure.id, sampleMeasure(classifyMeasure(rows, measure)), requests, options);
}

/**
 * The running total at each row (the rows at `indexes`, all rows when omitted, in that order): the exact sum of the
 * values so far. A blank or invalid cell carries the total before it; rows before the first value are `empty`. A
 * category measure has no running total: every row is an `unsupported-measure` error.
 */
export function runningTotals(classified: ClassifiedMeasure, indexes?: readonly number[]): readonly AggregateValue[] {
  const rowIndexes = indexes ?? Array.from({ length: classified.cells.length }, (_, index) => index);
  if (classified.kind === "category") {
    const unsupported: AggregateValue = {
      kind: "error",
      code: "unsupported-measure",
      message: "A category measure has no running total.",
    };
    return rowIndexes.map(() => unsupported);
  }
  let total: GridDecimal | null = null;
  return rowIndexes.map((index) => {
    const cell = itemAt(classified.cells, index, BLANK_CELL);
    if (cell.kind === "value") {
      total = (total ?? GridDecimal.zero()).plus(cell.value);
    }
    return total === null ? EMPTY_AGGREGATE : numericAggregate(classified, total, DEFAULT_GRID_ROUNDING_MODE);
  });
}
