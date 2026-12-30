// How the commands of the todos feature report failures that belong together.
import { collectFailures } from "@repo/query";
import { toastMessage } from "@repo/ui/components/toast";

/**
 * Waits for changes that were made together, and says in one message how many of them were not saved and why the first
 * was not. Each of them reporting its own failure would fill the screen.
 */
export async function reportTogether<TOutput>(changes: readonly Promise<TOutput>[]): Promise<void> {
  const failures = await collectFailures(changes);
  const [first] = failures;
  if (first === undefined) return;

  toastMessage.error({
    title: changes.length === 1 ? "Your change was not saved" : `${failures.length} of ${changes.length} changes were not saved`,
    description: first.message,
  });
}
