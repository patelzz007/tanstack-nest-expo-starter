import type { Todo } from "@repo/contracts";
import { AlertDialog } from "@repo/ui-native/components/alert-dialog";
import { type ReactElement, useCallback, useState } from "react";

import { useRemoveTodo } from "../application/todo-commands";
import { LOCKED_REASON } from "../utils/locked-reason";

export interface DeleteTodoProps {
  readonly todo: Todo;
  /** Draws the button that asks. A row has room for an icon only. */
  readonly renderButton: (ask: () => void) => ReactElement;
  readonly onDeleted?: () => void;
}

/**
 * A button that deletes a todo after asking, because only an administrator can bring it back. When the todo is locked
 * while the question is open, the answer can only be no.
 */
export function DeleteTodo({ todo, renderButton, onDeleted }: DeleteTodoProps): ReactElement {
  const { id, title, locked = false } = todo;
  const { run } = useRemoveTodo();
  const [isAsking, setIsAsking] = useState(false);
  const ask = useCallback((): void => setIsAsking(true), []);
  const cancel = useCallback((): void => setIsAsking(false), []);
  const confirm = useCallback((): void => {
    setIsAsking(false);
    run({ id });
    onDeleted?.();
  }, [id, onDeleted, run]);

  return (
    <>
      {renderButton(ask)}
      <AlertDialog
        visible={isAsking}
        title="Delete this todo?"
        description={locked ? `“${title}” is locked. ${LOCKED_REASON}` : `“${title}” is deleted for everyone.`}
        confirmLabel="Delete"
        cancelLabel="Keep it"
        confirmDisabled={locked}
        destructive
        onConfirm={confirm}
        onCancel={cancel}
        testID="delete-dialog"
      />
    </>
  );
}
