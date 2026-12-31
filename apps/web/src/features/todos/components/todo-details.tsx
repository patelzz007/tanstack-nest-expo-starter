import type { Todo } from "@repo/contracts";
import { DialogDescription, DialogHeader, DialogTitle } from "@repo/ui/components/dialog";
import type { JSX } from "react";

import { useTodo } from "../application/todo-queries";
import { isLocked, LOCKED_REASON } from "../utils/locked-todos";
import { LoadError } from "./load-error";

/** A moment in the visitor's own language and time zone. The server knows neither, so this is only for the browser. */
function formatMoment(epochMs: number): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(epochMs);
}

/**
 * Everything about one todo. It is fetched when the dialog opens and not on the server; until the answer is there, the
 * todo is shown as the list has it.
 */
export function TodoDetails({ todo }: { readonly todo: Todo }): JSX.Element {
  const { data = todo, error, isFetching, refetch } = useTodo(todo.id);
  const facts = [
    { name: "Status", value: data.done ? "Done" : "To do" },
    { name: "Added", value: formatMoment(data.createdAt) },
    { name: "Last changed", value: formatMoment(data.updatedAt) },
  ];

  return (
    <>
      <DialogHeader>
        <DialogTitle className="pe-8 leading-snug break-words">{data.title}</DialogTitle>
        <DialogDescription>{isLocked(data) ? LOCKED_REASON : "Details of this todo"}</DialogDescription>
      </DialogHeader>
      {error === null ? null : (
        <LoadError
          title={error.code === "NOT_FOUND" ? "This todo was deleted" : "The details could not be loaded"}
          error={error}
          isRetrying={isFetching}
          onRetry={(): void => void refetch()}
        />
      )}
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
        {facts.map(({ name, value }): JSX.Element => (
          <div key={name} className="contents">
            <dt className="text-muted-foreground">{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
