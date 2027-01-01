// The grouped view's read model (#51, round 2): the group tree a grid draws, whoever computed it. A server answers a
// `GridAnalyticsGroupsResult` through the `GridAnalyticsPort`, read here into the tree with its aggregates in the
// grid's exact values; a table whose rows are all in memory maps the domain's `groupRows` result into the same tree.
// One tree, one list of lines, one renderer.
//
// A group carries its id (from its path, as `groupPathId` makes it), the filter conditions that match its rows, its
// counts and, when open, one page of its children. The lines list the open groups depth first, with a "show more"
// line where a page ends before its children do.

import type {
  AggregateEntryWire,
  GridAnalyticsChildren,
  GridAnalyticsGroupRow,
  GridAnalyticsGroupsResult,
} from "@repo/contracts";
import type { GridFilterCondition, GridHiddenGroups } from "@repo/contracts";

import { itemAt } from "../../list/item-at";
import { fromWireAggregateValue, type ServerAggregateEntry } from "../aggregation/server";
import { groupPathId, type GroupKey } from "../grouping/group-key";
import type { CurrencyMinorUnitLookup } from "../money/currency";

/** One page of a parent's children: groups of the next level, or records; `more` when the page ends before they do. */
export type AnalyticsChildren<TRow> =
  | { readonly kind: "groups"; readonly groups: readonly AnalyticsGroup<TRow>[]; readonly more: boolean }
  | { readonly kind: "rows"; readonly rows: readonly TRow[]; readonly more: boolean };

/** One group of the tree. */
export interface AnalyticsGroup<TRow> {
  /** The id of its path (`groupPathId`), which the expansion and the selection name it by. */
  readonly id: string;
  /** The field its level groups by. */
  readonly field: string;
  readonly key: GroupKey;
  readonly path: readonly GroupKey[];
  /** 0 for the outermost level. */
  readonly depth: number;
  /** Its matching records. */
  readonly rowCount: number;
  /** Its children: groups of the next level, or records at the deepest. */
  readonly childCount: number;
  /** The conditions that match exactly its records, one per level of its path. */
  readonly conditions: readonly GridFilterCondition[];
  readonly aggregates: readonly ServerAggregateEntry[];
  /** A page of its children when it is open; `null` when it is closed. */
  readonly children: AnalyticsChildren<TRow> | null;
}

/** The whole tree: the counts, the grand total, the field that names a record, and the top level's first page. */
export interface AnalyticsTree<TRow> {
  readonly rowCount: number;
  readonly childCount: number;
  readonly total: { readonly rowCount: number; readonly aggregates: readonly ServerAggregateEntry[] } | null;
  readonly idField: string;
  /** The groups the group filters left out, over the whole tree, and their records: none without group filters. */
  readonly hidden: GridHiddenGroups;
  readonly children: AnalyticsChildren<TRow>;
}

/** What no group filter hides. */
const NOTHING_HIDDEN: GridHiddenGroups = { groups: 0, rows: 0 };

/** The path of the top level, whose children are the outermost groups (or every record with no level). */
export const ROOT_GROUP_PATH: readonly GroupKey[] = [];

/** The wire's aggregates in the grid's exact values. */
function readAggregates(entries: readonly AggregateEntryWire[], lookup: CurrencyMinorUnitLookup): ServerAggregateEntry[] {
  return entries.map((entry: AggregateEntryWire): ServerAggregateEntry => ({
    measure: entry.measure,
    aggregator: entry.aggregator,
    value: fromWireAggregateValue(entry.value, lookup),
  }));
}

/** What reading needs at every depth. */
interface ReadContext {
  readonly fields: readonly string[];
  readonly lookup: CurrencyMinorUnitLookup;
}

/** A page of children, read, `depth` deep. The contract bounds the depth, so the recursion is bounded too. */
function readChildren<TRow>(children: GridAnalyticsChildren<TRow>, depth: number, context: ReadContext): AnalyticsChildren<TRow> {
  const more = children.nextCursor !== null;
  if (children.kind === "rows") return { kind: "rows", rows: children.rows, more };
  return {
    kind: "groups",
    more,
    groups: children.groups.map((group: GridAnalyticsGroupRow<TRow>): AnalyticsGroup<TRow> => ({
      id: groupPathId(group.path),
      field: itemAt(context.fields, depth, ""),
      key: group.key,
      path: group.path,
      depth,
      rowCount: group.rowCount,
      childCount: group.childCount,
      conditions: group.conditions,
      aggregates: readAggregates(group.aggregates, context.lookup),
      children: group.children === null ? null : readChildren(group.children, depth + 1, context),
    })),
  };
}

/** A server's answer as the tree; `fields` are the request's level fields, outermost first. */
export function readAnalyticsTree<TRow>(
  result: GridAnalyticsGroupsResult<TRow>,
  fields: readonly string[],
  lookup: CurrencyMinorUnitLookup,
): AnalyticsTree<TRow> {
  const context: ReadContext = { fields, lookup };
  return {
    rowCount: result.rowCount,
    childCount: result.childCount,
    total:
      result.total === null ? null : { rowCount: result.rowCount, aggregates: readAggregates(result.total.aggregates, lookup) },
    idField: result.idField,
    hidden: result.hidden ?? NOTHING_HIDDEN,
    children: readChildren(result.children, 0, context),
  };
}

/** One line of the grouped view. */
export type AnalyticsLine<TRow> =
  | { readonly kind: "group"; readonly group: AnalyticsGroup<TRow>; readonly expanded: boolean }
  /** A record, `depth` levels in, in the group at `path` (the top level's `[]` with no level). */
  | {
      readonly kind: "row";
      readonly row: TRow;
      readonly depth: number;
      readonly path: readonly GroupKey[];
      readonly groupId: string;
    }
  | { readonly kind: "subtotal"; readonly group: AnalyticsGroup<TRow> }
  /** Where a page of the children of the group at `path` ends before they do: `shown` of `total`. */
  | {
      readonly kind: "more";
      readonly path: readonly GroupKey[];
      readonly groupId: string;
      readonly depth: number;
      readonly shown: number;
      readonly total: number;
    };

/** How the lines are listed. */
export interface AnalyticsLineOptions {
  /** Whether an open group ends with a subtotal line. */
  readonly subtotals: boolean;
}

/** The parent of a page of children. */
interface ParentOf {
  readonly path: readonly GroupKey[];
  readonly id: string;
  readonly depth: number;
  readonly childCount: number;
}

/** The lines of one page of children and of every open group in it, depth first. */
function childLines<TRow>(
  children: AnalyticsChildren<TRow>,
  parent: ParentOf,
  options: AnalyticsLineOptions,
): AnalyticsLine<TRow>[] {
  const lines: AnalyticsLine<TRow>[] =
    children.kind === "rows"
      ? children.rows.map((row: TRow): AnalyticsLine<TRow> => ({
          kind: "row",
          row,
          depth: parent.depth,
          path: parent.path,
          groupId: parent.id,
        }))
      : children.groups.flatMap((group: AnalyticsGroup<TRow>): AnalyticsLine<TRow>[] => {
          const header: AnalyticsLine<TRow> = { kind: "group", group, expanded: group.children !== null };
          if (group.children === null) return [header];
          const body = childLines(
            group.children,
            { path: group.path, id: group.id, depth: group.depth + 1, childCount: group.childCount },
            options,
          );
          return options.subtotals ? [header, ...body, { kind: "subtotal", group }] : [header, ...body];
        });
  const shown = children.kind === "rows" ? children.rows.length : children.groups.length;
  return children.more
    ? [...lines, { kind: "more", path: parent.path, groupId: parent.id, depth: parent.depth, shown, total: parent.childCount }]
    : lines;
}

/** The lines to draw, in order: each open group's header, its children, and where a page ends, "show more". */
export function analyticsLines<TRow>(tree: AnalyticsTree<TRow>, options: AnalyticsLineOptions): AnalyticsLine<TRow>[] {
  return childLines(
    tree.children,
    { path: ROOT_GROUP_PATH, id: groupPathId(ROOT_GROUP_PATH), depth: 0, childCount: tree.childCount },
    options,
  );
}

/** The groups of the top level, or none when the tree has no level. */
export function topAnalyticsGroups<TRow>(tree: AnalyticsTree<TRow>): readonly AnalyticsGroup<TRow>[] {
  return tree.children.kind === "groups" ? tree.children.groups : [];
}
