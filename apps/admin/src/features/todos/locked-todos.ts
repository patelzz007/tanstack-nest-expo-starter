import type { Todo } from "@repo/contracts";
import { toastMessage } from "@repo/ui/components/toast";

/** Why a todo cannot be saved or deleted, in a dialog that was open when someone locked it. */
export const LOCKED_REASON = "This todo is locked. Unlock it to change or delete it.";

/** Todos that were selected together, by whether they can be changed. */
export interface SelectedTodos {
  readonly free: readonly Todo[];
  readonly locked: readonly Todo[];
}

/**
 * Sets the locked todos apart, so that a change to several is not tried in vain. The lock is shown as a capability: the
 * API refuses to change or delete a locked todo, also for an admin, whatever a screen allows.
 */
export function splitLocked(todos: readonly Todo[]): SelectedTodos {
  return {
    free: todos.filter(({ locked }): boolean => locked !== true),
    locked: todos.filter(({ locked }): boolean => locked === true),
  };
}

/** Says that some of the selected todos stay as they are. */
export function describeSkipped(count: number): string {
  return count === 1
    ? "1 locked todo is skipped. Unlock it first to include it."
    : `${count} locked todos are skipped. Unlock them first to include them.`;
}

/** Tells the admin that a change to several todos left the locked ones out. */
export function reportSkipped(count: number): void {
  if (count > 0) toastMessage.info({ title: "Locked todos stay as they are", description: describeSkipped(count) });
}
