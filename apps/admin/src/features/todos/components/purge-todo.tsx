import type { TrashedTodo } from "@repo/contracts/admin";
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

import { usePurgeTodo } from "../application/admin-commands";

interface PurgeTodoProps {
  readonly todo: TrashedTodo;
  readonly isOpen: boolean;
  readonly onClose: () => void;
  /** Receives the focus after deleting, because the button that opened the dialog is gone with the todo. */
  readonly fallbackFocus: RefObject<HTMLElement | null>;
}

/** Asks before deleting a todo for good, because nothing brings it back. */
export function PurgeTodo({ todo, isOpen, onClose, fallbackFocus }: PurgeTodoProps): JSX.Element {
  const { run } = usePurgeTodo();
  const isPurged = useRef(false);

  return (
    <AlertDialog open={isOpen} onOpenChange={onClose}>
      <AlertDialogContent
        severity="critical"
        size="sm"
        className="w-[calc(100%-2rem)]"
        // `true` returns the focus to where it came from.
        finalFocus={(): HTMLElement | null | true => (isPurged.current ? fallbackFocus.current : true)}
      >
        <AlertDialogHeader align="start">
          <AlertDialogTitle className="wrap-anywhere">Delete “{todo.title}” for good?</AlertDialogTitle>
          <AlertDialogDescription>
            It leaves the trash and cannot be brought back. Its title stays in the activity.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="mt-5 max-sm:*:w-full">
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction
            severity="critical"
            onConfirm={(): void => {
              isPurged.current = true;
              run({ id: todo.id });
              onClose();
            }}
          >
            Delete for good
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
