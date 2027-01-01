import type { GridUrlState } from "@repo/ui-kit-logic";
import { type JSX, useCallback, useRef, useState } from "react";

import { TodoGridReloadContext, useTodoGridRevision } from "./application/todo-grid";
import { useLiveTodos } from "./application/todo-queries";
import { AddTodo } from "./components/add-todo";
import { LiveStatus } from "./components/live-status";
import { type OpenedTodo, TodoDialogs } from "./components/todo-dialogs";
import type { OpenTodo } from "./components/todo-row";
import { TodoTable } from "./components/todo-table";
import { useFocusFallback } from "./hooks/use-focus-fallback";

export interface TodosScreenProps {
  /** The address bar, where the table keeps what narrows, sorts and pages the todos. */
  readonly address: GridUrlState;
}

/** The todos page: add, find, view, edit, mark and delete todos, while the list follows what others do. */
export function TodosScreen({ address }: TodosScreenProps): JSX.Element {
  const { revision, reload } = useTodoGridRevision();
  const { status } = useLiveTodos(reload);
  const [opened, setOpened] = useState<OpenedTodo>();
  const [isOpen, setIsOpen] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const table = useRef<HTMLDivElement>(null);
  useFocusFallback(table, heading);
  const open = useCallback<OpenTodo>((action, todo): void => {
    setOpened({ action, todo });
    setIsOpen(true);
  }, []);

  return (
    <TodoGridReloadContext.Provider value={reload}>
      <div className="flex flex-col gap-6">
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold outline-none">
            Todos
          </h1>
          <LiveStatus status={status} />
          <p className="basis-full text-sm text-muted-foreground">
            One list for everyone. It goes back to its first state when the API restarts.
          </p>
        </header>
        <AddTodo />
        <div ref={table}>
          <TodoTable address={address} revision={revision} onOpen={open} />
        </div>
        {opened === undefined ? null : (
          <TodoDialogs
            key={opened.todo.id}
            opened={opened}
            isOpen={isOpen}
            onClose={(): void => setIsOpen(false)}
            fallbackFocus={heading}
          />
        )}
      </div>
    </TodoGridReloadContext.Provider>
  );
}
