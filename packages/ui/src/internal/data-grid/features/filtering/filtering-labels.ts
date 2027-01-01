// The filtering feature's copy, in English by default; a grid passes its own through `filtering({ labels })`.

import { formatRowCount } from "../row-selection/row-selection-labels";

/** The copy of the column filters. */
export interface FilteringLabels {
  /** The accessible name of the group of filters. */
  readonly group: string;
  /** A text filter's accessible name and placeholder. */
  readonly filterBy: (column: string) => string;
  /** The button that empties one text filter. */
  readonly clearFilter: (column: string) => string;
  /** The button that removes every filter. */
  readonly clearAll: string;
  /** A one-choice filter's choice that filters nothing. */
  readonly all: string;
  /** A choice with how many rows have it, when `faceting()` counts them, such as "Open (2)". */
  readonly optionCount: (label: string, count: number) => string;
  /** A many-choice filter's button when more choices are picked than it names. */
  readonly selected: (count: number) => string;
  /** A many-choice filter's list when its search matches no choice. */
  readonly noOptions: string;
  /** The date-range filter's button that removes its range. */
  readonly clearDates: string;
  /** Said by a filtered column's header after its name. */
  readonly filtered: string;
  /** The announcement once the rows match the new filters; `null` when the server did not count them. */
  readonly results: (count: number | null) => string;
  /** The announcement after every filter was removed. */
  readonly cleared: string;
}

/** The English copy. */
export const DEFAULT_FILTERING_LABELS: FilteringLabels = {
  group: "Filters",
  filterBy: (column: string): string => `Filter ${column}`,
  clearFilter: (column: string): string => `Clear the ${column} filter`,
  clearAll: "Clear filters",
  all: "All",
  optionCount: (label: string, count: number): string => `${label} (${formatRowCount(count)})`,
  selected: (count: number): string => `${formatRowCount(count)} selected`,
  noOptions: "No results found.",
  clearDates: "Clear dates",
  filtered: "filtered",
  results: (count: number | null): string =>
    count === null ? "The rows were filtered" : count === 1 ? "1 row matches" : `${formatRowCount(count)} rows match`,
  cleared: "Every filter was removed",
};
