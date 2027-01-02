// The row commands' copy, in English by default; a grid passes its own through `rowCommands({ labels })`.

import { DEFAULT_REFUSALS_LABELS, type RefusalsLabels } from "../../refusals/refusal-reason";

/** The copy of the row commands. */
export interface RowCommandsLabels {
  /** The name of the column of row menus, for its header. */
  readonly column: string;
  /** The name of a row's menu button. */
  readonly menu: (row: string) => string;
  readonly duplicate: string;
  readonly delete: string;
  readonly restore: string;
  /** The title of the confirmation before a row is deleted for good. */
  readonly confirmTitle: (row: string) => string;
  readonly confirmDescription: string;
  readonly confirmDelete: string;
  readonly cancel: string;
  /** Announced after a row was copied. */
  readonly duplicated: (row: string) => string;
  /** Announced after a row was deleted for good. */
  readonly deleted: (row: string) => string;
  /** Announced after a row was brought back. */
  readonly restored: (row: string) => string;
  /** The notice after a row was deleted softly, before its Undo. */
  readonly softDeleted: (row: string) => string;
  readonly undo: string;
  /** The name of the button that closes a notice or an error. */
  readonly dismiss: string;
  /** Shown when the handler refused a command, with its reason. */
  readonly rejected: (reason: string) => string;
  /** Why the server refused a change, when it says it as a code. */
  readonly refusals: RefusalsLabels;
  /** Shown when a command met someone else's change. */
  readonly conflict: string;
  /** Shown when a command did not reach the handler. */
  readonly unavailable: string;
}

/** The English copy. */
export const DEFAULT_ROW_COMMANDS_LABELS: RowCommandsLabels = {
  column: "Actions",
  menu: (row: string): string => `Actions for ${row}`,
  duplicate: "Duplicate",
  delete: "Delete",
  restore: "Restore",
  confirmTitle: (row: string): string => `Delete ${row}?`,
  confirmDescription: "The row is removed for good. This cannot be undone.",
  confirmDelete: "Delete",
  cancel: "Cancel",
  duplicated: (row: string): string => `${row} duplicated`,
  deleted: (row: string): string => `${row} deleted`,
  restored: (row: string): string => `${row} restored`,
  softDeleted: (row: string): string => `${row} deleted.`,
  undo: "Undo",
  dismiss: "Dismiss",
  rejected: (reason: string): string => `Not done: ${reason}`,
  refusals: DEFAULT_REFUSALS_LABELS,
  conflict: "Not done: the row changed meanwhile. Check it and try again.",
  unavailable: "Not done: the change did not go through. Try again.",
};
