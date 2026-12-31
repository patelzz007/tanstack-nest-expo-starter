import type { Todo } from "@repo/contracts";
import {
  createLocalStorageDataTableStorage,
  DataTable,
  type DataTableColumnControls,
  type DataTableColumns,
  type DataTableEmptyState,
  type DataTableFilter,
  type DataTableLabelsOverride,
  type DataTablePaging,
  type DataTablePreferences,
  type DataTableQuery,
  type DataTableQueryChange,
  type DataTableRowAction,
  type DataTableSearch,
  type DataTableSelection,
  type DataTableSortingOptions,
  type DataTableStatus,
} from "@repo/ui/components/legacy/data-table";
import { useIsClient } from "@repo/ui/hooks/use-is-client";
import { CircleCheck, CircleDashed, Eye, ListTodo, Lock, Pencil, Trash2 } from "lucide-react";
import { type JSX, type RefObject, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";

import { useUpdateTodos } from "../application/todo-commands";
import { type TodoPageResult, useTodoPage } from "../application/todo-queries";
import { useMarkTodo } from "../hooks/use-mark-todo";
import { PAGE_SIZES, toOrder, type TodoOrder, toPageRequest, type TodosSearch, withoutDefaults } from "../models/todos-search";
import { toastFailedChanges } from "../utils/failed-changes";
import { isLocked, reportSkipped } from "../utils/locked-todos";
import { STATUS_FILTER, toTableQuery, withTableChange } from "../utils/table-query";
import { RemoveTodos } from "./remove-todos";
import { TodoMoment } from "./todo-moment";
import { TodoOrderSelect } from "./todo-order";
import { type MarkTodo, type OpenTodo, TodoCard, TodoStatus, TodoTitle } from "./todo-row";

/** The search box, which waits for a pause in typing. */
const SEARCH: DataTableSearch<Todo> = { keys: ["title"], debounceMs: 300 };
const FILTERS: readonly DataTableFilter[] = [
  {
    kind: "select",
    column: STATUS_FILTER.key,
    label: "Status",
    options: [
      { value: STATUS_FILTER.toDo, label: "To do" },
      { value: STATUS_FILTER.done, label: "Done" },
    ],
  },
];
/** A third press of a heading puts the todos back as they were fetched. */
const SORTING: DataTableSortingOptions = { cycle: "asc-desc-none" };
const PAGING: DataTablePaging = { pageSizeOptions: PAGE_SIZES };
const COLUMN_CONTROLS: DataTableColumnControls = { visibility: true, density: true };
const EMPTY_STATE: DataTableEmptyState = {
  icon: <ListTodo aria-hidden="true" />,
  title: "Nothing to do yet",
  description: "Add the first todo with the field above.",
};
const LABELS: DataTableLabelsOverride = {
  searchPlaceholder: "Search todos",
  searchAriaLabel: "Search todos",
  selectAllAriaLabel: "Select all todos on this page",
  selectRowAriaLabel: "Select todo",
  noResultsTitle: "No todo matches",
  noResultsDescription: "Try another word, or show all todos.",
  clearFilters: "Clear search and filter",
  showingResults: "{from} to {to} of {total} todos",
  loadingTableAriaLabel: "Loading todos…",
};

/**
 * The table turns into cards where it is narrower than 640 pixels. Cards have no headings to sort with, so there the
 * toolbar has a choice of order instead. Its last part, the menus for density and columns, does nothing for cards.
 */
const ONLY_WITH_CARDS = "@min-[640px]:hidden";
const NO_COLUMN_MENUS_WITH_CARDS = "@max-[640px]:[&_[data-slot=data-table-toolbar]>:last-child]:hidden";

const STORAGE = createLocalStorageDataTableStorage();
const PREFERENCES: DataTablePreferences = { key: "todos", storage: STORAGE };

/** The rows before the first answer. One array, because the table takes a new one for new rows. */
const NO_TODOS: readonly Todo[] = [];

/** Tells the table which todo a row is. */
function readId({ id }: Todo): string {
  return id;
}

/** What a screen reader calls the menu of a row. */
function nameMenu({ title }: Todo): string {
  return `Open the menu of ${title}`;
}

/** The columns of the table. Their IDs are what the API sorts by. */
function createColumns(onOpen: OpenTodo): DataTableColumns<Todo> {
  return [
    {
      accessorKey: "title",
      header: "Title",
      enableHiding: false,
      meta: { headerClassName: "w-full min-w-48" },
      cell: ({ row }): JSX.Element => <TodoTitle todo={row.original} onOpen={onOpen} />,
    },
    {
      accessorKey: "done",
      header: "Status",
      cell: ({ row }): JSX.Element => <TodoStatus done={row.original.done} />,
    },
    {
      accessorKey: "createdAt",
      header: "Added",
      cell: ({ row }): JSX.Element => <TodoMoment epochMs={row.original.createdAt} />,
    },
    {
      accessorKey: "updatedAt",
      header: "Last changed",
      cell: ({ row }): JSX.Element => <TodoMoment epochMs={row.original.updatedAt} />,
    },
  ];
}

/** The menu at the end of each row. A locked todo can only be viewed, and the menu says why. */
function createRowActions(onOpen: OpenTodo, onMark: MarkTodo): readonly DataTableRowAction<Todo>[] {
  return [
    {
      key: "view",
      label: "View",
      description: "Show everything about it",
      icon: <Eye className="size-4" />,
      onSelect: (todo): void => onOpen("view", todo),
      isAvailable: (todo): boolean => !isLocked(todo),
    },
    {
      key: "view-locked",
      label: "View",
      description: "Locked: only an administrator can change or delete it",
      icon: <Lock className="size-4" />,
      onSelect: (todo): void => onOpen("view", todo),
      isAvailable: isLocked,
    },
    {
      key: "edit",
      label: "Edit",
      description: "Change the title or the status",
      icon: <Pencil className="size-4" />,
      onSelect: (todo): void => onOpen("edit", todo),
      isAvailable: (todo): boolean => !isLocked(todo),
    },
    {
      key: "done",
      label: "Mark as done",
      description: "Nothing is left to do",
      icon: <CircleCheck className="size-4" />,
      tone: "green",
      onSelect: (todo): void => onMark(todo, true),
      isAvailable: (todo): boolean => !todo.done && !isLocked(todo),
    },
    {
      key: "not-done",
      label: "Mark as not done",
      description: "There is more to do",
      icon: <CircleDashed className="size-4" />,
      tone: "orange",
      onSelect: (todo): void => onMark(todo, false),
      isAvailable: (todo): boolean => todo.done && !isLocked(todo),
    },
    {
      key: "remove",
      label: "Delete",
      description: "Remove it for everyone",
      icon: <Trash2 className="size-4" />,
      tone: "destructive",
      onSelect: (todo): void => onOpen("remove", todo),
      isAvailable: (todo): boolean => !isLocked(todo),
    },
  ];
}

/**
 * The columns and the density that the visitor chose before, for the props of the table. The server does not know them, so
 * they are used once the page works. The table reads them only when it is made, so it is made anew if there are any.
 */
function useSavedChoices(): { readonly key: string; readonly preferences: DataTablePreferences | undefined } {
  const isClient = useIsClient();
  const hasSaved = useMemo((): boolean => isClient && STORAGE.read(PREFERENCES.key) !== null, [isClient]);

  return { key: hasSaved ? "saved" : "new", preferences: isClient ? PREFERENCES : undefined };
}

/** What the table shows besides the todos: that they are loading, or why they are missing or old. */
function describeStatus(page: TodoPageResult): DataTableStatus {
  const { data, error, isPlaceholderData, refetch } = page;
  if (error !== null) {
    const problem = data === undefined ? "The todos could not be loaded" : "This list may be out of date";
    return { error: `${problem}. ${error.message}.`, onRetry: (): void => void refetch() };
  }

  // Without todos, although there are some: all of this page were just deleted, and those that move up are on their way.
  const isIncomplete = data === undefined || (data.data.length === 0 && data.meta.total !== 0);
  return { loading: isIncomplete ? "initial" : isPlaceholderData && "refreshing" };
}

/** The todos that are about to be deleted together, and what to tell the table when they are. */
interface Removal {
  /** Tells one dialog from the next. */
  readonly number: number;
  readonly todos: readonly Todo[];
  readonly onRemoved: () => void;
}

interface TodoTableProps {
  /** The search, filter, order and page in the address. */
  readonly search: TodosSearch;
  /** Writes them to the address. `isTyping` is true for one of many changes, which are one step for the Back button. */
  readonly onSearchChange: (search: TodosSearch, isTyping: boolean) => void;
  /** Keep it the same between renders: a new one replaces every button, and the one with the focus loses it. */
  readonly onOpen: OpenTodo;
  /** Receives the focus when the row or the selected rows that had it are gone. */
  readonly fallbackFocus: RefObject<HTMLElement | null>;
}

/** All todos in a table, page by page. The API searches, filters, sorts and pages them, so each of these is over all todos. */
export function TodoTable({ search, onSearchChange, onOpen, fallbackFocus }: TodoTableProps): JSX.Element {
  const page = useTodoPage(toPageRequest(search));
  const { run: updateAll } = useUpdateTodos(toastFailedChanges);
  const { key, preferences } = useSavedChoices();
  const [typed, setTyped] = useState("");
  const [removal, setRemoval] = useState<Removal>();
  const [isRemoving, setIsRemoving] = useState(false);
  const [shownSearch, setShownSearch] = useState(search);
  if (search !== shownSearch) {
    // The Back button works while the dialog is open, and what was selected is no longer on screen then.
    setShownSearch(search);
    setIsRemoving(false);
  }

  // The address follows a moment later, and a second change can come before it does.
  const latestSearch = useRef(search);
  useLayoutEffect((): void => {
    latestSearch.current = search;
  }, [search]);
  const write = (next: TodosSearch, isTyping = false): void => {
    latestSearch.current = next;
    onSearchChange(next, isTyping);
  };
  const onQueryChange = (query: DataTableQuery, change: DataTableQueryChange): void => {
    const isTyping = change.kind === "search";
    if (isTyping) setTyped(query.search);
    write(withTableChange(latestSearch.current, query, change), isTyping);
  };
  const onOrderChange = (order: TodoOrder | undefined): void =>
    write(withoutDefaults({ ...latestSearch.current, sort: order?.sort, order: order?.order, page: undefined }));

  const todos = page.data?.data ?? NO_TODOS;
  const total = page.data?.meta.total ?? 0;

  const mark = useMarkTodo(todos, fallbackFocus);
  const columns = useMemo((): DataTableColumns<Todo> => createColumns(onOpen), [onOpen]);
  const rowActions = useMemo((): readonly DataTableRowAction<Todo>[] => createRowActions(onOpen, mark), [mark, onOpen]);
  const renderCard = useCallback(
    (todo: Todo): JSX.Element => <TodoCard todo={todo} onOpen={onOpen} onMark={mark} />,
    [mark, onOpen],
  );
  const selection: DataTableSelection<Todo> = {
    bulkActions: [
      {
        key: "done",
        label: "Mark as done",
        icon: <CircleCheck className="size-4" aria-hidden="true" />,
        onSelect: (selected): void => {
          const toDo = selected.filter(({ done }): boolean => !done);
          updateAll(toDo.filter((todo): boolean => !isLocked(todo)).map(({ id }) => ({ id, done: true })));
          reportSkipped(toDo.filter(isLocked).length, "changed");
        },
      },
    ],
    // The table clears the selection when the promise is fulfilled. After "Keep them" it never is, so the selection stays.
    onDelete: (selected): Promise<void> | void => {
      if (selected.every(isLocked)) return reportSkipped(selected.length, "deleted");

      return new Promise((resolve): void => {
        setRemoval((previous): Removal => ({ number: (previous?.number ?? 0) + 1, todos: selected, onRemoved: resolve }));
        setIsRemoving(true);
      });
    },
  };

  // As they are now: some may have been locked or deleted since. While the dialog fades out, they stay as they were.
  const removing = isRemoving
    ? removal?.todos.flatMap((selected): Todo[] => todos.filter(({ id }): boolean => id === selected.id))
    : removal?.todos;

  return (
    <section aria-label="Todos" className="@container">
      <DataTable
        key={key}
        data={todos}
        columns={columns}
        getRowId={readId}
        source={{ mode: "server", totalCount: total, query: toTableQuery(search, total, typed), onQueryChange }}
        status={describeStatus(page)}
        emptyState={EMPTY_STATE}
        search={SEARCH}
        filters={FILTERS}
        sorting={SORTING}
        paging={PAGING}
        toolbar={{
          extra: (
            <div className={ONLY_WITH_CARDS}>
              <TodoOrderSelect value={toOrder(search)} onChange={onOrderChange} />
            </div>
          ),
        }}
        selection={selection}
        rowActions={rowActions}
        rowMenuLabel={nameMenu}
        columnControls={COLUMN_CONTROLS}
        mobileCard={renderCard}
        preferences={preferences}
        labels={LABELS}
        className={NO_COLUMN_MENUS_WITH_CARDS}
      />
      {removal === undefined || removing === undefined ? null : (
        <RemoveTodos
          key={removal.number}
          todos={removing}
          isOpen={isRemoving}
          onClose={(): void => {
            setRemoval({ ...removal, todos: removing });
            setIsRemoving(false);
          }}
          onRemoved={removal.onRemoved}
          fallbackFocus={fallbackFocus}
        />
      )}
    </section>
  );
}
