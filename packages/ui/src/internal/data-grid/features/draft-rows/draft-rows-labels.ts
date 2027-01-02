// The draft rows' copy, in English by default; a grid passes its own through `draftRows({ labels })`.

import { DEFAULT_REFUSALS_LABELS, type RefusalsLabels } from "../../refusals/refusal-reason";

/** The copy of the draft rows. */
export interface DraftRowsLabels {
  /** The toolbar button that starts a new row. */
  readonly add: string;
  /** The name of the list of new rows. */
  readonly region: string;
  /** The name of one new row, numbered in the order they were started. */
  readonly draft: (number: number) => string;
  readonly save: string;
  readonly discard: string;
  /** Announced after a new row was saved. */
  readonly saved: (number: number) => string;
  /** Announced after a new row was thrown away. */
  readonly discarded: (number: number) => string;
  /** Shown on a new row the handler refused, with its reason. */
  readonly rejected: (reason: string) => string;
  /** Why the server refused a change, when it says it as a code. */
  readonly refusals: RefusalsLabels;
  /** Shown on a new row that met someone else's change. */
  readonly conflict: string;
  /** Shown on a new row whose save did not reach the handler. */
  readonly unavailable: string;
}

/** The English copy. */
export const DEFAULT_DRAFT_ROWS_LABELS: DraftRowsLabels = {
  add: "Add row",
  region: "New rows",
  draft: (number: number): string => `New row ${String(number)}`,
  save: "Save",
  discard: "Discard",
  saved: (number: number): string => `New row ${String(number)} saved`,
  discarded: (number: number): string => `New row ${String(number)} discarded`,
  rejected: (reason: string): string => `The row was not saved: ${reason}`,
  refusals: DEFAULT_REFUSALS_LABELS,
  conflict: "The row was not saved because the rows changed meanwhile. Check the table and save again.",
  unavailable: "The row could not be saved. Check your connection and save again.",
};
