// How the commands of the todos feature report failures that belong together. The words are the screens': each passes in
// how to tell the person, so that this layer knows no toast.
import { collectFailures } from "@repo/query";

/** Changes that were made together, of which at least one was not saved. */
export interface FailedChanges {
  /** How many changes were made together. */
  readonly attempted: number;
  /** How many of them were not saved. */
  readonly failed: number;
  /** Why the first to fail was not saved, in the API's words. */
  readonly reason: string;
}

/** Tells the person, in one message, about changes made together that were not saved. A screen supplies it. */
export type ReportFailedChanges = (failure: FailedChanges) => void;

/**
 * Waits for changes that were made together and, if any of them was not saved, tells `report` once. Each of them
 * reporting its own failure would fill the screen.
 */
export async function reportTogether<TOutput>(changes: readonly Promise<TOutput>[], report: ReportFailedChanges): Promise<void> {
  const failures = await collectFailures(changes);
  const [first] = failures;
  if (first === undefined) return;

  report({ attempted: changes.length, failed: failures.length, reason: first.message });
}
