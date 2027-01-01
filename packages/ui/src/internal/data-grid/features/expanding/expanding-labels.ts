// The expanding feature's copy, in English by default; a grid passes its own through `expanding({ labels })`.

/** The copy of the expanding feature. */
export interface ExpandingLabels {
  /** The name of a row's toggle; whether it is open is its `aria-expanded`. */
  readonly expand: (row: string) => string;
  /** What a screen reader hears after a tree row's first cell: its level and its place among its siblings. */
  readonly position: (level: number, posInSet: number, setSize: number) => string;
  /** The toolbar button that opens every row. */
  readonly expandAll: string;
  /** The toolbar button that closes every row. */
  readonly collapseAll: string;
  /** Announced after every row was opened. */
  readonly expandedAll: string;
  /** Announced after every row was closed. */
  readonly collapsedAll: string;
  /** Of a server tree: what a screen reader hears while an open row's children load. */
  readonly loadingChildren: (row: string) => string;
  /** Of a server tree: shown when an open row's children could not be loaded. */
  readonly childrenFailed: (row: string) => string;
  /** Of a server tree: the name of the button that loads an open row's children again. */
  readonly retryChildren: (row: string) => string;
  /** Of a server tree: heard after a row kept only because a row under it matches the filter or search. */
  readonly contextRow: string;
}

/** The English copy. */
export const DEFAULT_EXPANDING_LABELS: ExpandingLabels = {
  expand: (row: string): string => `Expand ${row}`,
  position: (level: number, posInSet: number, setSize: number): string =>
    `level ${String(level)}, ${String(posInSet)} of ${String(setSize)}`,
  expandAll: "Expand all",
  collapseAll: "Collapse all",
  expandedAll: "Every row is expanded",
  collapsedAll: "Every row is collapsed",
  loadingChildren: (row: string): string => `Loading the rows under ${row}`,
  childrenFailed: (row: string): string => `The rows under ${row} could not be loaded`,
  retryChildren: (row: string): string => `Load the rows under ${row} again`,
  contextRow: "shown for a match below it",
};
