// The filter builder's copy, in English by default; a grid passes its own through `filterBuilder({ labels })`.

import {
  GRID_FILTER_MAX_CHILDREN,
  GRID_FILTER_MAX_CONDITIONS,
  GRID_FILTER_MAX_DEPTH,
  type GridFieldKind,
  type GridFilterCombinator,
} from "@repo/contracts";

import { formatRowCount } from "../row-selection/row-selection-labels";
import type { DraftProblem, FilterBuilderOperator } from "./filter-draft";

/** The copy of the filter builder dialog and its button. */
export interface FilterBuilderLabels {
  /** The button that opens the builder, with how many conditions the filter holds. */
  readonly trigger: (count: number) => string;
  readonly title: string;
  readonly description: string;
  /** The combinator picker's name. */
  readonly combinator: string;
  /** A combinator's name, such as "all of these" for AND. */
  readonly combinatorName: (combinator: GridFilterCombinator) => string;
  readonly field: string;
  readonly operator: string;
  readonly value: string;
  readonly from: string;
  readonly to: string;
  readonly yes: string;
  readonly no: string;
  /** An operator's name for a kind, such as "is before" for `lt` on dates. */
  readonly operatorName: (operator: FilterBuilderOperator, kind: GridFieldKind) => string;
  readonly addCondition: string;
  readonly addGroup: string;
  readonly removeCondition: string;
  readonly removeGroup: string;
  /** A condition the builder cannot change, kept as it is, such as "Owner is me". */
  readonly kept: (field: string) => string;
  readonly keptHint: string;
  readonly empty: string;
  /** Why nothing more can be added. */
  readonly groupFull: string;
  readonly filterFull: string;
  readonly tooDeep: string;
  readonly problem: (problem: DraftProblem) => string;
  /** Said when Apply finds conditions that still need something. */
  readonly needsAttention: (count: number) => string;
  readonly apply: string;
  readonly cancel: string;
  readonly clear: string;
}

const SCALAR_NAMES = {
  contains: "contains",
  notContains: "does not contain",
  startsWith: "starts with",
  endsWith: "ends with",
  eq: "is",
  neq: "is not",
  lt: "is less than",
  lte: "is at most",
  gt: "is more than",
  gte: "is at least",
  between: "is between",
  in: "is any of",
  notIn: "is none of",
  on: "is on",
  notOn: "is not on",
  before: "is before",
  onOrAfter: "is on or after",
  days: "is from … to",
  isEmpty: "is empty",
  isNotEmpty: "is not empty",
} satisfies Record<FilterBuilderOperator, string>;

/** Comparisons read as days for date columns. */
const DATE_NAMES: Partial<Record<FilterBuilderOperator, string>> = {
  lt: "is before",
  lte: "is on or before",
  gt: "is after",
  gte: "is on or after",
};

const PROBLEMS = {
  "missing-value": "Enter a value.",
  "invalid-number": "Enter a number, such as 12 or 3.5.",
  "invalid-day": "Pick a day.",
  "invalid-range": "The first value must not be after the second.",
  "no-options": "Pick at least one value.",
} satisfies Record<DraftProblem, string>;

/** "1 condition" or "3 conditions". */
function conditionsText(count: number): string {
  return `${formatRowCount(count)} ${count === 1 ? "condition" : "conditions"}`;
}

/** The English copy. */
export const DEFAULT_FILTER_BUILDER_LABELS: FilterBuilderLabels = {
  trigger: (count: number): string => (count === 0 ? "Filter" : `Filter (${formatRowCount(count)})`),
  title: "Filter rows",
  description: "Show the rows that match these conditions. Nothing changes until you apply.",
  combinator: "Match",
  combinatorName: (combinator: GridFilterCombinator): string => (combinator === "and" ? "all of these" : "any of these"),
  field: "Column",
  operator: "Condition",
  value: "Value",
  from: "From",
  to: "To",
  yes: "Yes",
  no: "No",
  operatorName: (operator: FilterBuilderOperator, kind: GridFieldKind): string =>
    (kind === "date" ? DATE_NAMES[operator] : undefined) ?? SCALAR_NAMES[operator],
  addCondition: "Add condition",
  addGroup: "Add group",
  removeCondition: "Remove condition",
  removeGroup: "Remove group",
  kept: (field: string): string => `A condition on ${field}`,
  keptHint: "This condition can't be edited here. It stays as it is unless you remove it.",
  empty: "No conditions yet. Add one to filter the rows.",
  groupFull: `A group holds at most ${formatRowCount(GRID_FILTER_MAX_CHILDREN)} parts.`,
  filterFull: `A filter holds at most ${formatRowCount(GRID_FILTER_MAX_CONDITIONS)} conditions.`,
  tooDeep: `Groups go at most ${formatRowCount(GRID_FILTER_MAX_DEPTH)} levels deep.`,
  problem: (problem: DraftProblem): string => PROBLEMS[problem],
  needsAttention: (count: number): string => `${conditionsText(count)} still ${count === 1 ? "needs" : "need"} a value.`,
  apply: "Apply",
  cancel: "Cancel",
  clear: "Remove all",
};

/** The English copy with a grid's own over it. */
export function resolveFilterBuilderLabels(labels: Partial<FilterBuilderLabels> | undefined): FilterBuilderLabels {
  return { ...DEFAULT_FILTER_BUILDER_LABELS, ...labels };
}
