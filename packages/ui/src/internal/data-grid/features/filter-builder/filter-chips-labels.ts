// The filter chips' copy, in English by default; a grid passes its own through `filterChips({ labels })`.

import type { GridFieldKind } from "@repo/contracts";

import { DEFAULT_FILTER_BUILDER_LABELS } from "./filter-builder-labels";
import type { FilterBuilderOperator } from "./filter-draft";

/** The copy of the row of filter chips. */
export interface FilterChipsLabels {
  /** The row's name. */
  readonly region: string;
  /** The search's chip, such as `Search: "milk"`. */
  readonly search: (search: string) => string;
  /** An operator's name in a chip, such as "is before". */
  readonly operatorName: (operator: FilterBuilderOperator, kind: GridFieldKind) => string;
  /** Two ends of a range, such as "1 and 5". */
  readonly range: (from: string, to: string) => string;
  /** The values of `in` and `notIn`, such as "Open, Closed". */
  readonly list: (values: readonly string[]) => string;
  /** A text value, such as `"milk"`. */
  readonly text: (text: string) => string;
  readonly yes: string;
  readonly no: string;
  /** The remove button's name, with the chip's text. */
  readonly remove: (chip: string) => string;
  readonly clearAll: string;
}

/** The English copy. */
export const DEFAULT_FILTER_CHIPS_LABELS: FilterChipsLabels = {
  region: "Active filters",
  search: (search: string): string => `Search: “${search}”`,
  operatorName: (operator: FilterBuilderOperator, kind: GridFieldKind): string =>
    operator === "days" ? "is between" : DEFAULT_FILTER_BUILDER_LABELS.operatorName(operator, kind),
  range: (from: string, to: string): string => `${from} and ${to}`,
  list: (values: readonly string[]): string => values.join(", "),
  text: (text: string): string => `“${text}”`,
  yes: "yes",
  no: "no",
  remove: (chip: string): string => `Remove filter: ${chip}`,
  clearAll: "Clear all",
};

/** The English copy with a grid's own over it. */
export function resolveFilterChipsLabels(labels: Partial<FilterChipsLabels> | undefined): FilterChipsLabels {
  return { ...DEFAULT_FILTER_CHIPS_LABELS, ...labels };
}
