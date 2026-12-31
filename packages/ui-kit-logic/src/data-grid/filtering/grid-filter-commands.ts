// What a person does to a grid's filter, as pure commands on the query (#51, FIL-012, FIL-013, FIL-014): remove one
// chip, clear everything, set the search, toggle a quick filter, apply a preset. Each gives a new query and leaves the
// one it was given alone. Any change to what matches goes back to the first page, since the old page number points
// into rows that no longer exist. Quick filters and presets are data a consumer declares, not components.

import {
  GRID_FILTER_MAX_CHILDREN,
  type GridFilterGroup,
  type GridFilterNode,
  type GridPagination,
  type GridQuery,
} from "@repo/contracts";

import type { GridWarnings } from "../ports/grid-ports";
import { gridQueryKey } from "../query/grid-query-key";
import { gridWarning } from "../types/grid-warning";
import { removeGridFilterAt } from "./grid-filter-chips";
import { canonicalGridFilterKey, simplifyGridFilter } from "./grid-filter-simplify";

/**
 * A one-click filter a toolbar offers ("Overdue", "Mine"). It is on while the root of the filter, read as AND, holds
 * it; turning it on adds it there, and turning it off removes it, so it combines with whatever else is filtered.
 */
export interface GridQuickFilter {
  readonly id: string;
  readonly label: string;
  readonly node: GridFilterNode;
}

/** A filter a consumer names and ships ("Open this quarter"). Applying one replaces the filter and the search. */
export interface GridFilterPreset {
  readonly id: string;
  readonly label: string;
  readonly filter: GridFilterGroup | null;
  readonly search: string;
}

export type GridFilterCommand =
  | { readonly type: "remove-filter"; readonly path: readonly number[] }
  | { readonly type: "remove-search" }
  | { readonly type: "clear-filters" }
  | { readonly type: "set-search"; readonly search: string }
  | { readonly type: "set-filter"; readonly filter: GridFilterGroup | null }
  | { readonly type: "toggle-quick-filter"; readonly quickFilter: GridQuickFilter }
  | { readonly type: "apply-preset"; readonly preset: GridFilterPreset };

/** The conditions a filter's root joins with AND: the root's children, or the root itself when it is an OR. */
function andParts(filter: GridFilterGroup | null): readonly GridFilterNode[] {
  if (filter === null) return [];
  return filter.combinator === "and" ? filter.children : [filter];
}

/** The keys of the conditions a quick filter adds to the root AND: its own AND parts, simplified. */
function quickKeys(quickFilter: GridQuickFilter): ReadonlySet<string> {
  const node = simplifyGridFilter({ kind: "group", combinator: "and", children: [quickFilter.node] });
  return new Set(andParts(node).map(canonicalGridFilterKey));
}

/** Whether a quick filter is on: whether the AND at the root of the filter holds every part of it. */
export function isGridQuickFilterOn(filter: GridFilterGroup | null, quickFilter: GridQuickFilter): boolean {
  const keys = quickKeys(quickFilter);
  const held = new Set(andParts(simplifyGridFilter(filter)).map(canonicalGridFilterKey));
  return keys.size > 0 && [...keys].every((key: string): boolean => held.has(key));
}

/** Whether a preset is what the grid shows: whether the query matches exactly the rows the preset does. */
export function isGridPresetOn(query: Pick<GridQuery, "filter" | "search">, preset: GridFilterPreset): boolean {
  return gridQueryKey(query) === gridQueryKey(preset);
}

/** The filter with a quick filter turned on (its missing parts added) or off (its parts removed). */
function toggled(filter: GridFilterGroup | null, quickFilter: GridQuickFilter, warnings: GridWarnings): GridFilterGroup | null {
  const keys = quickKeys(quickFilter);
  const parts = andParts(simplifyGridFilter(filter));
  const has = (part: GridFilterNode): boolean => keys.has(canonicalGridFilterKey(part));
  if (isGridQuickFilterOn(filter, quickFilter)) {
    return simplifyGridFilter({ kind: "group", combinator: "and", children: parts.filter((part): boolean => !has(part)) });
  }
  const held = new Set(parts.map(canonicalGridFilterKey));
  const node = simplifyGridFilter({ kind: "group", combinator: "and", children: [quickFilter.node] });
  const missing = andParts(node).filter((part: GridFilterNode): boolean => !held.has(canonicalGridFilterKey(part)));
  if (parts.length + missing.length > GRID_FILTER_MAX_CHILDREN) {
    warnings.warn(
      gridWarning("query-limit-exceeded", quickFilter.id, `The filter is full; "${quickFilter.label}" cannot be added`),
    );
    return filter;
  }
  return simplifyGridFilter({ kind: "group", combinator: "and", children: [...parts, ...missing] });
}

/** The query back on its first page. */
function firstPage(query: GridQuery): GridQuery {
  const { pageSize } = query.pagination;
  const first: GridPagination =
    query.pagination.kind === "offset" ? { kind: "offset", pageIndex: 0, pageSize } : { kind: "cursor", cursor: null, pageSize };
  return { ...query, pagination: first };
}

/** The filter and search a command leaves. */
function filterAndSearchAfter(
  query: GridQuery,
  command: GridFilterCommand,
  warnings: GridWarnings,
): Pick<GridQuery, "filter" | "search"> {
  switch (command.type) {
    case "remove-filter":
      return { filter: removeGridFilterAt(query.filter, command.path), search: query.search };
    case "remove-search":
      return { filter: query.filter, search: "" };
    case "clear-filters":
      return { filter: null, search: "" };
    case "set-search":
      return { filter: query.filter, search: command.search };
    case "set-filter":
      return { filter: command.filter, search: query.search };
    case "toggle-quick-filter":
      return { filter: toggled(query.filter, command.quickFilter, warnings), search: query.search };
    case "apply-preset":
      return { filter: command.preset.filter, search: command.preset.search };
  }
}

/**
 * The query after a person's filter command. A command that changes what matches puts the query on its first page; one
 * that does not (a space typed into the search, a quick filter that does not fit) keeps the page. A quick filter that
 * does not fit is not added, with a warning.
 */
export function applyGridFilterCommand(query: GridQuery, command: GridFilterCommand, warnings: GridWarnings): GridQuery {
  const next = { ...query, ...filterAndSearchAfter(query, command, warnings) };
  return gridQueryKey(next) === gridQueryKey(query) ? next : firstPage(next);
}
