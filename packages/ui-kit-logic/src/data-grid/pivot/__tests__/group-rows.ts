// A test double (#51, round 2: the server groups; nothing is grouped in the browser): the grouping the in-memory
// aggregate source answers the pivot tests with. Multi-level grouping: rows into a tree of groups by the values of one or more fields, with each group's row count
// and subtotals, and the grand total. Every aggregate is computed from the group's own source rows (never from its
// children's aggregates, which would make an average of averages). Siblings are ordered deterministically: by key
// (the default), by an aggregate (ties by key), or in first-seen order. Groups whose aggregate fails a `having` filter
// are hidden, and counted: nothing leaves the tree without a count saying so.

import { itemAt } from "../../../list/item-at";
import { mapValue, requireMapValue } from "../../../list/map-value";
import { computeAggregate, type AggregationRequest } from "../../aggregation/aggregate";
import {
  aggregateValueAsDecimal,
  compareAggregatesForSort,
  type AggregateEntry,
  type AggregateValue,
} from "../../aggregation/aggregate-value";
import { sumOfSample, type AggregationContext } from "../../aggregation/aggregators";
import {
  classifyMeasure,
  sampleMeasure,
  type ClassifiedMeasure,
  type GridMeasure,
  type MeasureSample,
} from "../../aggregation/measure";
import { GridDecimal } from "../../decimal/decimal";
import { groupKeyToken, groupPathId, toGroupKey, type GroupKey, type GroupKeyInput } from "../../grouping/group-key";
import type { GroupComparisonOperator } from "../pivot-config";

/** How keys are ordered: by value in `direction`, with the null and empty buckets first or last either way. */
export interface GroupKeyOrder {
  readonly direction: "asc" | "desc";
  /** Where the null and empty buckets go: `last` (the default) puts them after every value, empty before null. */
  readonly nulls: "first" | "last";
  /** Compares two value texts (a locale collation, say). By default numbers compare as numbers, before any text. */
  readonly compare?: (left: string, right: string) => number;
}

/** Where a bucket sorts among the buckets when the null and empty ones go last: values, then empty, then null. */
const BUCKET_RANK: Readonly<Record<GroupKey["kind"], number>> = { value: 0, empty: 1, null: 2 };

/** The default comparison of value texts: as exact numbers when both are numbers, numbers before text, else by code unit. */
export function compareGroupKeyText(left: string, right: string): number {
  const leftNumber = GridDecimal.parse(left);
  const rightNumber = GridDecimal.parse(right);
  if (leftNumber.ok && rightNumber.ok) {
    return leftNumber.value.compare(rightNumber.value);
  }
  if (leftNumber.ok !== rightNumber.ok) {
    return leftNumber.ok ? -1 : 1;
  }
  if (left === right) {
    return 0;
  }
  return left < right ? -1 : 1;
}

/** Orders two keys by `order`. */
export function compareGroupKeys(left: GroupKey, right: GroupKey, order: GroupKeyOrder): number {
  if (left.kind === "value" && right.kind === "value") {
    const compare = order.compare ?? compareGroupKeyText;
    return order.direction === "asc" ? compare(left.value, right.value) : compare(right.value, left.value);
  }
  return order.nulls === "last"
    ? BUCKET_RANK[left.kind] - BUCKET_RANK[right.kind]
    : BUCKET_RANK[right.kind] - BUCKET_RANK[left.kind];
}

/** The bounds on a grouping. */
export interface GroupingLimits {
  /** The most grouping levels. Levels past it are ignored, with a warning. */
  readonly maxLevels: number;
}

/** The grid's grouping bounds. */
export const GROUPING_LIMITS: GroupingLimits = { maxLevels: 8 };

/**
 * How one level orders its groups:
 * - `key`: by key (numbers as numbers), ascending unless `direction` says otherwise; null and empty buckets last
 *   unless `nulls` is `first`; `compare` replaces the comparison of value texts (a locale collation, say).
 * - `aggregate`: by one of the level's aggregates; groups whose aggregate is not a number go last; ties by key.
 * - `first-seen`: in the order the first row of each group appears.
 */
export type GroupSort =
  | {
      readonly by: "key";
      readonly direction?: "asc" | "desc";
      readonly nulls?: "first" | "last";
      readonly compare?: (left: string, right: string) => number;
    }
  | { readonly by: "aggregate"; readonly measure: string; readonly aggregator: string; readonly direction?: "asc" | "desc" }
  | { readonly by: "first-seen" };

/** One grouping level. `ensureKeys` are buckets that exist even when no row falls into them (every month, say). */
export interface GroupLevel<TRow> {
  readonly field: string;
  readonly key: (row: TRow) => GroupKeyInput;
  readonly sort?: GroupSort;
  readonly ensureKeys?: readonly GroupKeyInput[];
}

/** A measure and the aggregates every group computes for it. */
export interface GroupMeasureSpec<TRow> {
  readonly measure: GridMeasure<TRow>;
  readonly aggregations: readonly AggregationRequest[];
  /**
   * The measure's cells for exactly the rows being grouped, already classified: a caller that groups the same rows
   * several times (the pivot builds two axes) reads each cell once. Left out, the grouping classifies them.
   */
  readonly classified?: ClassifiedMeasure;
}

/**
 * Hides the groups of one level (`depth`, 0 for the first; the deepest level when omitted) whose aggregate fails the
 * comparison. An aggregate that is not a number (`empty`, `division-by-zero`, an error) fails every comparison.
 * Money compares in major units.
 */
export interface GroupHavingFilter {
  readonly depth?: number;
  readonly measure: string;
  readonly aggregator: string;
  readonly operator: GroupComparisonOperator;
  readonly value: GridDecimal;
}

/** What to group, by what, and what to compute. */
export interface GroupingOptions<TRow> {
  readonly levels: readonly GroupLevel<TRow>[];
  readonly measures?: readonly GroupMeasureSpec<TRow>[];
  readonly having?: readonly GroupHavingFilter[];
}

/** A row of a group, and its index in the rows given. */
export interface GroupMember<TRow> {
  readonly rowIndex: number;
  readonly row: TRow;
}

/** One group: its key and path, its rows (in source order), its subtotals, and its child groups. */
export interface GroupNode<TRow> {
  /** Stable: derived from the path, so the same data gives the same id. */
  readonly id: string;
  readonly field: string;
  readonly key: GroupKey;
  readonly path: readonly GroupKey[];
  readonly depth: number;
  readonly rowCount: number;
  readonly rowIndexes: readonly number[];
  /** The group's rows with their indexes in the rows given, in source order. */
  readonly members: readonly GroupMember<TRow>[];
  readonly aggregates: readonly AggregateEntry[];
  /** The next level's groups; empty at the deepest level. */
  readonly children: readonly GroupNode<TRow>[];
}

/** The grand total: every row, and every aggregate over all of them. */
export interface GroupTotals {
  readonly rowCount: number;
  readonly aggregates: readonly AggregateEntry[];
}

/** Something about the configuration that was ignored, rather than thrown. */
export interface GroupingWarning {
  readonly code: "too-many-levels" | "unknown-sort-aggregate" | "unknown-having-aggregate";
  readonly message: string;
}

/** The group tree. `hidden` counts the groups (and their rows) that `having` filters hid. */
export interface GroupingResult<TRow> {
  readonly groups: readonly GroupNode<TRow>[];
  readonly total: GroupTotals;
  readonly hidden: { readonly groups: number; readonly rows: number };
  readonly warnings: readonly GroupingWarning[];
}

/** Thrown when two measures share an id: their aggregates could not be told apart. */
export class DuplicateMeasureIdError extends Error {
  public readonly measureId: string;

  /** Names the id that was used twice. */
  public constructor(measureId: string) {
    super(`Two measures share the id "${measureId}". Give each measure an id of its own.`);
    this.name = "DuplicateMeasureIdError";
    this.measureId = measureId;
  }
}

/** A row and its index in the rows given. */
interface RowEntry<TRow> {
  readonly index: number;
  readonly row: TRow;
}

/** A measure, classified once for the whole grouping. */
interface PreparedMeasure {
  readonly id: string;
  readonly classified: ClassifiedMeasure;
  readonly aggregations: readonly AggregationRequest[];
}

/** A level's sort once its references are checked: an aggregate sort carries the request it sorts by. */
type ResolvedSort =
  | {
      readonly by: "key";
      readonly direction: "asc" | "desc";
      readonly nulls: "first" | "last";
      readonly compare?: (left: string, right: string) => number;
    }
  | {
      readonly by: "aggregate";
      readonly measure: string;
      readonly request: AggregationRequest;
      readonly direction: "asc" | "desc";
    }
  | { readonly by: "first-seen" };

/** A `having` filter with the request of the aggregate it compares. */
interface ResolvedHavingFilter extends GroupHavingFilter {
  readonly request: AggregationRequest;
}

/** Everything one grouping run shares. */
interface GroupingRun<TRow> {
  readonly levels: readonly GroupLevel<TRow>[];
  readonly sorts: readonly ResolvedSort[];
  readonly measures: readonly PreparedMeasure[];
  readonly having: readonly ResolvedHavingFilter[];
  readonly grandTotals: ReadonlyMap<string, GridDecimal>;
  readonly hidden: { groups: number; rows: number };
}

/** A group before it is sorted and finished. */
interface GroupDraft<TRow> {
  readonly key: GroupKey;
  readonly entries: RowEntry<TRow>[];
  readonly firstSeen: number;
}

/** A draft with its samples and their sums. */
interface SampledDraft<TRow> extends GroupDraft<TRow> {
  readonly samples: ReadonlyMap<string, MeasureSample>;
  readonly sums: ReadonlyMap<string, GridDecimal>;
}

/** The default key order: ascending, null and empty buckets last. */
const DEFAULT_KEY_ORDER: GroupKeyOrder = { direction: "asc", nulls: "last" };

/** The sort of a level that names none, and of one whose aggregate is not computed. */
const DEFAULT_SORT: ResolvedSort = { by: "key", ...DEFAULT_KEY_ORDER };

/** The samples of every measure over `entries`. */
function samplesOf<TRow>(measures: readonly PreparedMeasure[], entries: readonly RowEntry<TRow>[]): Map<string, MeasureSample> {
  const indexes = entries.map((entry) => entry.index);
  return new Map(measures.map((measure) => [measure.id, sampleMeasure(measure.classified, indexes)]));
}

/** The exact sum of every numeric measure's sample, by measure id (category measures have none). */
function sumsOf(samples: ReadonlyMap<string, MeasureSample>): Map<string, GridDecimal> {
  const sums = new Map<string, GridDecimal>();
  for (const [id, sample] of samples) {
    if (sample.kind !== "category") {
      sums.set(id, sumOfSample(sample));
    }
  }
  return sums;
}

/** The request of `measure` for `aggregator`, when the grouping computes it. */
function findRequest(measures: readonly PreparedMeasure[], measure: string, aggregator: string): AggregationRequest | undefined {
  return measures.find((prepared) => prepared.id === measure)?.aggregations.find((request) => request.aggregator === aggregator);
}

/** The context of a group's aggregates of one measure: the grand, parent and preceding totals. */
function contextOf(
  grandTotals: ReadonlyMap<string, GridDecimal>,
  measure: string,
  parentSums: ReadonlyMap<string, GridDecimal>,
  precedingSums: ReadonlyMap<string, GridDecimal> | null,
): AggregationContext {
  return {
    grandTotal: grandTotals.get(measure),
    parentTotal: parentSums.get(measure),
    precedingTotal: precedingSums?.get(measure),
  };
}

/** Every aggregate of every measure over one set of samples. */
function aggregatesOf<TRow>(
  run: GroupingRun<TRow>,
  samples: ReadonlyMap<string, MeasureSample>,
  parentSums: ReadonlyMap<string, GridDecimal>,
  precedingSums: ReadonlyMap<string, GridDecimal> | null,
): AggregateEntry[] {
  return run.measures.flatMap((measure) => {
    const sample = requireMapValue(samples, measure.id, "Measure");
    const context = contextOf(run.grandTotals, measure.id, parentSums, precedingSums);
    return measure.aggregations.map((request) => ({
      measure: measure.id,
      aggregator: request.aggregator,
      value: computeAggregate(sample, request, { context }),
      stats: sample.stats,
    }));
  });
}

/** Orders a level's drafts by its sort; every order ends with first-seen, so it is total and deterministic. */
function sortDrafts<TRow>(
  run: GroupingRun<TRow>,
  drafts: readonly SampledDraft<TRow>[],
  sort: ResolvedSort,
  parentSums: ReadonlyMap<string, GridDecimal>,
): SampledDraft<TRow>[] {
  // Copies sorted as statements: Hermes, React Native's engine, has no `toSorted`.
  if (sort.by === "first-seen") {
    const ordered = [...drafts];
    ordered.sort((left, right) => left.firstSeen - right.firstSeen);
    return ordered;
  }
  if (sort.by === "key") {
    const ordered = [...drafts];
    ordered.sort((left, right) => compareGroupKeys(left.key, right.key, sort) || left.firstSeen - right.firstSeen);
    return ordered;
  }
  const context = contextOf(run.grandTotals, sort.measure, parentSums, null);
  const keyed = drafts.map((draft) => ({
    draft,
    value: computeAggregate(requireMapValue(draft.samples, sort.measure, "Measure"), sort.request, {
      context,
    }),
  }));
  keyed.sort(
    (left, right) =>
      compareAggregatesForSort(left.value, right.value, sort.direction) ||
      compareGroupKeys(left.draft.key, right.draft.key, DEFAULT_KEY_ORDER) ||
      left.draft.firstSeen - right.draft.firstSeen,
  );
  return keyed.map(({ draft }) => draft);
}

/** Whether a group's aggregate passes one `having` comparison. Anything that is not a number fails. */
function passes(aggregate: AggregateValue, filter: GroupHavingFilter): boolean {
  const value = aggregateValueAsDecimal(aggregate);
  if (value === null) {
    return false;
  }
  const order = value.compare(filter.value);
  switch (filter.operator) {
    case "eq":
      return order === 0;
    case "ne":
      return order !== 0;
    case "gt":
      return order > 0;
    case "gte":
      return order >= 0;
    case "lt":
      return order < 0;
    case "lte":
      return order <= 0;
  }
}

/** The groups of level `depth` over `entries`, sorted, with their subtotals and children. */
function buildLevel<TRow>(
  run: GroupingRun<TRow>,
  depth: number,
  entries: readonly RowEntry<TRow>[],
  parentPath: readonly GroupKey[],
  parentSums: ReadonlyMap<string, GridDecimal>,
): GroupNode<TRow>[] {
  const level = run.levels.at(depth);
  if (level === undefined) {
    return [];
  }
  const buckets = new Map<string, GroupDraft<TRow>>();
  const bucketOf = (key: GroupKey): GroupDraft<TRow> => {
    const token = groupKeyToken(key);
    const existing = buckets.get(token);
    if (existing !== undefined) {
      return existing;
    }
    const created: GroupDraft<TRow> = { key, entries: [], firstSeen: buckets.size };
    buckets.set(token, created);
    return created;
  };
  for (const entry of entries) {
    bucketOf(toGroupKey(level.key(entry.row))).entries.push(entry);
  }
  for (const input of level.ensureKeys ?? []) {
    bucketOf(toGroupKey(input));
  }
  const drafts = [...buckets.values()].map((draft): SampledDraft<TRow> => {
    const samples = samplesOf(run.measures, draft.entries);
    return { ...draft, samples, sums: sumsOf(samples) };
  });
  const filters = run.having.filter((filter) => (filter.depth ?? run.levels.length - 1) === depth);
  const preceding = new Map<string, GridDecimal>();
  const nodes: GroupNode<TRow>[] = [];
  for (const draft of sortDrafts(run, drafts, itemAt(run.sorts, depth, DEFAULT_SORT), parentSums)) {
    const path = [...parentPath, draft.key];
    const precedingBefore = new Map(preceding);
    const aggregates = aggregatesOf(run, draft.samples, parentSums, precedingBefore);
    for (const [id, sum] of draft.sums) {
      preceding.set(id, mapValue(preceding, id, GridDecimal.zero()).plus(sum));
    }
    const visible = filters.every((filter) => {
      const context = contextOf(run.grandTotals, filter.measure, parentSums, precedingBefore);
      const sample = requireMapValue(draft.samples, filter.measure, "Measure");
      return passes(computeAggregate(sample, filter.request, { context }), filter);
    });
    if (visible) {
      nodes.push({
        id: groupPathId(path),
        field: level.field,
        key: draft.key,
        path,
        depth,
        rowCount: draft.entries.length,
        rowIndexes: draft.entries.map((entry) => entry.index),
        members: draft.entries.map((entry) => ({ rowIndex: entry.index, row: entry.row })),
        aggregates,
        children: buildLevel(run, depth + 1, draft.entries, path, draft.sums),
      });
    } else {
      run.hidden.groups += 1;
      run.hidden.rows += draft.entries.length;
    }
  }
  return nodes;
}

/** A level's sort with its references checked: an aggregate the grouping does not compute falls back to the key. */
function resolveSort<TRow>(
  level: GroupLevel<TRow>,
  measures: readonly PreparedMeasure[],
  warnings: GroupingWarning[],
): ResolvedSort {
  const sort = level.sort ?? { by: "key" };
  switch (sort.by) {
    case "first-seen":
      return sort;
    case "key":
      return { by: "key", direction: sort.direction ?? "asc", nulls: sort.nulls ?? "last", compare: sort.compare };
    case "aggregate": {
      const request = findRequest(measures, sort.measure, sort.aggregator);
      if (request === undefined) {
        warnings.push({
          code: "unknown-sort-aggregate",
          message: `Level "${level.field}" sorts by ${sort.measure}.${sort.aggregator}, which the grouping does not compute; it sorts by key instead.`,
        });
        return DEFAULT_SORT;
      }
      return { by: "aggregate", measure: sort.measure, request, direction: sort.direction ?? "asc" };
    }
  }
}

/**
 * Groups `rows` by `options.levels`, computing each measure's aggregations for every group and for the grand total.
 * Throws {@link DuplicateMeasureIdError} for two measures with one id; every other problem (too many levels, a sort
 * or filter on an aggregate that is not computed) is ignored with a warning in the result.
 */
export function groupRows<TRow>(rows: readonly TRow[], options: GroupingOptions<TRow>): GroupingResult<TRow> {
  const warnings: GroupingWarning[] = [];
  const levels = options.levels.slice(0, GROUPING_LIMITS.maxLevels);
  if (options.levels.length > levels.length) {
    warnings.push({
      code: "too-many-levels",
      message: `A grouping has at most ${String(GROUPING_LIMITS.maxLevels)} levels; the other ${String(options.levels.length - levels.length)} are ignored.`,
    });
  }
  const ids = new Set<string>();
  const measures = (options.measures ?? []).map((spec): PreparedMeasure => {
    if (ids.has(spec.measure.id)) {
      throw new DuplicateMeasureIdError(spec.measure.id);
    }
    ids.add(spec.measure.id);
    return {
      id: spec.measure.id,
      classified: spec.classified ?? classifyMeasure(rows, spec.measure),
      aggregations: spec.aggregations,
    };
  });
  const having = (options.having ?? []).flatMap((filter): ResolvedHavingFilter[] => {
    const request = findRequest(measures, filter.measure, filter.aggregator);
    if (request === undefined) {
      warnings.push({
        code: "unknown-having-aggregate",
        message: `A filter on ${filter.measure}.${filter.aggregator} is ignored: the grouping does not compute that aggregate.`,
      });
      return [];
    }
    return [{ ...filter, request }];
  });
  const entries = rows.map((row, index) => ({ index, row }));
  const totalSamples = samplesOf(measures, entries);
  const grandTotals = sumsOf(totalSamples);
  const run: GroupingRun<TRow> = {
    levels,
    sorts: levels.map((level) => resolveSort(level, measures, warnings)),
    measures,
    having,
    grandTotals,
    hidden: { groups: 0, rows: 0 },
  };
  const groups = buildLevel(run, 0, entries, [], grandTotals);
  return {
    groups,
    total: { rowCount: rows.length, aggregates: aggregatesOf(run, totalSamples, grandTotals, null) },
    hidden: { groups: run.hidden.groups, rows: run.hidden.rows },
    warnings,
  };
}
