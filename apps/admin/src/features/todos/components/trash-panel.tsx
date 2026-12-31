import type { TrashedTodo } from "@repo/contracts/admin";
import { AnalyticsPanel } from "@repo/ui/components/analytics-panel";
import { Button } from "@repo/ui/components/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@repo/ui/components/empty";
import { ArchiveRestore, Trash2 } from "lucide-react";
import { type JSX, useRef, useState } from "react";

import { useRestoreTodo } from "../application/admin-commands";
import { useTrash } from "../application/admin-queries";
import { ListSkeleton } from "./list-skeleton";
import { LoadError } from "./load-error";
import { MoreButton } from "./more-button";
import { PurgeTodo } from "./purge-todo";
import { TimeAgo } from "./time-ago";
import { TodoStatus } from "./todo-row";

interface TrashedRowProps {
  readonly todo: TrashedTodo;
  readonly onRestore: (todo: TrashedTodo) => void;
  readonly onPurge: (todo: TrashedTodo) => void;
}

/** A deleted todo and what can be done with it. */
function TrashedRow({ todo, onRestore, onPurge }: TrashedRowProps): JSX.Element {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 py-3 first:pt-0 last:pb-0">
      <div className="min-w-0 flex-1 basis-56 text-sm">
        <p className="font-medium wrap-anywhere">{todo.title}</p>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-muted-foreground">
          <TodoStatus done={todo.done} />
          <span>
            Deleted <TimeAgo epochMs={todo.deletedAt} />
          </span>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" aria-label={`Restore ${todo.title}`} onClick={(): void => onRestore(todo)}>
          <ArchiveRestore aria-hidden="true" />
          Restore
        </Button>
        <Button
          variant="outline"
          className="text-destructive"
          aria-label={`Delete for good: ${todo.title}`}
          onClick={(): void => onPurge(todo)}
        >
          <Trash2 aria-hidden="true" />
          Delete for good
        </Button>
      </div>
    </li>
  );
}

/** The deleted todos, to restore or to delete for good. */
export function TrashPanel(): JSX.Element {
  const trash = useTrash();
  const { data, error, isFetching, hasNextPage, refetch } = trash;
  const { run: restore } = useRestoreTodo();
  const [purging, setPurging] = useState<TrashedTodo>();
  const [isPurging, setIsPurging] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  // Without todos, although there are more: all that were fetched have just left, and the next are on their way.
  const isIncomplete = data === undefined ? error === null : data.length === 0 && hasNextPage;

  return (
    <AnalyticsPanel title="Trash" description="Todos that anyone deleted. The API keeps the latest 1000 until it restarts.">
      {/* Receives the focus when the row that had it is gone. */}
      <div ref={list} tabIndex={-1} role="group" aria-label="Deleted todos" className="flex flex-col gap-4 outline-none">
        {error === null ? null : (
          <LoadError
            title={data === undefined ? "The trash could not be loaded" : "The trash may be out of date"}
            error={error}
            isRetrying={isFetching}
            onRetry={(): void => void refetch()}
          />
        )}
        {isIncomplete ? <ListSkeleton label="Loading the trash…" /> : null}
        {data?.length === 0 && !hasNextPage ? (
          <Empty className="p-6">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Trash2 aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>The trash is empty</EmptyTitle>
              <EmptyDescription>A deleted todo waits here, so that you can restore it.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : null}
        {data === undefined || data.length === 0 ? null : (
          <ul className="flex flex-col divide-y">
            {data.map((todo): JSX.Element => (
              <TrashedRow
                key={todo.id}
                todo={todo}
                onRestore={({ id }): void => {
                  restore({ id });
                  list.current?.focus();
                }}
                onPurge={(chosen): void => {
                  setPurging(chosen);
                  setIsPurging(true);
                }}
              />
            ))}
          </ul>
        )}
        <MoreButton list={trash}>Show earlier deletions</MoreButton>
      </div>
      {purging === undefined ? null : (
        <PurgeTodo
          key={purging.id}
          todo={purging}
          isOpen={isPurging}
          onClose={(): void => setIsPurging(false)}
          fallbackFocus={list}
        />
      )}
    </AnalyticsPanel>
  );
}
