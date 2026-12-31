import { type JSX, useCallback, useRef, useState } from "react";

import type { TodosSearch } from "../models/todos-search";
import { AddTodo } from "./add-todo";
import { type OpenedTodo, TodoDialogs } from "./todo-dialogs";
import type { OpenTodo } from "./todo-row";
import { TodoTable } from "./todo-table";

interface ListPanelProps {
  /** What narrows, sorts and pages the todos, as it stands in the address. */
  readonly filters: TodosSearch;
  /** Writes it to the address. `isTyping` is true for one of many changes, which are one step for the Back button. */
  readonly onFiltersChange: (filters: TodosSearch, isTyping: boolean) => void;
}

/** The todos themselves: add, find, view, edit, mark, lock, export and delete them. */
export function ListPanel({ filters, onFiltersChange }: ListPanelProps): JSX.Element {
  const [opened, setOpened] = useState<OpenedTodo>();
  const [isOpen, setIsOpen] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const open = useCallback<OpenTodo>((action, todo): void => {
    setOpened({ action, todo });
    setIsOpen(true);
  }, []);

  return (
    <div className="flex flex-col gap-6">
      {/* The tab names the list for the eye. This also receives the focus when the row that had it is gone. */}
      <h2 ref={heading} tabIndex={-1} className="sr-only">
        All todos
      </h2>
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
