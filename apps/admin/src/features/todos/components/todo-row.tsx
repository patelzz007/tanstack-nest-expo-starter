import type { Todo } from "@repo/contracts";
import { StatusBadge } from "@repo/ui/components/status-badge";
import { CircleCheck, CircleDashed, Lock } from "lucide-react";
import type { JSX } from "react";

/** What a row can open. */
export type TodoAction = "view" | "edit" | "remove";

/** Opens one of the dialogs for a todo. */
export type OpenTodo = (action: TodoAction, todo: Todo) => void;

interface TodoProps {
  readonly todo: Todo;
}

/** Marks a todo as done, or as not done. */
export type MarkTodo = (todo: Todo, done: boolean) => void;

/** Locks a todo, so that nobody can change or delete it, or unlocks it. */
export type LockTodo = (todo: Todo, locked: boolean) => void;

/** Whether a todo is done, to read at a glance. */
export function TodoStatus({ done }: { readonly done: boolean }): JSX.Element {
  return (
    <StatusBadge tone={done ? "success" : "warning"} className="gap-1">
      {done ? <CircleCheck aria-hidden="true" /> : <CircleDashed aria-hidden="true" />}
      {done ? "Done" : "To do"}
    </StatusBadge>
  );
}

/** Whether a todo is done, and whether it is locked. */
export function TodoMarks({ todo }: TodoProps): JSX.Element {
  return (
    <span className="inline-flex shrink-0 items-center gap-1">
      <TodoStatus done={todo.done} />
      {todo.locked ? (
        <StatusBadge tone="info" className="gap-1">
          <Lock aria-hidden="true" />
          Locked
        </StatusBadge>
      ) : null}
    </span>
  );
}

/**
 * The title of a todo, as plain text: its cell edits it in place, and the row's View opens its details. `title` is what
 * the cell shows, which is the new title while its save is on its way.
 */
export function TodoTitle({ todo, title }: TodoProps & { readonly title: string }): JSX.Element {
  return (
    <span
      data-slot="todo-title"
      className={`min-w-0 wrap-anywhere ${todo.done ? "text-muted-foreground line-through" : "text-foreground"}`}
    >
      {title}
    </span>
  );
}
