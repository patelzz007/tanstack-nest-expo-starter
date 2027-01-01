// The grouped view's tree from rows in memory (#51, round 2): the domain's `groupRows` result, mapped into the same
// `AnalyticsTree` a server's answer is read into, so one renderer draws both. This is the in-browser implementation of
// the grouping semantics, for a table whose consumer hands it every row; a table over a server asks the server, which
// implements the same semantics (`apps/api/src/platform/grid/`). Each group's conditions come from its key and one of
// its rows, so a group can be selected by query here too. The order of sibling groups is the level's sorts, applied
// after grouping; a level with none keeps the domain's order.

import type { GridFilterCondition, GridGroupSort } from "@repo/contracts";

import { itemAt } from "../../list/item-at";
import { aggregateValueAsDecimal, type AggregateEntry } from "../aggregation/aggregate-value";
import type { ServerAggregateEntry } from "../aggregation/server";
import { compareGroupKeys, groupPathId, type GroupKey } from "../grouping/group-key";
import type { GroupingResult, GroupMember, GroupNode } from "../grouping/group-rows";
import type { AnalyticsChildren, AnalyticsGroup, AnalyticsTree } from "./analytics-tree";

/** How the rows in memory become a tree. */
export interface LocalAnalyticsOptions<TRow> {
  /** How many levels the rows are grouped by. */
  readonly levels: number;
  /** Whether the group `id` is open. */
  readonly isExpanded: (id: string) => boolean;
  /** The condition that matches a group's records at its level, from its key and one of its records. */
  readonly conditionOf: (field: string, key: GroupKey, row: TRow | undefined) => GridFilterCondition;
  /** The field that names a record. */
  readonly idField: string;
  /** The order of each level's groups, outermost first; an empty list keeps the domain's order. */
  readonly sorts: readonly (readonly GridGroupSort[])[];
  readonly grandTotal: boolean;
}

/** The domain's aggregates without the sample statistics, which a server's never carry. */
function entriesOf(aggregates: readonly AggregateEntry[]): ServerAggregateEntry[] {
  return aggregates.map(({ measure, aggregator, value }: AggregateEntry): ServerAggregateEntry => ({
    measure,
    aggregator,
    value,
  }));
}

/** Orders two numbers, or `null`s, which go first or last whichever the direction. */
function compareNumbers(left: number | null, right: number | null, direction: "asc" | "desc", nulls: "first" | "last"): number {
  if (left === null || right === null) {
    if (left === right) return 0;
    return (left === null) === (nulls === "first") ? -1 : 1;
  }
  return direction === "asc" ? left - right : right - left;
}

/** The aggregate a sort reads from a group, as a number, or `null` when it holds none. */
function aggregateNumber<TRow>(group: AnalyticsGroup<TRow>, measure: string, aggregator: string): number | null {
  const entry = group.aggregates.find(
    (candidate: ServerAggregateEntry): boolean => candidate.measure === measure && candidate.aggregator === aggregator,
  );
  const decimal = entry === undefined ? null : aggregateValueAsDecimal(entry.value);
  return decimal === null ? null : Number(decimal.toString());
}

/** The comparison of two groups by one sort. */
function compareBy<TRow>(left: AnalyticsGroup<TRow>, right: AnalyticsGroup<TRow>, sort: GridGroupSort): number {
  switch (sort.by) {
    case "key":
      return compareGroupKeys(left.key, right.key, { direction: sort.direction, nulls: sort.nulls });
    case "rowCount":
      return compareNumbers(left.rowCount, right.rowCount, sort.direction, "last");
    case "aggregate":
      return compareNumbers(
        aggregateNumber(left, sort.measure, sort.aggregator),
        aggregateNumber(right, sort.measure, sort.aggregator),
        sort.direction,
        sort.nulls,
      );
  }
}

/** Siblings in the order of `sorts`, the earlier sort first; ties keep their order. */
export function sortAnalyticsGroups<TRow>(
  groups: readonly AnalyticsGroup<TRow>[],
  sorts: readonly GridGroupSort[],
): AnalyticsGroup<TRow>[] {
  const sorted = [...groups];
  sorted.sort((left: AnalyticsGroup<TRow>, right: AnalyticsGroup<TRow>): number =>
    sorts.reduce((order: number, sort: GridGroupSort): number => (order === 0 ? compareBy(left, right, sort) : order), 0),
  );
  return sorted;
}

/** The rows of a group's members. */
function rowsOf<TRow>(node: GroupNode<TRow>): TRow[] {
  return node.members.map((member: GroupMember<TRow>): TRow => member.row);
}

/** One level's groups, `depth` deep, as the tree's, with the conditions of the path above them. */
function mapGroups<TRow>(
  nodes: readonly GroupNode<TRow>[],
  depth: number,
  above: readonly GridFilterCondition[],
  options: LocalAnalyticsOptions<TRow>,
): AnalyticsChildren<TRow> {
  const groups = nodes.map((node: GroupNode<TRow>): AnalyticsGroup<TRow> => {
    const conditions = [...above, options.conditionOf(node.field, node.key, node.members.at(0)?.row)];
    const deepest = depth >= options.levels - 1;
    const id = groupPathId(node.path);
    let children: AnalyticsChildren<TRow> | null = null;
    if (options.isExpanded(id)) {
      children = deepest
        ? { kind: "rows", rows: rowsOf(node), more: false }
        : mapGroups(node.children, depth + 1, conditions, options);
    }
    return {
      id,
      field: node.field,
      key: node.key,
      path: node.path,
      depth,
      rowCount: node.rowCount,
      childCount: deepest ? node.rowCount : node.children.length,
      conditions,
      aggregates: entriesOf(node.aggregates),
      children,
    };
  });
  return { kind: "groups", groups: sortAnalyticsGroups(groups, itemAt(options.sorts, depth, [])), more: false };
}

/** The tree of rows grouped in memory. With no level, its top level holds every row, in the order given. */
export function localAnalyticsTree<TRow>(
  result: GroupingResult<TRow>,
  rows: readonly TRow[],
  options: LocalAnalyticsOptions<TRow>,
): AnalyticsTree<TRow> {
  const grouped = options.levels > 0;
  return {
    rowCount: result.total.rowCount,
    childCount: grouped ? result.groups.length : rows.length,
    total: options.grandTotal ? { rowCount: result.total.rowCount, aggregates: entriesOf(result.total.aggregates) } : null,
    idField: options.idField,
    children: grouped ? mapGroups(result.groups, 0, [], options) : { kind: "rows", rows, more: false },
  };
}
