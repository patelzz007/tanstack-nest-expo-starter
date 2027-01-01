// A grid's grouped view, computed on the server (#51): the request's matching rows, grouped level by level, with each
// group's key, conditions, counts and aggregates, and a page of the children of every open group. The rows are filtered
// and ordered as a page of the grid is (`in-memory-grid.ts`), and the records of a deepest group keep that order. It
// runs on rows held in memory, in place of a database (ADR-0016).
//
// Bounded (SECURITY.md): one answer holds at most `GRID_MAX_ANALYTICS_NODES` group rows and records. A page that
// would pass the bound stops short, with a cursor where it stopped, so the grid offers the rest as "Show more" instead
// of the server doing unbounded work. A cursor is an offset into its group's children, bound to the request's
// fingerprint and the group's path, so it is never read with another request or group.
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
  type GridGroupKey,
  type GridGroupSort,
} from "@repo/contracts";
import { z } from "zod";

import { ApiException } from "../errors/api-exception.js";
import { encodeCursor } from "../pagination/cursor.js";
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
  wireAggregates,
} from "./grid-aggregate.js";
import type { GridCatalog, GridFieldSpec } from "./grid-catalog.js";
import { readCursorAt } from "./grid-cursor.js";
import { translateSorting } from "./grid-order.js";
import { translateMatch } from "./grid-predicate.js";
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
  readonly pageSizes: readonly number[];
  /** A group's own page size, by the text of its path. */
  readonly groupPageSizes: ReadonlyMap<string, number>;
  readonly isOpen: (path: readonly GridGroupKey[]) => boolean;
  readonly startOf: (path: readonly GridGroupKey[]) => number;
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

/** A page of the children of the group at `path`, whose rows are `rows`. */
function childrenOf<TRow>(
  context: TreeContext<TRow>,
  rows: readonly TRow[],
  depth: number,
  path: readonly GridGroupKey[],
  conditions: readonly GridFilterCondition[],
): GridAnalyticsChildren<TRow> {
  const start = context.startOf(path);
  const level = context.levels.at(depth);
  if (level === undefined) {
    const { end, next } = pageSlice(context, depth, path, start, rows.length);
    return { kind: "rows", rows: rows.slice(start, end), nextCursor: next === null ? null : context.cursorAt(path, next) };
  }

  const eager = sortsByAggregate(level.sort);
  const groups = partitionRows(rows, level.spec).map((bucket): GridSortableGroup<TRow> => ({
    bucket,
    aggregates: eager ? aggregatesOf(bucket.rows, context.measures) : [],
  }));
  const sorted = sortGroups(groups, level.sort, level.spec);
  const { end, next } = pageSlice(context, depth, path, start, sorted.length);
  const page = sorted.slice(start, end).map(({ bucket, aggregates }: GridSortableGroup<TRow>): GridAnalyticsGroupRow<TRow> => {
    const own: readonly GridComputedAggregate[] = eager ? aggregates : aggregatesOf(bucket.rows, context.measures);
    const groupPath = [...path, bucket.key];
    const groupConditions = [...conditions, groupCondition(level.spec, bucket.value)];
    const below = context.levels.at(depth + 1);
    return {
      key: bucket.key,
      path: groupPath,
      conditions: groupConditions,
      rowCount: bucket.rows.length,
      childCount: below === undefined ? bucket.rows.length : partitionRows(bucket.rows, below.spec).length,
      aggregates: wireAggregates(own),
      children: context.isOpen(groupPath) ? childrenOf(context, bucket.rows, depth + 1, groupPath, groupConditions) : null,
    };
  });
  return { kind: "groups", groups: page, nextCursor: next === null ? null : context.cursorAt(path, next) };
}

/** The fingerprint of what a cursor belongs to: everything but the expansion, the page sizes and the cursors. */
function fingerprintOf(request: GridAnalyticsGroupsRequest): string {
  const { match, levels, measures, rowSorting } = request;
  return createHash("sha256")
    .update(JSON.stringify([match, levels, measures, rowSorting]))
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
    aggregations: measure.aggregations.map((aggregator) => ({
      aggregator,
      scale: measure.scale,
      rounding: measure.rounding,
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

  const test = compilePredicate(predicate, catalog);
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
        throw new ApiException("VALIDATION_FAILED", "The cursor is not valid", {
          [`body.cursors.${String(index)}.cursor`]: ["This cursor belongs to another group"],
        });
      }
      return [text, position.offset];
    }),
  );
  const except = new Set(request.expansion.except.map(pathText));
  const openByDefault = request.expansion.default === "expanded";

  const context: TreeContext<TRow> = {
    levels: specs,
    measures,
    pageSizes: request.pageSizes,
    groupPageSizes: new Map(
      request.groupPageSizes.map(({ path, pageSize }): readonly [string, number] => [pathText(path), pageSize]),
    ),
    isOpen: (path: readonly GridGroupKey[]): boolean => except.has(pathText(path)) !== openByDefault,
    startOf: (path: readonly GridGroupKey[]): number => starts.get(pathText(path)) ?? 0,
    cursorAt: (path: readonly GridGroupKey[], offset: number): string =>
      encodeCursor({ query: fingerprint, path: pathText(path), offset }),
    budget: GRID_MAX_ANALYTICS_NODES,
  };
  const top = specs.at(0)?.spec;

  return {
    kind: "groups",
    rowCount: matching.length,
    childCount: top === undefined ? matching.length : partitionRows(matching, top).length,
    total: request.grandTotal ? { aggregates: wireAggregates(aggregatesOf(matching, measures)) } : null,
    idField: catalog.idField.name,
    children: childrenOf(context, matching, 0, [], []),
  };
}
