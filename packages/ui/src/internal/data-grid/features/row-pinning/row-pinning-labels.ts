// The row pinning feature's copy, in English by default; a grid passes its own through `rowPinning({ labels })`.

/** Where a row is pinned, or `false` when it scrolls with the others. */
export type GridRowPinPosition = "top" | "bottom" | false;

/** The copy of the row pinning feature. */
export interface RowPinningLabels {
  /** The name of the column of pin menus, for its header. */
  readonly column: string;
  /** The name of a row's pin menu, with where the row is pinned now. */
  readonly menu: (row: string, pinned: GridRowPinPosition) => string;
  readonly pinTop: string;
  readonly pinBottom: string;
  readonly unpin: string;
  /** Announced after a row moved, because it leaves the place where focus was. */
  readonly pinned: (row: string, pinned: GridRowPinPosition) => string;
}

/** The English copy. */
export const DEFAULT_ROW_PINNING_LABELS: RowPinningLabels = {
  column: "Pin",
  menu: (row: string, pinned: GridRowPinPosition): string =>
    pinned === false ? `Pin ${row}` : `Pin ${row}, pinned to the ${pinned}`,
  pinTop: "Pin to top",
  pinBottom: "Pin to bottom",
  unpin: "Unpin",
  pinned: (row: string, pinned: GridRowPinPosition): string =>
    pinned === false ? `${row} is no longer pinned` : `${row} pinned to the ${pinned}`,
};
