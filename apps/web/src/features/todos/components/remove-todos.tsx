import type { Todo } from "@repo/contracts";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@repo/ui/components/alert-dialog";
import { type JSX, type RefObject, useRef } from "react";

import { useRemoveTodos } from "../application/todo-commands";
import { toastFailedChanges } from "../utils/failed-changes";
import { countLocked, isLocked } from "../utils/locked-todos";

interface RemoveTodosProps {
  /** The selected todos that are still there, as they are now. The locked ones among them are left alone. */
  readonly todos: readonly Todo[];
  readonly isOpen: boolean;
  readonly onClose: () => void;
  /** Called once the todos are being deleted. */
  readonly onRemoved: () => void;
  /** Receives the focus unless the todos are kept, because the button that opened the dialog is gone with the selection. */
  readonly fallbackFocus: RefObject<HTMLElement | null>;
}

/** What the dialog asks. */
function titleOf(count: number): string {
  if (count === 0) return "Nothing to delete";
  return count === 1 ? "Delete 1 todo?" : `Delete ${count} todos?`;
}

/** What is about to happen, or that nothing can: every todo may have been deleted or locked since the dialog was opened. */
function describeRemoval(count: number, lockedCount: number): string {
  if (count === 0 && lockedCount === 0) return "The selected todos are no longer in the list.";
  if (count === 0) return "The selected todos are locked. Only an administrator can delete them.";

  const consequence = "What you delete is gone for everyone. Only an administrator can bring it back.";
  return lockedCount === 0 ? consequence : `${consequence} ${countLocked(lockedCount)} will not be deleted.`;
}

/** Asks before deleting the todos that were selected, because only an administrator can bring them back. */
export function RemoveTodos({ todos, isOpen, onClose, onRemoved, fallbackFocus }: RemoveTodosProps): JSX.Element {
  const { run } = useRemoveTodos(toastFailedChanges);
  const isKept = useRef(false);
  const unlocked = todos.filter((todo): boolean => !isLocked(todo));

  return (
    <AlertDialog
      open={isOpen}
      onOpenChange={(): void => {
        // Without any left, there is no selection to go back to.
        isKept.current = todos.length > 0;
        onClose();
      }}
    >
      <AlertDialogContent
        severity="critical"
        size="sm"
        className="w-[calc(100%-2rem)]"
        // `true` returns the focus to where it came from.
        finalFocus={(): HTMLElement | null | true => (isKept.current ? true : fallbackFocus.current)}
      >
        <AlertDialogHeader align="start">
          <AlertDialogTitle>{titleOf(unlocked.length)}</AlertDialogTitle>
          <AlertDialogDescription aria-live="polite">
            {describeRemoval(unlocked.length, todos.length - unlocked.length)}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="mt-5 max-sm:*:w-full">
          <AlertDialogCancel>Keep them</AlertDialogCancel>
          <AlertDialogAction
            severity="critical"
            disabled={unlocked.length === 0}
            onConfirm={(): void => {
              run(unlocked);
              onRemoved();
              onClose();
            }}
          >
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
