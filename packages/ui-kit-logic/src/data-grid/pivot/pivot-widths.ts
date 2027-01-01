// The widths of a pivot's columns (#51, round 2). A pivot's columns are not the table's: they come and go with its
// groups. Its widths live in the grid's one `columnSizing` slice beside the table's, so they persist, and are saved in
// views, exactly as the table's do, under keys a column id should not take: the row headers' column, and one width per value and
// aggregation, shared by every column group that shows it.

/** What every pivot width key starts with; keep it out of a table's column ids. */
export const PIVOT_WIDTH_PREFIX = "pivot:";

/** The width key of the row headers' column. */
export const PIVOT_ROWS_WIDTH_KEY = `${PIVOT_WIDTH_PREFIX}rows`;

/** The width key of a value's aggregation, in every column group. */
export function pivotValueWidthKey(value: string, aggregator: string): string {
  return `${PIVOT_WIDTH_PREFIX}value:${value}:${aggregator}`;
}

/** Whether `id` names a pivot width rather than a column. */
export function isPivotWidthKey(id: string): boolean {
  return id.startsWith(PIVOT_WIDTH_PREFIX);
}
