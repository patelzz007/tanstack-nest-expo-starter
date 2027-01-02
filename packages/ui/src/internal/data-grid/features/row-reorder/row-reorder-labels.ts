// The row reorder feature's copy, in English by default; a grid passes its own through `rowReorder({ labels })`.

import { DEFAULT_REFUSALS_LABELS, type RefusalsLabels } from "../../refusals/refusal-reason";

/** The copy of the row reorder feature. Each function takes rows by their names (`rowLabel`). */
export interface RowReorderLabels {
  /** The name of the column of handles, for its header. */
  readonly column: string;
  /** The drag handle's name. */
  readonly handle: (row: string) => string;
  readonly moveUp: (row: string) => string;
  readonly moveDown: (row: string) => string;
  /** Read when a handle receives focus: how to pick the row up, move it, drop it and cancel. */
  readonly instructions: string;
  readonly pickedUp: (row: string) => string;
  readonly movedOver: (row: string, over: string) => string;
  readonly movedOutside: (row: string) => string;
  readonly dropped: (row: string, over: string) => string;
  readonly droppedOutside: (row: string) => string;
  readonly cancelled: (row: string) => string;
  /** Announced once a move was applied; `before` is `null` when the row went to the end. */
  readonly moved: (row: string, before: string | null) => string;
  /** Shown when the move was refused, with the reason given. */
  readonly rejected: (row: string, reason: string) => string;
  /** Why the server refused a change, when it says it as a code. */
  readonly refusals: RefusalsLabels;
  /** Shown when someone else changed the rows meanwhile. */
  readonly conflict: (row: string) => string;
  /** Shown when the move could not be sent at all. */
  readonly failed: (row: string) => string;
  /** The message's dismiss button. */
  readonly dismiss: string;
  /** Shown while the rows are sorted, which turns the manual order off. */
  readonly sorted: string;
}

/** The English copy. */
export const DEFAULT_ROW_REORDER_LABELS: RowReorderLabels = {
  column: "Order",
  handle: (row: string): string => `Move ${row}`,
  moveUp: (row: string): string => `Move ${row} up`,
  moveDown: (row: string): string => `Move ${row} down`,
  instructions:
    "To pick up a row, press Space or Enter. While dragging, use the arrow keys to move it. Press Space or Enter again to drop it in its new place, or Escape to cancel.",
  pickedUp: (row: string): string => `Picked up ${row}.`,
  movedOver: (row: string, over: string): string => `${row} was moved over ${over}.`,
  movedOutside: (row: string): string => `${row} is no longer over a row.`,
  dropped: (row: string, over: string): string => `${row} was dropped over ${over}.`,
  droppedOutside: (row: string): string => `${row} was dropped.`,
  cancelled: (row: string): string => `Moving was cancelled. ${row} was returned to its place.`,
  moved: (row: string, before: string | null): string =>
    before === null ? `Moved ${row} to the end` : `Moved ${row} before ${before}`,
  rejected: (row: string, reason: string): string => `${row} could not be moved: ${reason}`,
  refusals: DEFAULT_REFUSALS_LABELS,
  conflict: (row: string): string => `${row} was not moved, because someone else changed these rows. The order is as saved.`,
  failed: (row: string): string => `${row} could not be moved. Try again.`,
  dismiss: "Dismiss",
  sorted: "Rows are sorted, so their order can't be changed by hand. Clear the sort to move rows.",
};
