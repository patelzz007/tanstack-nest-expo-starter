// How the screens of the todos tell the person about changes made together that were not saved.
import { toastMessage } from "@repo/ui/components/toast";

import type { FailedChanges } from "../application/report-failures";

/** Says in one toast how many of the changes were not saved, and why the first was not. */
export function toastFailedChanges({ attempted, failed, reason }: FailedChanges): void {
  toastMessage.error({
    title: attempted === 1 ? "Your change was not saved" : `${failed} of ${attempted} changes were not saved`,
    description: reason,
  });
}
