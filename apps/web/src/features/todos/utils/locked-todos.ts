import type { Todo } from "@repo/contracts";

/** Why a todo cannot be edited, marked or deleted here. */
export const LOCKED_REASON = "This todo is locked. Only an administrator can change or delete it.";

/**
 * Whether an administrator has locked a todo. It is shown as a capability, so that nobody tries in vain: the API refuses
 * a change to a locked todo whatever a screen allows.
 */
export function isLocked({ locked = false }: Todo): boolean {
  return locked;
}
