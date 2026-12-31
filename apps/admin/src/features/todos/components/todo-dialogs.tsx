import type { Todo } from "@repo/contracts";
import { AlertDialog, AlertDialogContent } from "@repo/ui/components/alert-dialog";
import { Dialog, DialogContent } from "@repo/ui/components/dialog";
import { restoreStrandedFocus } from "@repo/ui/lib/core/restore-stranded-focus";
import { type JSX, type RefObject, useRef } from "react";

import { EditTodo } from "./edit-todo";
import { RemoveTodo } from "./remove-todo";
import { TodoDetails } from "./todo-details";
import type { TodoAction } from "./todo-row";

/** What was opened last. It stays after closing, so that the dialog does not go blank while it fades out. */
export interface OpenedTodo {
  readonly action: TodoAction;
  readonly todo: Todo;
}

interface TodoDialogsProps {
  readonly opened: OpenedTodo;
  readonly isOpen: boolean;
  readonly onClose: () => void;
  /** Receives the focus when the button that opened the dialog is gone with its row. */
  readonly fallbackFocus: RefObject<HTMLElement | null>;
}

/**
 * The dialogs of the list. They are outside its rows, because a row can disappear while its dialog is open. Nothing
 * inside them opens them, so whenever they ask for a change of `open`, it is to close.
 */
export function TodoDialogs({ opened: { action, todo }, isOpen, onClose, fallbackFocus }: TodoDialogsProps): JSX.Element {
  const isRemoved = useRef(false);

  if (action === "remove") {
    return (
      <AlertDialog open={isOpen} onOpenChange={onClose}>
        <AlertDialogContent
          severity="critical"
          size="sm"
          className="w-[calc(100%-2rem)]"
          // `true` returns the focus to where it came from.
          finalFocus={(): HTMLElement | null | true => (isRemoved.current ? fallbackFocus.current : true)}
        >
          <RemoveTodo
            todo={todo}
            onDone={(): void => {
              isRemoved.current = true;
              onClose();
            }}
          />
        </AlertDialogContent>
      </AlertDialog>
    );
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent
        finalFocus={(): true => {
          // After the focus was returned, which fails when the row no longer matches the filter.
          setTimeout((): void => restoreStrandedFocus(fallbackFocus.current));
          return true;
        }}
      >
        {action === "edit" ? <EditTodo todo={todo} onDone={onClose} /> : <TodoDetails todo={todo} />}
      </DialogContent>
    </Dialog>
  );
}
