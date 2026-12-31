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
import { describeSkipped, type SelectedTodos, splitLocked } from "../utils/locked-todos";

interface RemoveTodosProps {
  /** The selected todos that are still there, as they are now. Those that are locked stay. */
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
function describeRemoval({ free, locked }: SelectedTodos): string {
  if (free.length === 0 && locked.length === 0) return "The selected todos are no longer in the list.";
  if (free.length === 0) return "The selected todos are locked. Unlock them to delete them.";

  const consequence = "What you delete disappears for everyone. You can restore it from the trash.";
  return locked.length === 0 ? consequence : `${consequence} ${describeSkipped(locked.length)}`;
}

/** Asks before deleting the todos that were selected, because they disappear for everyone at once. */
export function RemoveTodos({ todos, isOpen, onClose, onRemoved, fallbackFocus }: RemoveTodosProps): JSX.Element {
  const { run } = useRemoveTodos(toastFailedChanges);
  const selected = splitLocked(todos);
  const { free } = selected;
  const isKept = useRef(false);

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
          <AlertDialogTitle>{titleOf(free.length)}</AlertDialogTitle>
          <AlertDialogDescription aria-live="polite">{describeRemoval(selected)}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="mt-5 max-sm:*:w-full">
          <AlertDialogCancel>Keep them</AlertDialogCancel>
          <AlertDialogAction
            severity="critical"
            disabled={free.length === 0}
            onConfirm={(): void => {
              run(free);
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
