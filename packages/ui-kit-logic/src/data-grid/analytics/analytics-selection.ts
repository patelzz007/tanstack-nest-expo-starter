// Selection in a grouped view (#51, round 2, answer 56). A person ticks records, whole groups, or everything; a group's
// tick means every record the group matches on the server, loaded or not, open or closed. So the selection is a set of
// decisions, not of loaded rows: a group picked or taken back out, a record picked or taken back out. The nearest
// decision above a group or record says whether it is in. A new decision clears the ones below it, and one that says
// what its context already says is not kept, so decisions alternate down a path, and the count is exact: each picked
// group adds its records, each group taken out removes its own, and each record adds or removes one.
//
// A bulk action names the records by query: the grid's filter AND (any picked group's conditions, without the groups
// taken out of it) OR the picked record ids; the records taken out go by id. Picked records alone go by id. The
// selection belongs to one query and one grouping (its key); a new filter, search or grouping ends it, as it does the
// plain table's.

import {
  GRID_MAX_SET_VALUES,
  type GridFilterCondition,
  type GridFilterGroup,
  GridFilterGroupSchema,
  type GridFilterNode,
  type GridMatch,
} from "@repo/contracts";

import { groupKeyToken, groupPathId, type GroupKey } from "../grouping/group-key";
import { gridQueryKey } from "../query/grid-query-key";
import type { GridAllMatchingTarget, GridRecordTarget } from "../records/grid-record-commands";
import { gridErr, gridOk, type GridResult } from "../types/grid-result";

/** A group as the selection needs it: its path, the conditions that match its records and how many there are. */
export interface AnalyticsSelectionGroup {
  readonly path: readonly GroupKey[];
  readonly conditions: readonly GridFilterCondition[];
  readonly rowCount: number;
}

/** A group picked (`selected`) or taken back out. */
interface GroupDecision {
  readonly group: AnalyticsSelectionGroup;
  readonly selected: boolean;
}

/** A record picked or taken back out, with the path of the group it is in. */
interface RowDecision {
  readonly path: readonly GroupKey[];
  readonly selected: boolean;
}

/** The selection of a grouped view: its key, and the decisions by group id and by record id. */
export interface AnalyticsSelection {
  /** The query and grouping the selection belongs to; see `analyticsSelectionKey`. */
  readonly key: string;
  readonly groups: ReadonlyMap<string, GroupDecision>;
  readonly rows: ReadonlyMap<string, RowDecision>;
}

/** How a checkbox shows a group: every record in, none, or some. */
export type AnalyticsCheck = "checked" | "unchecked" | "mixed";

/** Why a selection cannot be acted on by query. */
export interface AnalyticsSelectionError {
  readonly code: "too-complex";
  readonly message: string;
}

/** The key of a selection: the query's identity (its filter and search) and the fields it is grouped by. */
export function analyticsSelectionKey(match: GridMatch, fields: readonly string[]): string {
  return `${gridQueryKey(match)}|levels:${JSON.stringify(fields)}`;
}

/** Nothing selected, for `key`. */
export function emptyAnalyticsSelection(key: string): AnalyticsSelection {
  return { key, groups: new Map(), rows: new Map() };
}

/** The tokens of a path, to compare paths. */
function tokensOf(path: readonly GroupKey[]): string[] {
  return path.map(groupKeyToken);
}

/** Whether `inner` is `outer` or under it. */
function isWithin(inner: readonly GroupKey[], outer: readonly GroupKey[]): boolean {
  if (outer.length > inner.length) return false;
  const innerTokens = tokensOf(inner);
  return tokensOf(outer).every((token: string, index: number): boolean => innerTokens.at(index) === token);
}

/** What the nearest group decision at or above `path` says; nothing is selected by default. */
function coveredBy(selection: AnalyticsSelection, path: readonly GroupKey[]): boolean {
  let nearest: GroupDecision | null = null;
  for (const decision of selection.groups.values()) {
    if (isWithin(path, decision.group.path) && (nearest === null || decision.group.path.length > nearest.group.path.length)) {
      nearest = decision;
    }
  }
  return nearest?.selected ?? false;
}

/** Whether any decision sits under the group at `path` (a record in it counts). */
function hasDecisionsUnder(selection: AnalyticsSelection, path: readonly GroupKey[]): boolean {
  for (const decision of selection.groups.values()) {
    if (decision.group.path.length > path.length && isWithin(decision.group.path, path)) return true;
  }
  for (const decision of selection.rows.values()) {
    if (isWithin(decision.path, path)) return true;
  }
  return false;
}

/** How the group at `path` shows: mixed while a decision under it differs, else as its nearest decision says. */
export function analyticsGroupCheck(selection: AnalyticsSelection, path: readonly GroupKey[]): AnalyticsCheck {
  if (hasDecisionsUnder(selection, path)) return "mixed";
  return coveredBy(selection, path) ? "checked" : "unchecked";
}

/** Whether a record is selected; `path` is the path of its group. */
export function isAnalyticsRowSelected(selection: AnalyticsSelection, rowId: string, path: readonly GroupKey[]): boolean {
  return selection.rows.get(rowId)?.selected ?? coveredBy(selection, path);
}

/** The selection with every decision at or under `path` removed. */
function withoutUnder(selection: AnalyticsSelection, path: readonly GroupKey[]): AnalyticsSelection {
  const groups = new Map(selection.groups);
  for (const [id, decision] of selection.groups) if (isWithin(decision.group.path, path)) groups.delete(id);
  const rows = new Map(selection.rows);
  for (const [id, decision] of selection.rows) if (isWithin(decision.path, path)) rows.delete(id);
  return { key: selection.key, groups, rows };
}

/**
 * The selection after ticking a group: a checked group is taken out, a group that is unchecked or mixed is picked
 * whole. The top level's group (path `[]`, every record) is "select all".
 */
export function toggleAnalyticsGroup(selection: AnalyticsSelection, group: AnalyticsSelectionGroup): AnalyticsSelection {
  const selected = analyticsGroupCheck(selection, group.path) !== "checked";
  const cleared = withoutUnder(selection, group.path);
  if (coveredBy(cleared, group.path) === selected) return cleared;
  const groups = new Map(cleared.groups);
  groups.set(groupPathId(group.path), { group, selected });
  return { ...cleared, groups };
}

/** The selection after ticking one record, in the group at `path`. */
export function toggleAnalyticsRow(selection: AnalyticsSelection, rowId: string, path: readonly GroupKey[]): AnalyticsSelection {
  const selected = !isAnalyticsRowSelected(selection, rowId, path);
  const rows = new Map(selection.rows);
  rows.delete(rowId);
  if (coveredBy(selection, path) !== selected) rows.set(rowId, { path, selected });
  return { ...selection, rows };
}

/** How many records are selected: exact, since decisions alternate down every path. */
export function analyticsSelectionCount(selection: AnalyticsSelection): number {
  let count = 0;
  for (const { group, selected } of selection.groups.values()) count += selected ? group.rowCount : -group.rowCount;
  for (const { selected } of selection.rows.values()) count += selected ? 1 : -1;
  return Math.max(0, count);
}

/**
 * The opposite of one of a group's conditions: an equality's inequality (which also matches empty values), emptiness's
 * non-emptiness. A group's conditions are only these; any other has no opposite here, and gives `null`.
 */
function negation(condition: GridFilterCondition): GridFilterCondition | null {
  if (condition.operator === "eq") return { ...condition, operator: "neq" };
  if (condition.operator === "isEmpty") return { ...condition, operator: "isNotEmpty" };
  return null;
}

/** One node for conditions joined by `combinator`, or the single condition alone. */
function joined(combinator: "and" | "or", nodes: readonly GridFilterNode[]): GridFilterNode | null {
  const only = nodes.length === 1 ? nodes.at(0) : undefined;
  if (only !== undefined) return only;
  return nodes.length === 0 ? null : { kind: "group", combinator, children: nodes };
}

/** The ids of the records decided `selected`. */
function rowIdsDecided(selection: AnalyticsSelection, selected: boolean): string[] {
  return [...selection.rows].flatMap(([id, decision]: readonly [string, RowDecision]): string[] =>
    decision.selected === selected ? [id] : [],
  );
}

/** What one picked group adds: everything, its conditions as a node, or nothing a query can say. */
type PickedTerm =
  | { readonly kind: "everything" }
  | { readonly kind: "node"; readonly node: GridFilterNode }
  | { readonly kind: "unsayable" };

/** The term of one picked group: its conditions, without the groups taken out under it. */
function pickedTerm(selection: AnalyticsSelection, picked: GroupDecision): PickedTerm {
  const { path } = picked.group;
  const outs = [...selection.groups.values()].filter(
    (decision: GroupDecision): boolean =>
      !decision.selected && decision.group.path.length > path.length && isWithin(decision.group.path, path),
  );
  const negations = outs.map((out: GroupDecision): (GridFilterCondition | null)[] =>
    out.group.conditions.slice(path.length).map(negation),
  );
  const exclusions: GridFilterNode[] = [];
  for (const negated of negations) {
    const kept = negated.flatMap((condition: GridFilterCondition | null): GridFilterCondition[] =>
      condition === null ? [] : [condition],
    );
    const node = joined("or", kept);
    // A group taken out that its own conditions do not tell apart cannot be taken out by query.
    if (node === null || kept.length !== negated.length) return { kind: "unsayable" };
    exclusions.push(node);
  }
  const node = joined("and", [...picked.group.conditions, ...exclusions]);
  return node === null ? { kind: "everything" } : { kind: "node", node };
}

/** The filter's root children, with the grid's own filter flattened in when it joins by `and`. */
function baseChildren(filter: GridFilterGroup | null): readonly GridFilterNode[] {
  if (filter === null) return [];
  return filter.combinator === "and" ? filter.children : [filter];
}

/** A node as children of the root `and`: an `and` group's own children, so the filter stays shallow. */
function rootChildrenOf(node: GridFilterNode | null): readonly GridFilterNode[] {
  if (node === null) return [];
  return node.kind === "group" && node.combinator === "and" ? node.children : [node];
}

/** An error for a selection no query can carry. */
function tooComplex(): GridResult<GridRecordTarget, AnalyticsSelectionError> {
  return gridErr({
    code: "too-complex",
    message: "The selection is too complex to act on at once. Pick fewer groups, or act on them in turns.",
  });
}

/**
 * What a bulk action on the selection acts on, or `null` when nothing is selected. Picked records alone go by id; any
 * picked group makes the target a query, which the grid's filter bounds. `idField` is the field that names a record
 * on the server. A selection whose query would pass the filter's bounds is an error, never a larger action.
 */
export function analyticsSelectionTarget(
  selection: AnalyticsSelection,
  match: GridMatch,
  idField: string,
): GridResult<GridRecordTarget, AnalyticsSelectionError> | null {
  const count = analyticsSelectionCount(selection);
  if (count === 0) return null;
  const picks = [...selection.groups.values()].filter((decision: GroupDecision): boolean => decision.selected);
  const pickedIds = rowIdsDecided(selection, true);
  if (picks.length === 0) return gridOk({ kind: "rows", rowIds: pickedIds });
  if (pickedIds.length > GRID_MAX_SET_VALUES) return tooComplex();

  const terms = picks.map((picked: GroupDecision): PickedTerm => pickedTerm(selection, picked));
  if (terms.some((term: PickedTerm): boolean => term.kind === "unsayable")) return tooComplex();
  const everything = terms.some((term: PickedTerm): boolean => term.kind === "everything");
  const nodes = terms.flatMap((term: PickedTerm): GridFilterNode[] => (term.kind === "node" ? [term.node] : []));
  const ids: GridFilterNode[] =
    pickedIds.length === 0 ? [] : [{ kind: "condition", field: idField, operator: "in", values: pickedIds }];
  const chosen = everything ? null : joined("or", [...nodes, ...ids]);
  const children = [...baseChildren(match.filter), ...rootChildrenOf(chosen)];
  const filter: GridFilterGroup | null = children.length === 0 ? null : { kind: "group", combinator: "and", children };
  if (filter !== null && !GridFilterGroupSchema.safeParse(filter).success) return tooComplex();

  const target: GridAllMatchingTarget = {
    kind: "all-matching",
    queryKey: gridQueryKey({ filter, search: match.search }),
    excludedRowIds: rowIdsDecided(selection, false),
    count,
    filter,
    search: match.search,
  };
  return gridOk(target);
}
