// The row-selection feature's copy, in English by default; a grid passes its own through `rowSelection({ labels })`.

const COUNT_FORMAT = new Intl.NumberFormat("en");

/** A count of rows in English digits with thousands separators ("1,234"), the same on the server and in the browser. */
export function formatRowCount(count: number): string {
  return COUNT_FORMAT.format(count);
}

/** "1 row", "3 rows". */
function rows(count: number): string {
  return `${formatRowCount(count)} ${count === 1 ? "row" : "rows"}`;
}

/** The copy of the row-selection feature. */
export interface RowSelectionLabels {
  /** The selection column's name, which a screen reader hears for its header. */
  readonly column: string;
  /** A row checkbox's accessible name, from the row's label. */
  readonly selectRow: (row: string) => string;
  /** The header checkbox's accessible name. */
  readonly selectPage: string;
  /** The banner once every row of the page is selected. */
  readonly pageSelected: (count: number) => string;
  /** The banner's button that selects every matching row; `total` is `null` when the server does not count. */
  readonly selectAllMatching: (total: number | null) => string;
  /** The banner once every matching row is selected; `count` leaves out the `excluded` rows. */
  readonly allMatchingSelected: (count: number | null, excluded: number) => string;
  /** The banner's button that clears the selection. */
  readonly clearSelection: string;
  /** The announcement of how many rows are selected; `null` when every matching row is and the server does not count. */
  readonly selectedCount: (count: number | null) => string;
  /** The announcement after the selection is cleared. */
  readonly cleared: string;
}

/** The English copy. */
export const DEFAULT_ROW_SELECTION_LABELS: RowSelectionLabels = {
  column: "Select",
  selectRow: (row: string): string => `Select row ${row}`,
  selectPage: "Select all rows on this page",
  pageSelected: (count: number): string =>
    count === 1 ? "The row on this page is selected." : `All ${rows(count)} on this page are selected.`,
  selectAllMatching: (total: number | null): string =>
    total === null ? "Select all matching rows" : `Select all ${formatRowCount(total)} matching rows`,
  allMatchingSelected: (count: number | null, excluded: number): string => {
    if (count === null)
      return excluded === 0 ? "All matching rows are selected." : "All matching rows but the ones unticked are selected.";
    const counted = `${formatRowCount(count)} matching ${count === 1 ? "row is" : "rows are"} selected.`;
    return excluded === 0 ? `All ${counted}` : counted;
  },
  clearSelection: "Clear selection",
  selectedCount: (count: number | null): string => {
    if (count === null) return "All matching rows selected";
    return count === 0 ? "No rows selected" : `${rows(count)} selected`;
  },
  cleared: "Selection cleared",
};
