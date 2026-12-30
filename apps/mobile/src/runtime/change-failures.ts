import type { ChangeFailure } from "@repo/query";

import { TOAST_DURATION_MS } from "../features/toast/toast-host";
import { todoFailureTitle } from "../features/todos/todo-failures";
import { countLabel } from "../lib/count-label";

/** The most reasons one message names. */
export const MAX_REASONS = 3;

/** Shows a message in the place of the one before it. */
type ShowFailure = (message: string, options: { readonly title: string }) => void;

/**
 * Tells the person about changes that failed. The phone shows one toast at a time, and after a time offline several
 * changes can be refused within a second, so a failure is added to the message that is still on screen.
 */
export function createFailureReport(show: ShowFailure): (failure: ChangeFailure) => void {
  let count = 0;
  let shownAt = 0;
  let reasons = new Set<string>();

  return ({ error, mutationKey }): void => {
    const now = Date.now();
    if (now - shownAt >= TOAST_DURATION_MS.error) {
      count = 0;
      reasons = new Set();
    }
    // A change is keyed by its endpoint, such as `["todos", "update"]`; one without a key has no name.
    const title = todoFailureTitle((mutationKey ?? []).join("."));
    count += 1;
    shownAt = now;
    reasons.add(`${title}: ${error.message}`);
    if (count === 1) return show(error.message, { title });

    const lines = [...reasons].slice(0, MAX_REASONS);
    const message = [...lines, ...(reasons.size > MAX_REASONS ? ["…"] : [])].join("\n");
    show(message, { title: `${countLabel(count, "change")} were not saved` });
  };
}
