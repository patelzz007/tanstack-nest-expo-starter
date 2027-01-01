import type { Todo } from "@repo/contracts";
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

/** Whether a todo is done, to read at a glance. */
export function TodoStatus({ done }: { readonly done: boolean }): JSX.Element {
  return (
    <StatusBadge tone={done ? "success" : "warning"} className="gap-1">
      {done ? <CircleCheck aria-hidden="true" /> : <CircleDashed aria-hidden="true" />}
      {done ? "Done" : "To do"}
    </StatusBadge>
  );
}

/**
 * The title of a todo, as plain text behind a lock when the todo is locked: its cell edits it in place, and the row's
 * View opens its details. `title` is what the cell shows, which is the new title while its save is on its way.
 */
export function TodoTitle({ todo, title }: TodoProps & { readonly title: string }): JSX.Element {
  return (
    <span className="flex max-w-full min-w-0 items-center gap-1.5">
      {isLocked(todo) ? <TodoLock /> : null}
      <span
        data-slot="todo-title"
        className={`min-w-0 wrap-anywhere ${todo.done ? "text-muted-foreground line-through" : "text-foreground"}`}
      >
        {title}
      </span>
    </span>
  );
}
