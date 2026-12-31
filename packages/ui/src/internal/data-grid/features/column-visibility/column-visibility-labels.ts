// The column-visibility feature's copy, in English by default; a grid passes its own through
// `columnVisibility({ labels })`.

/** The copy of the column-visibility feature. */
export interface ColumnVisibilityLabels {
  /** The toolbar button's text and the menu's name. */
  readonly trigger: string;
  /** The heading over the list of columns. */
  readonly heading: string;
  readonly showAll: string;
  /** The header-menu command. */
  readonly hide: string;
  /** Why the last visible column cannot be hidden. */
  readonly lastVisible: string;
  /** The announcement after a column is shown. */
  readonly shown: (label: string) => string;
  /** The announcement after a column is hidden, with the way back. */
  readonly hidden: (label: string) => string;
  /** The announcement after every column is shown again. */
  readonly allShown: string;
}

/** The English copy. */
export const DEFAULT_COLUMN_VISIBILITY_LABELS: ColumnVisibilityLabels = {
  trigger: "Columns",
  heading: "Show columns",
  showAll: "Show all",
  hide: "Hide column",
  lastVisible: "One column must stay visible",
  shown: (label: string): string => `${label} shown`,
  hidden: (label: string): string => `${label} hidden. Show it again from the Columns menu`,
  allShown: "All columns shown",
};
