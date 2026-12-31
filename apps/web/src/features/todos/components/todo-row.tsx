import type { Todo } from "@repo/contracts";
import { Button } from "@repo/ui/components/button";
import { StatusBadge } from "@repo/ui/components/status-badge";
import { CircleCheck, CircleDashed, Pencil, Trash2 } from "lucide-react";
import type { JSX } from "react";

import { isLocked, LOCKED_REASON } from "../utils/locked-todos";
import { TodoLock } from "./todo-lock";
import { TodoMoment } from "./todo-moment";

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

/** Marks a todo as done, or as not done. */
export type MarkTodo = (todo: Todo, done: boolean) => void;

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

/** What pressing the button does to a todo. */
function markLabel({ done }: Todo): string {
  return done ? "Mark as not done" : "Mark as done";
}

/** A moment of a todo with its name, on a card. */
function CardMoment({ name, epochMs }: { readonly name: string; readonly epochMs: number }): JSX.Element {
  return (
    <div className="flex flex-wrap justify-between gap-x-3">
      <dt className="text-muted-foreground">{name}</dt>
      <dd>
        <TodoMoment epochMs={epochMs} />
      </dd>
    </div>
  );
}

interface TodoCardProps extends OpenableTodoProps {
  readonly onMark: MarkTodo;
}

/** What can be done to a todo, as buttons on its card. */
function CardActions({ todo, onOpen, onMark }: TodoCardProps): JSX.Element {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-1 gap-y-2 border-t pt-3">
      <Button
        variant="outline"
        className="px-2.5"
        aria-label={`${markLabel(todo)}: ${todo.title}`}
        onClick={(): void => onMark(todo, !todo.done)}
      >
        {markLabel(todo)}
      </Button>
      <div className="ms-auto flex gap-1">
        <Button variant="outline" size="icon" aria-label={`Edit ${todo.title}`} onClick={(): void => onOpen("edit", todo)}>
          <Pencil aria-hidden="true" />
        </Button>
        <Button
          variant="outline"
          size="icon"
          className="text-destructive"
          aria-label={`Delete ${todo.title}`}
          onClick={(): void => onOpen("remove", todo)}
        >
          <Trash2 aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

/** One todo as a card, where a table does not fit. A locked one says why it has no buttons. */
export function TodoCard({ todo, onOpen, onMark }: TodoCardProps): JSX.Element {
  return (
    <div className="rounded-lg border bg-card p-3">
      <div className="flex items-start justify-between gap-3">
        <TodoTitle todo={todo} onOpen={onOpen} />
        <span className="mt-0.5 shrink-0">
          <TodoStatus done={todo.done} />
        </span>
      </div>
      <dl className="mt-2 grid gap-1 text-sm">
        <CardMoment name="Added" epochMs={todo.createdAt} />
        <CardMoment name="Changed" epochMs={todo.updatedAt} />
      </dl>
      {isLocked(todo) ? (
        <p className="mt-3 border-t pt-3 text-sm text-muted-foreground">{LOCKED_REASON}</p>
      ) : (
        <CardActions todo={todo} onOpen={onOpen} onMark={onMark} />
      )}
    </div>
  );
}
