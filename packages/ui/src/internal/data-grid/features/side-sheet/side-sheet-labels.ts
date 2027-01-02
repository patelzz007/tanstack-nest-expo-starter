// The side sheet's copy, in English by default; a grid passes its own through `sideSheet({ labels })`.

/** The copy of the side sheet. */
export interface SideSheetLabels {
  /** The name of the column of open buttons, for its header. */
  readonly column: string;
  /** The name of a row's open button. */
  readonly open: (row: string) => string;
  /** The sheet's close button. */
  readonly close: string;
}

/** The English copy. */
export const DEFAULT_SIDE_SHEET_LABELS: SideSheetLabels = {
  column: "Open",
  open: (row: string): string => `Open ${row}`,
  close: "Close",
};
