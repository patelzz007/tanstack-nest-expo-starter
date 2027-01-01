// What the table's bulk actions do with the selected todos. The grid sends a command for the selected rows; this turns it
// into the calls the screen makes, and answers how it ended, which the bulk bar shows where the admin started it.

import type { Todo } from "@repo/contracts";
import { type GridBulkActionCommand, gridApplied, type GridCommandResult, gridRejected } from "@repo/ui-kit-logic";

import { describeSkipped, reportSkipped, splitLocked } from "./locked-todos";
import { todosOfTarget } from "./table-query";

/** The ids of the bulk actions, in the bar's order. */
export const TODO_BULK_ACTION = { done: "done", lock: "lock", unlock: "unlock", remove: "remove" };

/** What the bar says when every matching todo is chosen: the actions work on the todos this page has. */
export const ONLY_SHOWN_REASON = "Choose the todos on this page. The actions work on the todos that are shown.";

/** What the bar says when the admin kept the todos after all. */
export const KEPT_REASON = "Nothing was deleted.";

/** What the actions call. Each reports its own failures, in a toast. */
export interface TodoBulkCalls {
  /** The todos on screen now: a command names rows by id. */
  readonly shown: readonly Todo[];
  readonly markDone: (todos: readonly Todo[]) => void;
  readonly setLocked: (todos: readonly Todo[], locked: boolean) => void;
  /** Asks before deleting; true once they are being deleted, false when they were kept. */
  readonly askToRemove: (todos: readonly Todo[]) => Promise<boolean>;
}

/** Deletes the selected todos that are not locked, after asking. With none left to delete, it says why instead. */
async function remove(commandId: string, selected: readonly Todo[], calls: TodoBulkCalls): Promise<GridCommandResult> {
  if (splitLocked(selected).free.length === 0) return gridRejected(commandId, describeSkipped(selected.length));
  const isRemoved = await calls.askToRemove(selected);
  // A refusal keeps the selection, so the admin can try again; the bar's "Try again" asks once more.
  return isRemoved ? gridApplied(commandId) : gridRejected(commandId, KEPT_REASON);
}

/**
 * Runs one bulk action on the selected todos. Those that are locked are left out, and the API is not asked for a change
 * that would change nothing. A change is applied once it is sent: the cache shows it at once, and a failure is a toast.
 */
export function runTodoBulkAction(command: GridBulkActionCommand, calls: TodoBulkCalls): Promise<GridCommandResult> {
  const { commandId, actionId, target } = command;
  const selected = todosOfTarget(target, calls.shown);
  if (selected === null) return Promise.resolve(gridRejected(commandId, ONLY_SHOWN_REASON));

  const { free, locked } = splitLocked(selected);
  switch (actionId) {
    case TODO_BULK_ACTION.done: {
      const open = splitLocked(selected.filter(({ done }): boolean => !done));
      calls.markDone(open.free);
      reportSkipped(open.locked.length);
      return Promise.resolve(gridApplied(commandId));
    }
    case TODO_BULK_ACTION.lock:
      calls.setLocked(free, true);
      return Promise.resolve(gridApplied(commandId));
    case TODO_BULK_ACTION.unlock:
      calls.setLocked(locked, false);
      return Promise.resolve(gridApplied(commandId));
    default:
      // The one action left: delete.
      return remove(commandId, selected, calls);
  }
}
