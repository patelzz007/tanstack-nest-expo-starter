// The search feature's copy, in English by default; a grid passes its own through `globalSearch({ labels })`.

import { formatRowCount } from "../row-selection/row-selection-labels";

/** The copy of the search feature. */
export interface GlobalSearchLabels {
  /** The search field's name, read by a screen reader. */
  readonly label: string;
  readonly placeholder: string;
  /** The clear button's name. */
  readonly clear: string;
  /** The announcement once a search's rows are shown. */
  readonly matches: (count: number) => string;
  /** The announcement when the server does not say how many rows match. */
  readonly updated: string;
  /** The announcement after the search is cleared; `count` is every row, or `null` when the server does not count. */
  readonly cleared: (count: number | null) => string;
}

/** "1 row" or "12 rows". */
function rows(count: number): string {
  return `${formatRowCount(count)} ${count === 1 ? "row" : "rows"}`;
}

/** The English copy. */
export const DEFAULT_GLOBAL_SEARCH_LABELS: GlobalSearchLabels = {
  label: "Search rows",
  placeholder: "Search…",
  clear: "Clear search",
  matches: (count: number): string => (count === 0 ? "No rows match" : `${rows(count)} ${count === 1 ? "matches" : "match"}`),
  updated: "Search results updated",
  cleared: (count: number | null): string => (count === null ? "Search cleared" : `Search cleared, ${rows(count)}`),
};
