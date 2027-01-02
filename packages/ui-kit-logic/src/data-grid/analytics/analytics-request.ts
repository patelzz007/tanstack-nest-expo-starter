// What a grouped view asks a server for (#51, round 2), from the grid's state: the match (filter and search), the
// levels with the order of their groups, the measures, the order of the records, the grand total, which groups are
// open, and how many children each group shows.
//
// The order comes from the grid's one `sorting` slice, the one the plain table sorts by, so it is in the address and
// in saved views the same way. At each level an entry on the level's own field orders its groups by key, and an entry
// on a measure's column orders them by that measure's first aggregate; other entries order the records only. A level
// that no entry reaches keeps its own order. The records of every group are in the whole sorting's order.

import {
  GRID_MAX_ANALYTICS_LEVELS,
  GRID_MAX_EXPANDED_GROUPS,
  GRID_MAX_GROUP_CURSORS,
  GRID_MAX_GROUP_PAGE_SIZE,
  GRID_MAX_TOP_PAGE_INDEX,
  GRID_MAX_GROUP_SORTS,
  GridAnalyticsAggregatorSchema,
  type GridAnalyticsGroupsRequest,
  type GridAnalyticsMeasure,
  type GridGroupFilter,
  type GridGroupPageSize,
  type GridGroupSort,
  type GridMatch,
  type GridSort,
} from "@repo/contracts";
import { z } from "zod";

import type { GroupExpansion } from "../grouping/group-expansion";
import { EMPTY_GROUP_KEY, NULL_GROUP_KEY, type GroupKey } from "../grouping/group-key";

/** One level of the view: its field and the order of its groups when no sorting entry reaches it. */
export interface AnalyticsLevelInput {
  readonly field: string;
  readonly sort: readonly GridGroupSort[];
}

/** What a level's order needs of a measure: its id, the field of its column, and its aggregators in order. */
export interface AnalyticsSortMeasure {
  readonly id: string;
  readonly field: string;
  readonly aggregations: readonly string[];
}

/** Everything the request is made of. */
export interface AnalyticsRequestInput {
  readonly match: GridMatch;
  readonly levels: readonly AnalyticsLevelInput[];
  readonly measures: readonly GridAnalyticsMeasure[];
  /** The grid's sorting, in order. */
  readonly sorting: readonly GridSort[];
  readonly grandTotal: boolean;
  /** Which groups are open, by id. */
  readonly expansion: GroupExpansion;
  /** How many children a group shows at first. */
  readonly pageSize: number;
  /** How many children a group shows after "show more", by the group's id; the top level's is `[]`. */
  readonly shown: ReadonlyMap<string, number>;
  /** The group filters, sent as they are; a filter on a level past the last is left out. */
  readonly having: readonly GridGroupFilter[];
  /**
   * The numbered page of the top level a pager shows, with its size: the top level then pages by number, not by "show
   * more". Left out, the top level shows `pageSize` children and more on "show more".
   */
  readonly topPage?: { readonly pageIndex: number; readonly pageSize: number };
}

const TokensSchema = z.array(z.string()).max(GRID_MAX_ANALYTICS_LEVELS);

/** The key of one token of a group id: `n` (null), `e` (empty) or `v` followed by the value. */
function keyOfToken(token: string): GroupKey | null {
  if (token === "n") return NULL_GROUP_KEY;
  if (token === "e") return EMPTY_GROUP_KEY;
  return token.startsWith("v") ? { kind: "value", value: token.slice(1) } : null;
}

/** The path of a group id (`groupPathId`'s inverse), or `null` when the text is not one. */
export function groupPathOfId(id: string): GroupKey[] | null {
  let parsed: z.ZodSafeParseResult<string[]>;
  try {
    parsed = TokensSchema.safeParse(JSON.parse(id));
  } catch {
    return null;
  }
  if (!parsed.success) return null;
  const keys = parsed.data.map(keyOfToken);
  return keys.every((key: GroupKey | null): key is GroupKey => key !== null) ? keys : null;
}

/** What a group order compares: the key, the row count, or one aggregate. */
function sortTarget(sort: GridGroupSort): string {
  return sort.by === "aggregate" ? `aggregate:${sort.measure}:${sort.aggregator}` : sort.by;
}

/**
 * The order of one level's groups: its own order first, then the sorting entries that reach it (its column, by key;
 * a measure's column, by that measure's first aggregate) and compare something else. A level with no order of its own
 * follows the sorting, so a header orders the groups; one the owner or the person ordered keeps that order, and the
 * header only breaks its ties (and orders the records inside the groups).
 */
export function levelGroupSorts(
  level: AnalyticsLevelInput,
  sorting: readonly GridSort[],
  measures: readonly AnalyticsSortMeasure[],
): GridGroupSort[] {
  const reached = sorting.flatMap((sort: GridSort): GridGroupSort[] => {
    if (sort.field === level.field) return [{ by: "key", direction: sort.direction, nulls: sort.nulls }];
    const measure = measures.find((candidate: AnalyticsSortMeasure): boolean => candidate.field === sort.field);
    // A server computes its own aggregators only; a measure whose first is another orders no groups.
    const aggregator = GridAnalyticsAggregatorSchema.safeParse(measure?.aggregations.at(0));
    return measure === undefined || !aggregator.success
      ? []
      : [{ by: "aggregate", measure: measure.id, aggregator: aggregator.data, direction: sort.direction, nulls: sort.nulls }];
  });
  const own = new Set(level.sort.map(sortTarget));
  const after = reached.filter((sort: GridGroupSort): boolean => !own.has(sortTarget(sort)));
  return [...level.sort, ...after].slice(0, GRID_MAX_GROUP_SORTS);
}

/** The paths of the open-or-closed exceptions, the newest ones when there are more than a request carries. */
function expansionPaths(ids: readonly string[]): GroupKey[][] {
  return ids
    .flatMap((id: string): GroupKey[][] => {
      const path = groupPathOfId(id);
      return path === null || path.length === 0 ? [] : [path];
    })
    .slice(-GRID_MAX_EXPANDED_GROUPS);
}

/** Each group's own page size after "show more", the newest ones when there are more than a request carries. */
function groupPageSizes(shown: ReadonlyMap<string, number>): GridGroupPageSize[] {
  return [...shown]
    .flatMap(([id, size]: readonly [string, number]): GridGroupPageSize[] => {
      const path = groupPathOfId(id);
      return path === null ? [] : [{ path, pageSize: Math.max(1, Math.min(Math.trunc(size), GRID_MAX_GROUP_PAGE_SIZE)) }];
    })
    .slice(-GRID_MAX_GROUP_CURSORS);
}

/** A page size a request carries: a whole number from 1 to the largest page. */
function pageSizeOf(size: number): number {
  return Math.max(1, Math.min(Math.trunc(size), GRID_MAX_GROUP_PAGE_SIZE));
}

/** The request of a grouped view. */
export function analyticsGroupsRequest(input: AnalyticsRequestInput): GridAnalyticsGroupsRequest {
  const levels = input.levels.slice(0, GRID_MAX_ANALYTICS_LEVELS);
  const having = input.having.filter((filter: GridGroupFilter): boolean => filter.depth < levels.length);
  const { topPage } = input;
  const own = groupPageSizes(input.shown);
  return {
    kind: "groups",
    match: input.match,
    levels: levels.map((level: AnalyticsLevelInput) => ({
      field: level.field,
      sort: levelGroupSorts(level, input.sorting, input.measures),
    })),
    measures: [...input.measures],
    rowSorting: [...input.sorting],
    grandTotal: input.grandTotal,
    expansion: { default: input.expansion.default, except: expansionPaths(input.expansion.except) },
    pageSizes: topPage === undefined ? [pageSizeOf(input.pageSize)] : [pageSizeOf(topPage.pageSize), pageSizeOf(input.pageSize)],
    // A numbered page keeps its size: a "show more" of the top level does not change it.
    groupPageSizes: topPage === undefined ? own : own.filter((size: GridGroupPageSize): boolean => size.path.length > 0),
    cursors: [],
    ...(topPage === undefined
      ? {}
      : { topPage: { pageIndex: Math.max(0, Math.min(Math.trunc(topPage.pageIndex), GRID_MAX_TOP_PAGE_INDEX)) } }),
    ...(having.length === 0 ? {} : { having }),
  };
}

/** The page sizes after "show more" on the group `id`, which shows `shown` children now: one page more. */
export function showMoreOf(
  shown: ReadonlyMap<string, number>,
  id: string,
  current: number,
  pageSize: number,
): ReadonlyMap<string, number> {
  const next = new Map(shown);
  next.delete(id);
  next.set(id, Math.min(current + pageSize, GRID_MAX_GROUP_PAGE_SIZE));
  return next;
}
