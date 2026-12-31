import type { Todo } from "@repo/contracts";
import {
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@repo/ui/components/alert-dialog";
import type { JSX } from "react";

import { useRemoveTodo } from "../application/todo-commands";
import { useIsLocked } from "../application/todo-queries";
import { LOCKED_REASON } from "../utils/locked-todos";

interface RemoveTodoProps {
  readonly todo: Todo;
  readonly onDone: () => void;
}

/** Asks before deleting a todo, because it disappears for everyone at once. */
export function RemoveTodo({ todo, onDone }: RemoveTodoProps): JSX.Element {
  const { run } = useRemoveTodo();
  const isLocked = useIsLocked(todo);

  return (
    <>
      <AlertDialogHeader align="start">
        <AlertDialogTitle className="wrap-anywhere">Delete “{todo.title}”?</AlertDialogTitle>
        <AlertDialogDescription aria-live="polite">
          {isLocked ? LOCKED_REASON : "It disappears for everyone. You can restore it from the trash."}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter className="mt-5 max-sm:*:w-full">
        <AlertDialogCancel>Keep it</AlertDialogCancel>
        <AlertDialogAction
          severity="critical"
          disabled={isLocked}
          onConfirm={(): void => {
            run({ id: todo.id });
            onDone();
          }}
        >
          Delete
        </AlertDialogAction>
      </AlertDialogFooter>
    </>
  );
}
