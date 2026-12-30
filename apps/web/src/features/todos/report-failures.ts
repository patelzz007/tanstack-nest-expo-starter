import type { RequestError } from "@repo/query";
import { toastMessage } from "@repo/ui/components/toast";

/**
 * Waits for changes that were made together, and says in one message how many of them were not saved and why the first
 * was not. Each of them reporting its own failure would fill the screen.
 */
export async function reportTogether<TOutput>(changes: readonly Promise<TOutput>[]): Promise<void> {
  const reasons: string[] = [];
  await Promise.all(
    changes.map(async (change): Promise<void> => {
      await change.catch(({ message }: RequestError): void => void reasons.push(message));
    }),
  );

  const [description] = reasons;
  if (description === undefined) return;
  toastMessage.error({
    title: changes.length === 1 ? "Your change was not saved" : `${reasons.length} of ${changes.length} changes were not saved`,
    description,
  });
}
