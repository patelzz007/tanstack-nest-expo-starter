// The row-selection slice (spec §5.8, answer 56). Selecting the loaded rows and selecting everything a server query
// matches are two different states, never one boolean. The sheet track implements the transitions and the reset on a
// query change (ADR-0046); this file fixes the shape every part of the grid reads.

/** The kind of selection that means "every row the query matches, minus `excluded`". */
export const GRID_ALL_MATCHING = "all-matching";

/** Rows chosen one by one, by id. */
export interface GridExplicitRowSelection {
  readonly kind: "explicit";
  readonly ids: readonly string[];
}

/**
 * Every row that matches the query whose key is `queryKey`, except the `excluded` ids. `total` is the count the
 * server gave, or `null` when it does not count. A bulk action on it receives the query, never a list of rows.
 */
export interface GridAllMatchingRowSelection {
  readonly kind: "all-matching";
  readonly queryKey: string;
  readonly excluded: readonly string[];
  readonly total: number | null;
}

/** Which rows are selected. */
export type GridRowSelection = GridExplicitRowSelection | GridAllMatchingRowSelection;

/** No row selected. */
export function noRowsSelected(): GridExplicitRowSelection {
  return { kind: "explicit", ids: [] };
}
