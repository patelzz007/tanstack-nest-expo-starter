// The counts the faceting feature gives the filter controls (#51, FIL-010, FIL-011): for each faceted column, how
// many matching rows hold each value and how many match in all, with that column's own filter left out so the other
// options stay countable. Without the faceting feature there are no counts and the controls show none.

import * as React from "react";

/** One column's counts: rows by value (as text, the options' values) and the rows that match in all. */
export interface GridFacetCounts {
  readonly counts: ReadonlyMap<string, number>;
  readonly total: number;
}

/** Every faceted column's counts, by column id. */
export type GridFacetCountsByColumn = ReadonlyMap<string, GridFacetCounts>;

/** The counts the faceting feature shares; empty without it. */
export const GridFacetCountsContext = React.createContext<GridFacetCountsByColumn>(new Map());

/** One column's counts, or `null` when the column is not faceted (or the counts have not arrived). */
export function useGridFacetCounts(columnId: string): GridFacetCounts | null {
  return React.useContext(GridFacetCountsContext).get(columnId) ?? null;
}
