import type { Todo } from "@repo/contracts";
import { toastMessage } from "@repo/ui/components/toast";
import { Lock } from "lucide-react";
import type { JSX } from "react";

/** Why a todo cannot be edited, marked or deleted here. */
export const LOCKED_REASON = "This todo is locked. Only an administrator can change or delete it.";

/**
 * Whether an administrator has locked a todo. It is shown as a capability, so that nobody tries in vain: the API refuses
 * a change to a locked todo whatever a screen allows.
 */
export function isLocked({ locked = false }: Todo): boolean {
  return locked;
}

/** How many locked todos there are, in words. */
export function countLocked(count: number): string {
  return count === 1 ? "1 locked todo" : `${count} locked todos`;
}

/** Says that some of the selected todos were left as they are. Without locked ones among them it says nothing. */
export function reportSkipped(count: number, change: "changed" | "deleted"): void {
  if (count === 0) return;

  toastMessage.warning({
    title: `${countLocked(count)} ${count === 1 ? "was" : "were"} not ${change}`,
    description: "Only an administrator can change or delete a locked todo.",
  });
}

/** The lock in front of the title of a locked todo. */
export function TodoLock(): JSX.Element {
  return (
    <span role="img" aria-label="Locked" title={LOCKED_REASON} className="shrink-0 text-muted-foreground">
      <Lock aria-hidden="true" className="size-4" />
    </span>
  );
}
