// The bulk-action feature's copy, in English by default; a grid passes its own through `bulkActions({ labels })`.

import { DEFAULT_REFUSALS_LABELS, type RefusalsLabels } from "../../refusals/refusal-reason";
import { formatRowCount } from "../row-selection/row-selection-labels";

/** "1 row", "1,234 rows", or "all matching rows" when the server does not count. */
function rows(count: number | null): string {
  if (count === null) return "all matching rows";
  return `${formatRowCount(count)} ${count === 1 ? "row" : "rows"}`;
}

/** The copy of the bulk-action feature. */
export interface BulkActionsLabels {
  /** The bar's accessible name. */
  readonly bar: string;
  /** How many rows the bar acts on; `null` when every matching row is selected and the server does not count. */
  readonly selected: (count: number | null, allMatching: boolean) => string;
  readonly clear: string;
  /** The announcement after the bar's "Clear". */
  readonly cleared: string;
  /** What the bar says while an action runs. */
  readonly running: (action: string) => string;
  /** The confirmation's question, with the action and how many rows it acts on. */
  readonly confirmTitle: (action: string, count: number | null) => string;
  readonly confirmDescription: string;
  /** The confirmation's description before an action on rows picked one by one. */
  readonly confirmPickedDescription: string;
  /** The confirming button, from the action's label. */
  readonly confirm: (action: string) => string;
  readonly cancel: string;
  /** The announcement once the action is applied. */
  readonly applied: (action: string, count: number | null) => string;
  /** Why the action was refused. */
  readonly rejected: (action: string, reason: string) => string;
  /** Why the server refused a change, when it says it as a code. */
  readonly refusals: RefusalsLabels;
  /** The rows the refusal points at. */
  readonly issueRows: (rowIds: readonly string[]) => string;
  readonly retry: string;
  /** What the bar says when someone else changed the rows first. */
  readonly conflict: (action: string) => string;
  readonly reload: string;
  /** The reason shown when the command could not be sent at all. */
  readonly failed: string;
}

/** The English copy. */
export const DEFAULT_BULK_ACTIONS_LABELS: BulkActionsLabels = {
  bar: "Bulk actions",
  selected: (count: number | null, allMatching: boolean): string => {
    if (count === null) return "All matching selected";
    return `${allMatching ? "All " : ""}${formatRowCount(count)} selected`;
  },
  clear: "Clear",
  cleared: "Selection cleared",
  running: (action: string): string => `${action}…`,
  confirmTitle: (action: string, count: number | null): string => `${action} ${rows(count)}?`,
  confirmDescription: "This acts on every row that matches the current filters and search, not only the rows on this page.",
  confirmPickedDescription: "This acts on the selected rows only.",
  confirm: (action: string): string => action,
  cancel: "Cancel",
  applied: (action: string, count: number | null): string => `${action}: done for ${rows(count)}`,
  rejected: (action: string, reason: string): string => `${action} was refused: ${reason}`,
  refusals: DEFAULT_REFUSALS_LABELS,
  issueRows: (rowIds: readonly string[]): string => `Rows: ${rowIds.join(", ")}`,
  retry: "Try again",
  conflict: (action: string): string =>
    `${action} was not done: some of these rows were changed by someone else. Reload them, then try again.`,
  reload: "Reload",
  failed: "The action could not be sent. Check the connection and try again.",
};
