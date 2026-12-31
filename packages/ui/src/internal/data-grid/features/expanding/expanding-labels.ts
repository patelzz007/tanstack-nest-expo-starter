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
};
