// A grid's grouped view, computed on the server (#51): the request's matching rows, grouped level by level, with each
// group's key, conditions, counts and aggregates, and a page of the children of every open group. The rows are filtered
// and ordered as a page of the grid is (`in-memory-grid.ts`), and the records of a deepest group keep that order. It
// runs on rows held in memory, in place of a database (ADR-0016).
//
// Bounded (SECURITY.md): one answer holds at most `GRID_MAX_ANALYTICS_NODES` group rows and records. A page that
// would pass the bound stops short, with a cursor where it stopped, so the grid offers the rest as "Show more" instead
// of the server doing unbounded work. A cursor is an offset into its group's children, bound to the request's
// fingerprint and the group's path, so it is never read with another request or group.
//
// Group filters (`having`) leave out the groups whose aggregates fail them, and the answer counts what they hid over
// the whole tree. A hidden group still counts in its parent's rows and aggregates, and in the grand total. A
// percentage of total divides a group's sum by the grand total's or its parent's.
import { createHash } from "node:crypto";

import {
  GRID_MAX_ANALYTICS_NODES,
  GRID_MAX_GROUP_PAGE_SIZE,
  type GridAnalyticsChildren,
  type GridAnalyticsGroupRow,
  type GridAnalyticsGroupsRequest,
  type GridAnalyticsGroupsResult,
  type GridAnalyticsLevel,
  type GridAnalyticsMeasure,
  type GridFilterCondition,
  type GridGroupCursor,
  type GridGroupFilter,
  type GridGroupKey,
  type GridGroupSort,
  type GridHiddenGroups,
} from "@repo/contracts";
import { z } from "zod";

import { encodeCursor } from "./cursor-text.js";
import {
  aggregatesOf,
  groupCondition,
  type GridComputedAggregate,
  type GridLevelPlan,
  type GridMeasurePlan,
  type GridSortableGroup,
  partitionRows,
  planLevels,
  planMeasures,
  refuseUnlessValid,
  sortGroups,
  sumsOf,
  wireAggregates,
} from "./grid-aggregate.js";
import type { GridCatalog, GridFieldSpec } from "./grid-catalog.js";
import { readCursorAt } from "./grid-cursor.js";
import { GridExactDecimal } from "./grid-decimal.js";
import { translateSorting } from "./grid-order.js";
import { translateMatch } from "./grid-predicate.js";
import { GridRefusal } from "./grid-refusal.js";
import { matchTest } from "./grid-tree.js";
import { compareSortKeys, compilePredicate, orRefuse, sortKeyOf } from "./in-memory-grid.js";

const FINGERPRINT_LENGTH = 16;

/** Where a page of one group's children stopped: the request's fingerprint, the group's path and the offset. */
const GroupPositionSchema = z.strictObject({
  query: z.string(),
  path: z.string(),
  offset: z.number().int().nonnegative(),
});

/** The text of a path, to compare paths. */
function pathText(path: readonly GridGroupKey[]): string {
  return JSON.stringify(path);
}

/** One level, checked: its field and its group order. */
interface PlannedLevel<TRow> {
  readonly spec: GridFieldSpec<TRow>;
  readonly sort: readonly GridGroupSort[];
}

/** What building the tree needs, and the budget of nodes it may still add. */
interface TreeContext<TRow> {
  readonly levels: readonly PlannedLevel<TRow>[];
  readonly measures: readonly GridMeasurePlan<TRow>[];
  /** The group filters, by the depth of the level they filter. */
  readonly having: ReadonlyMap<number, readonly GridGroupFilter[]>;
  /** The sums over every matching row, which a percentage of the grand total divides by. */
  readonly grand: ReadonlyMap<string, GridExactDecimal>;
  readonly pageSizes: readonly number[];
  /** A group's own page size, by the text of its path. */
  readonly groupPageSizes: ReadonlyMap<string, number>;
  readonly isOpen: (path: readonly GridGroupKey[]) => boolean;
  readonly startOf: (path: readonly GridGroupKey[]) => number;
  /** Whether the top level is one numbered page, for a pager: its page then leads to no cursor. */
  readonly topPaged: boolean;
  readonly cursorAt: (path: readonly GridGroupKey[], offset: number) => string;
  budget: number;
}

/**
 * The page size of the children of the group at `path`, `depth` deep: the group's own, its depth's, the last depth's,
 * or the largest page when none is given.
 */
function pageSizeAt<TRow>(context: TreeContext<TRow>, depth: number, path: readonly GridGroupKey[]): number {
  return (
    context.groupPageSizes.get(pathText(path)) ??
    context.pageSizes.at(Math.min(depth, context.pageSizes.length - 1)) ??
    GRID_MAX_GROUP_PAGE_SIZE
  );
}

/** The slice of `count` children a page takes from `start`, within the budget, and where the next page starts. */
function pageSlice<TRow>(
  context: TreeContext<TRow>,
  depth: number,
  path: readonly GridGroupKey[],
  start: number,
  count: number,
): { readonly end: number; readonly next: number | null } {
  const end = Math.min(count, start + pageSizeAt(context, depth, path), start + context.budget);
  context.budget -= Math.max(0, end - start);
  return { end, next: end < count ? end : null };
}

/** Whether a level's order reads aggregates, so every sibling's must be computed before the page is cut. */
function sortsByAggregate(sorts: readonly GridGroupSort[]): boolean {
  return sorts.some((sort: GridGroupSort): boolean => sort.by === "aggregate");
}

/** The group filters of the level at `depth`. */
function filtersAt<TRow>(context: TreeContext<TRow>, depth: number): readonly GridGroupFilter[] {
  return context.having.get(depth) ?? [];
}

/** How many decimal places a major unit of `currency` has: 2 for MYR, 0 for JPY. */
function minorDigitsOf(currency: string): number {
  const { maximumFractionDigits = 2 } = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions();
  return maximumFractionDigits;
}

/**
 * Whether a group's aggregates pass a group filter. Its aggregate is compared with the filter's value, money in major
 * units; an aggregate that is no number fails.
 */
export function passesFilter(aggregates: readonly GridComputedAggregate[], filter: GridGroupFilter): boolean {
  const aggregate = aggregates.find(
    (entry: GridComputedAggregate): boolean => entry.measure === filter.measure && entry.aggregator === filter.aggregator,
  );
  const order = aggregate?.order ?? null;
  if (aggregate === undefined || order === null) return false;
  const value = GridExactDecimal.ofWire(filter.value);
  const bound = aggregate.value.kind === "money" ? value.shifted(minorDigitsOf(aggregate.value.currency)) : value;
  const comparison = order.compare(bound);
  switch (filter.operator) {
    case "eq":
      return comparison === 0;
    case "ne":
      return comparison !== 0;
    case "gt":
      return comparison > 0;
    case "gte":
      return comparison >= 0;
    case "lt":
      return comparison < 0;
    case "lte":
      return comparison <= 0;
  }
}

/** The groups of one level, split by the level's group filters into those shown and those hidden. */
interface LevelGroups<TRow> {
  readonly shown: readonly GridSortableGroup<TRow>[];
  readonly hidden: readonly GridSortableGroup<TRow>[];
}

/**
 * The groups of `level`, `depth` deep, over `rows`, whose parent's sums are `parentSums`. Each carries its aggregates
 * when `eager` or when the level has group filters, which read them; otherwise none are computed yet.
 */
function levelGroups<TRow>(
  context: TreeContext<TRow>,
  level: PlannedLevel<TRow>,
  rows: readonly TRow[],
  depth: number,
  parentSums: ReadonlyMap<string, GridExactDecimal>,
  eager: boolean,
): LevelGroups<TRow> {
  const filters = filtersAt(context, depth);
  const bases = { grand: context.grand, parent: parentSums };
  const groups = partitionRows(rows, level.spec).map((bucket): GridSortableGroup<TRow> => ({
    bucket,
    aggregates: eager || filters.length > 0 ? aggregatesOf(bucket.rows, context.measures, bases) : [],
  }));
  const shown: GridSortableGroup<TRow>[] = [];
  const hidden: GridSortableGroup<TRow>[] = [];
  for (const group of groups) {
    (filters.every((filter: GridGroupFilter): boolean => passesFilter(group.aggregates, filter)) ? shown : hidden).push(group);
  }
  return { shown, hidden };
}

/** How many children the group whose rows are `rows` shows, `depth` being its children's: groups shown, or records. */
function shownChildCount<TRow>(context: TreeContext<TRow>, rows: readonly TRow[], depth: number): number {
  const level = context.levels.at(depth);
  if (level === undefined) return rows.length;
  const sums = filtersAt(context, depth).length > 0 ? sumsOf(rows, context.measures) : context.grand;
  return levelGroups(context, level, rows, depth, sums, false).shown.length;
}

/**
 * The groups the group filters hide, `depth` deep and below, among `rows`, and their records, over the whole tree, open
 * or not. A group inside a hidden group is not counted again.
 */
function hiddenBelow<TRow>(
  context: TreeContext<TRow>,
  rows: readonly TRow[],
  depth: number,
  parentSums: ReadonlyMap<string, GridExactDecimal>,
): GridHiddenGroups {
  const level = context.levels.at(depth);
  const deeper = [...context.having.keys()].some((filtered: number): boolean => filtered >= depth);
  if (level === undefined || !deeper) return { groups: 0, rows: 0 };
  const { shown, hidden } = levelGroups(context, level, rows, depth, parentSums, false);
  const own: GridHiddenGroups = {
    groups: hidden.length,
    rows: hidden.reduce((sum: number, { bucket }: GridSortableGroup<TRow>): number => sum + bucket.rows.length, 0),
  };
  return shown.reduce((total: GridHiddenGroups, { bucket }: GridSortableGroup<TRow>): GridHiddenGroups => {
    const inner = hiddenBelow(context, bucket.rows, depth + 1, sumsOf(bucket.rows, context.measures));
    return { groups: total.groups + inner.groups, rows: total.rows + inner.rows };
  }, own);
}

/** A page of the children of the group at `path`, whose rows are `rows` and whose sums are `sums`. */
function childrenOf<TRow>(
  context: TreeContext<TRow>,
  rows: readonly TRow[],
  depth: number,
  path: readonly GridGroupKey[],
  conditions: readonly GridFilterCondition[],
  sums: ReadonlyMap<string, GridExactDecimal>,
): GridAnalyticsChildren<TRow> {
  const start = context.startOf(path);
  const level = context.levels.at(depth);
  const cursorOf = (next: number | null): string | null =>
    next === null || (context.topPaged && path.length === 0) ? null : context.cursorAt(path, next);
  if (level === undefined) {
    const { end, next } = pageSlice(context, depth, path, start, rows.length);
    return { kind: "rows", rows: rows.slice(start, end), nextCursor: cursorOf(next) };
  }

  const eager = sortsByAggregate(level.sort) || filtersAt(context, depth).length > 0;
  const bases = { grand: context.grand, parent: sums };
  const sorted = sortGroups(levelGroups(context, level, rows, depth, sums, eager).shown, level.sort, level.spec);
  const { end, next } = pageSlice(context, depth, path, start, sorted.length);
  const page = sorted.slice(start, end).map(({ bucket, aggregates }: GridSortableGroup<TRow>): GridAnalyticsGroupRow<TRow> => {
    const own: readonly GridComputedAggregate[] = eager ? aggregates : aggregatesOf(bucket.rows, context.measures, bases);
    const groupPath = [...path, bucket.key];
    const groupConditions = [...conditions, groupCondition(level.spec, bucket.value)];
    return {
      key: bucket.key,
      path: groupPath,
      conditions: groupConditions,
      rowCount: bucket.rows.length,
      childCount: shownChildCount(context, bucket.rows, depth + 1),
      aggregates: wireAggregates(own),
      children: context.isOpen(groupPath)
        ? childrenOf(context, bucket.rows, depth + 1, groupPath, groupConditions, sumsOf(bucket.rows, context.measures))
        : null,
    };
  });
  return { kind: "groups", groups: page, nextCursor: cursorOf(next) };
}

/** The fingerprint of what a cursor belongs to: everything but the expansion, the page sizes and the cursors. */
function fingerprintOf(request: GridAnalyticsGroupsRequest): string {
  const { match, levels, measures, rowSorting, having } = request;
  return createHash("sha256")
    .update(JSON.stringify([match, levels, measures, rowSorting, having ?? []]))
    .digest("base64url")
    .slice(0, FINGERPRINT_LENGTH);
}

/**
 * A grid's grouped view of the rows (spec §5.5, §5.6): the groups of the levels asked for, their aggregates, the grand
 * total and a page of every open group's children. Fails as invalid input, by field, for a field the catalog does not
 * let the request filter, sort, group or aggregate, or a cursor that is not this request's.
 */
export function analyseGroups<TRow>(
  rows: readonly TRow[],
  catalog: GridCatalog<TRow>,
  request: GridAnalyticsGroupsRequest,
): GridAnalyticsGroupsResult<TRow> {
  const measureRequests = request.measures.map((measure: GridAnalyticsMeasure) => ({
    id: measure.id,
    field: measure.field,
    weightField: measure.weightField,
    aggregations: measure.aggregations.map((aggregator) => ({
      aggregator,
      scale: measure.scale,
      rounding: measure.rounding,
      percentOf: measure.percentOf,
    })),
  }));
  const match = translateMatch(request.match, catalog, "body.match");
  const sorting = translateSorting(request.rowSorting, catalog, "body.rowSorting");
  const levels = planLevels(request.levels, catalog, "body.levels");
  const planned = planMeasures(measureRequests, catalog, "body.measures");
  refuseUnlessValid([match, sorting, levels, planned]);
  const predicate = orRefuse(match);
  const order = orRefuse(sorting);
  const measures = orRefuse(planned);
  const specs = orRefuse(levels).map(({ level, spec }: GridLevelPlan<TRow, GridAnalyticsLevel>): PlannedLevel<TRow> => ({
    spec,
    sort: level.sort,
  }));

  const test = matchTest(rows, catalog, compilePredicate(predicate, catalog), request.match.treeMatch);
  const keyOf = sortKeyOf(order, catalog);
  const compare = compareSortKeys(order, catalog);
  const matching = rows
    .filter(test)
    .map((row: TRow) => ({ row, key: keyOf(row) }))
    .toSorted((left, right): number => compare(left.key, right.key))
    .map(({ row }): TRow => row);

  const fingerprint = fingerprintOf(request);
  const starts = new Map(
    request.cursors.map((cursor: GridGroupCursor, index: number): readonly [string, number] => {
      const text = pathText(cursor.path);
      const position = readCursorAt(GroupPositionSchema, cursor.cursor, fingerprint, `body.cursors.${String(index)}.cursor`);
      if (position.path !== text) {
        throw new GridRefusal("The cursor is not valid", {
          [`body.cursors.${String(index)}.cursor`]: ["This cursor belongs to another group"],
        });
      }
      return [text, position.offset];
    }),
  );
  const { topPage } = request;
  const except = new Set(request.expansion.except.map(pathText));
  const openByDefault = request.expansion.default === "expanded";

  const having = request.having ?? [];
  const filtersByDepth = new Map<number, GridGroupFilter[]>();
  for (const filter of having) filtersByDepth.set(filter.depth, [...(filtersByDepth.get(filter.depth) ?? []), filter]);
  const grand = sumsOf(matching, measures);

  const context: TreeContext<TRow> = {
    levels: specs,
    measures,
    having: filtersByDepth,
    grand,
    pageSizes: request.pageSizes,
    groupPageSizes: new Map(
      request.groupPageSizes.map(({ path, pageSize }): readonly [string, number] => [pathText(path), pageSize]),
    ),
    isOpen: (path: readonly GridGroupKey[]): boolean => except.has(pathText(path)) !== openByDefault,
    // A numbered page of the top level starts where the pages before it end.
    startOf: (path: readonly GridGroupKey[]): number =>
      topPage !== undefined && path.length === 0
        ? topPage.pageIndex * pageSizeAt(context, 0, path)
        : (starts.get(pathText(path)) ?? 0),
    topPaged: topPage !== undefined,
    cursorAt: (path: readonly GridGroupKey[], offset: number): string =>
      encodeCursor({ query: fingerprint, path: pathText(path), offset }),
    budget: GRID_MAX_ANALYTICS_NODES,
  };
  const bases = { grand, parent: grand };

  return {
    kind: "groups",
    rowCount: matching.length,
    childCount: shownChildCount(context, matching, 0),
    total: request.grandTotal ? { aggregates: wireAggregates(aggregatesOf(matching, measures, bases)) } : null,
    idField: catalog.idField.name,
    ...(having.length === 0 ? {} : { hidden: hiddenBelow(context, matching, 0, grand) }),
    children: childrenOf(context, matching, 0, [], [], grand),
  };
}
