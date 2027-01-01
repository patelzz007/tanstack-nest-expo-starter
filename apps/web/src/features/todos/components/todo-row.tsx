import type { Todo } from "@repo/contracts";
import { Button } from "@repo/ui/components/button";
import { StatusBadge } from "@repo/ui/components/status-badge";
import { CircleCheck, CircleDashed } from "lucide-react";
import type { JSX } from "react";

import { isLocked } from "../utils/locked-todos";
import { TodoLock } from "./todo-lock";

/** What a row can open. */
export type TodoAction = "view" | "edit" | "remove";

/** Opens one of the dialogs for a todo. */
export type OpenTodo = (action: TodoAction, todo: Todo) => void;

interface TodoProps {
  readonly todo: Todo;
}

interface OpenableTodoProps extends TodoProps {
  readonly onOpen: OpenTodo;
}

/** Whether a todo is done, to read at a glance. */
export function TodoStatus({ done }: { readonly done: boolean }): JSX.Element {
  return (
    <StatusBadge tone={done ? "success" : "warning"} className="gap-1">
      {done ? <CircleCheck aria-hidden="true" /> : <CircleDashed aria-hidden="true" />}
      {done ? "Done" : "To do"}
    </StatusBadge>
  );
}

/** The title of a todo, which opens its details, behind a lock when the todo is locked. */
export function TodoTitle({ todo, onOpen }: OpenableTodoProps): JSX.Element {
  return (
    <span className="flex max-w-full min-w-0 items-center gap-1.5">
      {isLocked(todo) ? <TodoLock /> : null}
      <Button
        variant="link"
        className={`h-auto min-h-6 max-w-full min-w-0 shrink justify-start px-0 py-0 text-start whitespace-normal ${
          todo.done ? "text-muted-foreground line-through" : "text-foreground"
        }`}
        onClick={(): void => onOpen("view", todo)}
      >
        <span className="min-w-0 wrap-anywhere">
          {todo.title}
          <span className="sr-only">, show details</span>
        </span>
      </Button>
    </span>
  );
}
