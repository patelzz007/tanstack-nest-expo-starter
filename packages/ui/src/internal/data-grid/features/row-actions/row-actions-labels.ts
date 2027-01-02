// The row-action feature's copy, in English by default; a grid passes its own through `rowActions({ labels })`.

import { DEFAULT_REFUSALS_LABELS, type RefusalsLabels } from "../../refusals/refusal-reason";

/** The copy of the row-action feature. */
export interface RowActionsLabels {
  /** The actions column's name, which a screen reader hears for its header. */
  readonly column: string;
  /** A row's menu button, from the row's label. */
  readonly menu: (row: string) => string;
  /** The announcement once an action sent as a command is applied. */
  readonly applied: (action: string, row: string) => string;
  /** Why the action was refused. */
  readonly rejected: (action: string, row: string, reason: string) => string;
  /** Why the server refused a change, when it says it as a code. */
  readonly refusals: RefusalsLabels;
  /** What the grid says when someone else changed the row first. */
  readonly conflict: (action: string, row: string) => string;
  /** What the grid says when the command could not be sent at all. */
  readonly failed: (action: string, row: string) => string;
  readonly retry: string;
  readonly reload: string;
  readonly dismiss: string;
}

/** The English copy. */
export const DEFAULT_ROW_ACTIONS_LABELS: RowActionsLabels = {
  column: "Actions",
  menu: (row: string): string => `Actions for ${row}`,
  applied: (action: string, row: string): string => `${action}: done for ${row}`,
  rejected: (action: string, row: string, reason: string): string => `${action} for ${row} was refused: ${reason}`,
  refusals: DEFAULT_REFUSALS_LABELS,
  conflict: (action: string, row: string): string =>
    `${action} for ${row} was not done: the row was changed by someone else. Reload it, then try again.`,
  failed: (action: string, row: string): string => `${action} for ${row} could not be sent. Check the connection and try again.`,
  retry: "Try again",
  reload: "Reload",
  dismiss: "Dismiss",
};
