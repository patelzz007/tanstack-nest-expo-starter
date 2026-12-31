import { type JSX, useCallback, useRef, useState } from "react";

import { useLiveTodos } from "./application/todo-queries";
import { AddTodo } from "./components/add-todo";
import { LiveStatus } from "./components/live-status";
import { type OpenedTodo, TodoDialogs } from "./components/todo-dialogs";
import type { OpenTodo } from "./components/todo-row";
import { TodoTable } from "./components/todo-table";
import type { TodosSearch } from "./models/todos-search";

export interface TodosScreenProps {
  /** What narrows, sorts and pages the todos, as it stands in the address. */
  readonly filters: TodosSearch;
  /** Writes it to the address. `isTyping` is true for one of many changes, which are one step for the Back button. */
  readonly onFiltersChange: (filters: TodosSearch, isTyping: boolean) => void;
}

/** The todos page: add, find, view, edit, mark and delete todos, while the list follows what others do. */
export function TodosScreen({ filters, onFiltersChange }: TodosScreenProps): JSX.Element {
  const { status } = useLiveTodos();
  const [opened, setOpened] = useState<OpenedTodo>();
  const [isOpen, setIsOpen] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const open = useCallback<OpenTodo>((action, todo): void => {
    setOpened({ action, todo });
    setIsOpen(true);
  }, []);

  return (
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
      <TodoTable search={filters} onSearchChange={onFiltersChange} onOpen={open} fallbackFocus={heading} />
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
  );
}
