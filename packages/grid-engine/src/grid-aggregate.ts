// The core of a grid's analytics on the server (#51): the measures, the aggregates of a set of rows, the groups of one
// level, and their order. The grouped view (`grid-groups.ts`) and the pivot (`grid-pivot.ts`) are built from it, so
// both read a group, an empty value and an aggregate the same way. Only fields of the catalog can be named: a level
// must be `groupable`, and a sum, average, minimum or maximum needs a `measure`, so a field name from a request never
// looks anything up by itself.
//
// The rules, in one place:
// - An empty cell (no value, or empty text: what the filter's `isEmpty` matches) is skipped by every aggregation
//   and falls into the `null` group, whose condition is `isEmpty`. Any other value is its own group, by its text,
//   and its condition is `eq` with the value itself.
// - Sums, minimums and maximums are exact. An average is rounded once: a number to its scale, money to a whole minor
//   unit. Money reads whole minor units, and a fraction of one is an error value, never rounded away.
// - `count` counts the values, `distinctCount` the different ones, on any field: text, a choice, a date or a number
//   (each value of a multi field counts). Both are 0 for an empty group, where the others are `empty`.
// - `median` is the middle value, or the average of the two middle ones, rounded as an average is. `weightedAverage`
//   divides the sum of each value times its row's weight by the sum of the weights, rounded once; a row whose value or
//   weight is empty is left out, and weights that sum to zero are a division by zero.
import type { AggregateEntryWire, AggregateValueWire, GridFilterCondition, GridGroupKey, GridGroupSort } from "@repo/contracts";

import type { GridCatalog, GridFieldSpec, GridMeasureKind, GridScalar } from "./grid-catalog.js";
import { GridExactDecimal, type GridRoundingMode } from "./grid-decimal.js";
import { GridIssues, type GridTranslation } from "./grid-predicate.js";
import { GridRefusal } from "./grid-refusal.js";

/** As a person sorts text: capitals make no difference, and 9 comes before 10, as the grid's rows sort. */
const { compare: compareText } = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

/** The aggregators that need numbers, so a `measure`; every field can be counted. */
const NUMERIC_AGGREGATORS: ReadonlySet<string> = new Set([
  "sum",
  "average",
  "min",
  "max",
  "percentOfTotal",
  "median",
  "weightedAverage",
]);

/** The longest text of one group key the wire carries. */
const MAX_KEY_LENGTH = 1000;

/**
 * One aggregation of a measure: the aggregator, the places and mode an average or a percentage rounds to, and what a
 * percentage of total divides by (the grand total when left out).
 */
export interface GridAggregationPlan {
  readonly aggregator: string;
  readonly scale: number;
  readonly rounding: GridRoundingMode;
  readonly percentOf?: "grand" | "parent";
}

/**
 * The sums a percentage of total divides by, by measure id: the grand total's, and the parent group's (the grand
 * total's for a top-level group).
 */
export interface GridPercentBases {
  readonly grand: ReadonlyMap<string, GridExactDecimal>;
  readonly parent: ReadonlyMap<string, GridExactDecimal>;
}

/** A measure of a request, checked against the catalog. */
export interface GridMeasurePlan<TRow> {
  readonly id: string;
  readonly spec: GridFieldSpec<TRow>;
  /** How its numbers aggregate, or `null` for a field without a `measure`, which can only be counted. */
  readonly kind: GridMeasureKind | null;
  readonly aggregations: readonly GridAggregationPlan[];
  /** The number field that weighs each row in a weighted average, or `null` when the request names none. */
  readonly weight: GridFieldSpec<TRow> | null;
}

/** A measure as a request names it. */
export interface GridMeasureRequest {
  readonly id: string;
  readonly field: string;
  readonly aggregations: readonly GridAggregationPlan[];
  readonly weightField?: string | undefined;
}

/**
 * One aggregate: its wire value, and the exact number it orders by (`null` when it is empty or an error, which sort as
 * empty values do).
 */
export interface GridComputedAggregate {
  readonly measure: string;
  readonly aggregator: string;
  readonly value: AggregateValueWire;
  readonly order: GridExactDecimal | null;
}

/** The rows of one group of one level: its key, the value it stands for, and its rows in their order. */
export interface GridGroupBucket<TRow> {
  readonly key: GridGroupKey;
  /** The value of the group's rows, or `null` for the empty group. */
  readonly value: string | number | boolean | null;
  readonly rows: readonly TRow[];
}

/** Fails as invalid input with the problems of every translation of one request that has any, all at once. */
export function refuseUnlessValid(translations: readonly GridTranslation<object>[]): void {
  const errors = translations.flatMap((translation) => (translation.ok ? [] : Object.entries(translation.errors)));
  if (errors.length > 0) {
    throw new GridRefusal("The grid analytics request is not valid", Object.fromEntries(errors));
  }
}

/** The measures of a request, or the problems with them. `path` is where the measures sit in the request. */
export function planMeasures<TRow>(
  measures: readonly GridMeasureRequest[],
  catalog: GridCatalog<TRow>,
  path: string,
): GridTranslation<GridMeasurePlan<TRow>[]> {
  const issues = new GridIssues();
  const plans = measures.flatMap((measure: GridMeasureRequest, index: number): GridMeasurePlan<TRow>[] => {
    const spec = catalog.fields.get(measure.field);
    if (spec === undefined) {
      issues.add(`${path}.${String(index)}.field`, `No column ${measure.field} can be aggregated`);
      return [];
    }
    const kind = spec.measure ?? null;
    if (kind === null && measure.aggregations.some(({ aggregator }): boolean => NUMERIC_AGGREGATORS.has(aggregator))) {
      issues.add(`${path}.${String(index)}.aggregations`, `The column ${spec.name} holds no numbers, so it can only be counted`);
      return [];
    }
    const { weightField } = measure;
    const weight = weightField === undefined ? null : (catalog.fields.get(weightField) ?? null);
    if (weightField !== undefined && (weight?.measure ?? null) === null) {
      issues.add(`${path}.${String(index)}.weightField`, `No column ${weightField} can weigh a weighted average`);
      return [];
    }
    return [{ id: measure.id, spec, kind, aggregations: measure.aggregations, weight }];
  });
  return issues.result(plans);
}

/** A level of a request, with the catalog's field it groups by. */
export interface GridLevelPlan<TRow, TLevel> {
  readonly level: TLevel;
  readonly spec: GridFieldSpec<TRow>;
}

/** The levels a request groups by, each with its field, or the problems with them. `path` is where they sit. */
export function planLevels<TRow, TLevel extends { readonly field: string }>(
  levels: readonly TLevel[],
  catalog: GridCatalog<TRow>,
  path: string,
): GridTranslation<GridLevelPlan<TRow, TLevel>[]> {
  const issues = new GridIssues();
  const plans = levels.flatMap((level: TLevel, index: number): GridLevelPlan<TRow, TLevel>[] => {
    const spec = catalog.fields.get(level.field);
    if (spec?.groupable !== true) {
      issues.add(`${path}.${String(index)}.field`, `No column ${level.field} can be grouped by`);
      return [];
    }
    return [{ level, spec }];
  });
  return issues.result(plans);
}

/** Whether a cell is empty, as the filter's `isEmpty` reads it. */
function isEmptyValue(value: GridScalar): value is null | "" {
  return value === null || value === "";
}

/** The key of a group whose rows hold `value`. */
export function groupKeyOf(value: GridScalar): GridGroupKey {
  if (isEmptyValue(value)) return { kind: "null" };
  const text = String(value);
  if (text.length > MAX_KEY_LENGTH) throw new Error(`A group key is longer than ${String(MAX_KEY_LENGTH)} characters`);
  return { kind: "value", value: text };
}

/** The condition that matches the rows of a group of `spec`'s field: `isEmpty` for the empty group, else `eq`. */
export function groupCondition<TRow>(spec: GridFieldSpec<TRow>, value: string | number | boolean | null): GridFilterCondition {
  return value === null
    ? { kind: "condition", field: spec.name, operator: "isEmpty" }
    : { kind: "condition", field: spec.name, operator: "eq", value };
}

/** The rows by their value of `spec`'s field, the groups in the order their first row comes, each in the rows' order. */
export function partitionRows<TRow>(rows: readonly TRow[], spec: GridFieldSpec<TRow>): GridGroupBucket<TRow>[] {
  const buckets = new Map<string, { key: GridGroupKey; value: string | number | boolean | null; rows: TRow[] }>();
  for (const row of rows) {
    const read = spec.read(row);
    const value = isEmptyValue(read) ? null : read;
    const token = value === null ? "null" : `v${String(value)}`;
    const bucket = buckets.get(token);
    if (bucket === undefined) {
      buckets.set(token, { key: groupKeyOf(value), value, rows: [row] });
    } else {
      bucket.rows.push(row);
    }
  }
  return [...buckets.values()];
}

/**
 * The values of a field among the rows, empty cells left out, each value of a multi field on its own, as their texts,
 * which are equal when the values are (a number's text is exact).
 */
function countedOf<TRow>(rows: readonly TRow[], spec: GridFieldSpec<TRow>): string[] {
  return rows.flatMap((row: TRow): string[] => {
    const values: readonly GridScalar[] = spec.readList === undefined ? [spec.read(row)] : spec.readList(row);
    return values.flatMap((value: GridScalar): string[] => {
      return isEmptyValue(value) ? [] : [String(value)];
    });
  });
}

/** The exact values of a measure among the rows, empty cells left out. */
function valuesOf<TRow>(rows: readonly TRow[], measure: GridMeasurePlan<TRow>): GridExactDecimal[] {
  return rows.flatMap((row: TRow): GridExactDecimal[] => {
    const value = measure.spec.read(row);
    const exact = isEmptyValue(value) ? null : GridExactDecimal.of(Number(value));
    return exact === null ? [] : [exact];
  });
}

/** The exact value and weight of each row that has both, empty cells left out. */
function weighedOf<TRow>(
  rows: readonly TRow[],
  measure: GridMeasurePlan<TRow>,
  weight: GridFieldSpec<TRow>,
): { readonly value: GridExactDecimal; readonly weight: GridExactDecimal }[] {
  return rows.flatMap((row: TRow) => {
    const value = measure.spec.read(row);
    const by = weight.read(row);
    const exact = isEmptyValue(value) ? null : GridExactDecimal.of(Number(value));
    const weighs = isEmptyValue(by) ? null : GridExactDecimal.of(Number(by));
    return exact === null || weighs === null ? [] : [{ value: exact, weight: weighs }];
  });
}

/**
 * The middle of some values, at least one (the two middle ones' average for an even count), rounded to `scale` with
 * `mode`.
 */
function medianOf(values: readonly GridExactDecimal[], scale: number, mode: GridRoundingMode): GridExactDecimal {
  const sorted = values.toSorted((left: GridExactDecimal, right: GridExactDecimal): number => left.compare(right));
  const middle = sorted.slice(Math.ceil(sorted.length / 2) - 1, Math.floor(sorted.length / 2) + 1);
  return sumOf(middle).dividedBy(middle.length, scale, mode);
}

/** An aggregate that is a number: a decimal, or money in minor units. */
function numeric(kind: GridMeasureKind, value: GridExactDecimal): AggregateValueWire {
  return kind.kind === "money"
    ? { kind: "money", currency: kind.currency, minor: value.toWire() }
    : { kind: "decimal", value: value.toWire() };
}

/** The smallest or largest of `first` and the other values, `sign` -1 for the smallest. */
function extreme(first: GridExactDecimal, values: readonly GridExactDecimal[], sign: number): GridExactDecimal {
  return values.reduce(
    (best: GridExactDecimal, value: GridExactDecimal): GridExactDecimal => (value.compare(best) === sign ? value : best),
    first,
  );
}

/** The sum of some values. */
function sumOf(values: readonly GridExactDecimal[]): GridExactDecimal {
  return values.reduce(
    (sum: GridExactDecimal, value: GridExactDecimal): GridExactDecimal => sum.plus(value),
    GridExactDecimal.zero,
  );
}

/** An aggregate, with the number it orders by. */
function computed(
  measure: string,
  aggregator: string,
  value: AggregateValueWire,
  order: GridExactDecimal | null,
): GridComputedAggregate {
  return { measure, aggregator, value, order };
}

/**
 * One aggregation of a measure over some rows. A percentage of total divides the rows' sum by its base in `bases`, or
 * by the rows' own sum when it has none.
 */
export function aggregateOf<TRow>(
  rows: readonly TRow[],
  measure: GridMeasurePlan<TRow>,
  aggregation: GridAggregationPlan,
  bases: GridPercentBases,
): GridComputedAggregate {
  const { aggregator } = aggregation;
  const done = (value: AggregateValueWire, order: GridExactDecimal | null): GridComputedAggregate =>
    computed(measure.id, aggregator, value, order);
  if (aggregator === "count" || aggregator === "distinctCount") {
    const counted = countedOf(rows, measure.spec);
    const count = aggregator === "count" ? counted.length : new Set(counted).size;
    return done({ kind: "count", value: count }, GridExactDecimal.of(count));
  }
  if (!NUMERIC_AGGREGATORS.has(aggregator)) {
    const message = `The server does not compute ${aggregator}`;
    return done({ kind: "error", code: "unknown-aggregator", message }, null);
  }
  const { kind } = measure;
  if (kind === null) {
    // Planning refuses this first; a plan made by hand still gets an error value, never a number read from text.
    const message = `${measure.spec.name} holds no numbers, so it can only be counted`;
    return done({ kind: "error", code: "aggregator-failed", message }, null);
  }
  const values = valuesOf(rows, measure);
  if (kind.kind === "money" && values.some((value: GridExactDecimal): boolean => !value.isInteger())) {
    const message = `${measure.spec.name} holds a fraction of a minor unit`;
    return done({ kind: "error", code: "aggregator-failed", message }, null);
  }
  // Money divides to a whole minor unit; a number to the measure's places.
  const scale = kind.kind === "money" ? 0 : aggregation.scale;
  if (aggregator === "weightedAverage") {
    const { weight } = measure;
    if (weight === null) {
      const message = `A weighted average of ${measure.spec.name} needs the column that weighs each row`;
      return done({ kind: "error", code: "aggregator-failed", message }, null);
    }
    const weighed = weighedOf(rows, measure, weight);
    if (weighed.length === 0) return done({ kind: "empty" }, null);
    const total = sumOf(weighed.map((entry) => entry.value.times(entry.weight)));
    const average = total.ratioTo(sumOf(weighed.map((entry) => entry.weight)), scale, aggregation.rounding);
    return average === null ? done({ kind: "division-by-zero" }, null) : done(numeric(kind, average), average);
  }
  const first = values.at(0);
  if (first === undefined) return done({ kind: "empty" }, null);
  if (aggregator === "median") {
    const middle = medianOf(values, scale, aggregation.rounding);
    return done(numeric(kind, middle), middle);
  }

  if (aggregator === "percentOfTotal") {
    const own = sumOf(values);
    const base = (aggregation.percentOf === "parent" ? bases.parent : bases.grand).get(measure.id) ?? own;
    const ratio = own.ratioTo(base, aggregation.scale, aggregation.rounding);
    return ratio === null ? done({ kind: "division-by-zero" }, null) : done({ kind: "decimal", value: ratio.toWire() }, ratio);
  }
  const result =
    aggregator === "sum"
      ? sumOf(values)
      : aggregator === "average"
        ? sumOf(values).dividedBy(values.length, scale, aggregation.rounding)
        : extreme(first, values, aggregator === "min" ? -1 : 1);
  return done(numeric(kind, result), result);
}

/** Every aggregation of every measure over some rows, in the request's order, a percentage of total over `bases`. */
export function aggregatesOf<TRow>(
  rows: readonly TRow[],
  measures: readonly GridMeasurePlan<TRow>[],
  bases: GridPercentBases,
): GridComputedAggregate[] {
  return measures.flatMap((measure: GridMeasurePlan<TRow>): GridComputedAggregate[] =>
    measure.aggregations.map((aggregation: GridAggregationPlan): GridComputedAggregate =>
      aggregateOf(rows, measure, aggregation, bases),
    ),
  );
}

/** The sum of every number measure over some rows, by measure id: the base of a percentage of total. */
export function sumsOf<TRow>(rows: readonly TRow[], measures: readonly GridMeasurePlan<TRow>[]): Map<string, GridExactDecimal> {
  return new Map(
    measures.flatMap((measure: GridMeasurePlan<TRow>): [string, GridExactDecimal][] =>
      measure.kind === null ? [] : [[measure.id, sumOf(valuesOf(rows, measure))]],
    ),
  );
}

/** The wire entries of some aggregates. */
export function wireAggregates(aggregates: readonly GridComputedAggregate[]): AggregateEntryWire[] {
  return aggregates.map(({ measure, aggregator, value }: GridComputedAggregate): AggregateEntryWire => ({
    measure,
    aggregator,
    value,
  }));
}

/**
 * One key of a level's order: the wire's `GridGroupSort`, where a pivot may also name an aggregator the server lacks,
 * whose groups then order as if their aggregate were empty.
 */
export type GridGroupOrderKey =
  | Exclude<GridGroupSort, { readonly by: "aggregate" }>
  | {
      readonly by: "aggregate";
      readonly measure: string;
      readonly aggregator: string;
      readonly direction: "asc" | "desc";
      readonly nulls: "first" | "last";
    };

/** A group with what its order reads. */
export interface GridSortableGroup<TRow> {
  readonly bucket: GridGroupBucket<TRow>;
  readonly aggregates: readonly GridComputedAggregate[];
}

/** Orders two values of a field that are not empty, the lowest first: text as a person reads it, then by code unit. */
function compareValues<TRow>(
  spec: GridFieldSpec<TRow>,
  left: string | number | boolean,
  right: string | number | boolean,
): number {
  if (spec.kind !== "text") return Math.sign(Number(left) - Number(right));
  // Two groups never hold the same value, so texts a person reads as one still go by code unit, and never tie.
  const text = compareText(String(left), String(right));
  if (text !== 0) return text;
  return String(left) < String(right) ? -1 : 1;
}

/** Orders two possibly empty values: empty first or last whatever the direction, the others by `compare`. */
function withNulls<TValue>(
  left: TValue | null,
  right: TValue | null,
  nulls: "first" | "last",
  direction: "asc" | "desc",
  compare: (a: TValue, b: TValue) => number,
): number {
  if (left === null || right === null) {
    if (left === right) return 0;
    return (left === null) === (nulls === "first") ? -1 : 1;
  }
  const sign = compare(left, right);
  return direction === "asc" ? sign : -sign;
}

/** The exact number an aggregate of a group orders by, or `null` when it has none. */
function orderOf<TRow>(group: GridSortableGroup<TRow>, measure: string, aggregator: string): GridExactDecimal | null {
  return (
    group.aggregates.find((entry: GridComputedAggregate): boolean => entry.measure === measure && entry.aggregator === aggregator)
      ?.order ?? null
  );
}

/** Orders two groups by one key of a level's order. */
function compareBy<TRow>(
  sort: GridGroupOrderKey,
  spec: GridFieldSpec<TRow>,
  left: GridSortableGroup<TRow>,
  right: GridSortableGroup<TRow>,
): number {
  switch (sort.by) {
    case "key":
      return withNulls(left.bucket.value, right.bucket.value, sort.nulls, sort.direction, (a, b) => compareValues(spec, a, b));
    case "rowCount": {
      const sign = Math.sign(left.bucket.rows.length - right.bucket.rows.length);
      return sort.direction === "asc" ? sign : -sign;
    }
    case "aggregate":
      return withNulls(
        orderOf(left, sort.measure, sort.aggregator),
        orderOf(right, sort.measure, sort.aggregator),
        sort.nulls,
        sort.direction,
        (a: GridExactDecimal, b: GridExactDecimal): number => a.compare(b),
      );
  }
}

/** The key ascending, empty last: how groups go when nothing else orders them, and how ties end. */
const BY_KEY: GridGroupOrderKey = { by: "key", direction: "asc", nulls: "last" };

/**
 * A level's groups in its order: by each sort key in turn, then by key ascending (empty last), so two groups never tie
 * and the same rows always give the same order.
 */
export function sortGroups<TRow>(
  groups: readonly GridSortableGroup<TRow>[],
  sorts: readonly GridGroupOrderKey[],
  spec: GridFieldSpec<TRow>,
): GridSortableGroup<TRow>[] {
  const keys = [...sorts, BY_KEY];
  return groups.toSorted((left: GridSortableGroup<TRow>, right: GridSortableGroup<TRow>): number =>
    keys.reduce((sign: number, sort: GridGroupOrderKey): number => (sign === 0 ? compareBy(sort, spec, left, right) : sign), 0),
  );
}
