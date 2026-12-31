// Query identity (#51, spec §5.8 "selection snapshot/query identity", answer 56). Two queries that match the same rows
// get the same query key, however their filters are written: the filter is simplified and read canonically (children
// and set values in any order), and the search is its set of folded terms. "Select all matching" records the query key
// (`createSelectionScope(gridQueryKey(query))`), and a selection whose key differs from the current query's no longer
// applies. The view key adds what changes the page but not the rows that match: the order, the grouping and the page.

import { gridSearchTerms, type GridQuery } from "@repo/contracts";

import { canonicalGridFilterKey, simplifyGridFilter } from "../filtering/grid-filter-simplify";
import type { GridRowSelection } from "../types/grid-row-selection";

/** The version of the key's format. A new format gives new keys, so old selections lapse instead of misapplying. */
const KEY_VERSION = "v1";

/** The query's identity: the key of the rows it matches, from its filter and its search, nothing else. */
export function gridQueryKey(query: Pick<GridQuery, "filter" | "search">): string {
  const filter = simplifyGridFilter(query.filter);
  const terms = [...gridSearchTerms(query.search)];
  terms.sort();
  return `${KEY_VERSION}|filter:${filter === null ? "" : canonicalGridFilterKey(filter)}|search:${JSON.stringify(terms)}`;
}

/** The key of a whole view of a query: the rows it matches, and the order, grouping and page it shows them in. */
export function gridViewKey(query: GridQuery): string {
  const order = JSON.stringify(query.sorting.map(({ field, direction, nulls }): string[] => [field, direction, nulls]));
  return `${gridQueryKey(query)}|order:${order}|grouping:${JSON.stringify(query.grouping)}|page:${JSON.stringify(query.pagination)}`;
}

/**
 * Whether a row selection still applies to `query`: while the query matches the same rows. A change of filter or search
 * ends it, for picked rows and for everything matching alike (answer 56), as `reconcileSelectionScope` resets it.
 */
export function isGridSelectionCurrent(selection: GridRowSelection, query: Pick<GridQuery, "filter" | "search">): boolean {
  return selection.queryKey === gridQueryKey(query);
}
