// The sorting feature's copy, in English by default; a grid passes its own through `sorting({ labels })`.

/** The copy of the sorting feature. */
export interface SortingLabels {
  /** The sort button's hint after the column's name. */
  readonly sortHint: string;
  /** What a screen reader hears about a sort's place among several, such as "sort 2 of 3". */
  readonly priority: (priority: number, count: number) => string;
  /** The announcement after a column is sorted. */
  readonly sorted: (label: string, direction: "asc" | "desc", priority: number, count: number) => string;
  /** The announcement after a column's sort is removed. */
  readonly cleared: (label: string) => string;
}

/** The English copy. */
export const DEFAULT_SORTING_LABELS: SortingLabels = {
  sortHint: "Sort",
  priority: (priority: number, count: number): string => `sort ${String(priority)} of ${String(count)}`,
  sorted: (label: string, direction: "asc" | "desc", priority: number, count: number): string =>
    `Sorted by ${label}, ${direction === "asc" ? "ascending" : "descending"}${
      count > 1 ? `, sort ${String(priority)} of ${String(count)}` : ""
    }`,
  cleared: (label: string): string => `${label} is no longer sorted`,
};
