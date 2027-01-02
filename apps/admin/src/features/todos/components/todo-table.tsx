import { ReplaceTodoSchema, type Todo, TodoSchema } from "@repo/contracts";
import {
  DataTable,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridCommandResult,
  type GridLabels,
} from "@repo/ui/components/data-table";
import { cellEditor } from "@repo/ui/components/data-table-cells/data-table-cells";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@repo/ui/components/empty";
import { Spinner } from "@repo/ui/components/spinner";
import { ListTodo } from "lucide-react";
import { type JSX, type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { useLockTodo, useLockTodos } from "../application/admin-commands";
import { useTodoServerExport } from "../application/export-todos";
import { useUpdateTodos } from "../application/todo-commands";
import { type TodoPageResult, useTodoPage } from "../application/todo-queries";
import { TODO_TITLE_COLUMN, useTodoTitleEdits } from "../application/todo-title-edits";
import { useMarkTodo } from "../hooks/use-mark-todo";
import { useTablePreferences } from "../hooks/use-table-preferences";
import { type TodoOrder, toPageRequest, type TodosSearch, withoutDefaults } from "../models/todos-search";
import { toApiFilter } from "../utils/export-filter";
import { toastFailedChanges } from "../utils/failed-changes";
import { isSameSearch, type TodoGridChange, toGridState, withGridChange } from "../utils/table-query";
import { runTodoBulkAction, type TodoBulkCalls } from "../utils/todo-bulk-actions";
import { useTodoGridSource } from "../utils/todo-grid-source";
import { RemoveTodos } from "./remove-todos";
import { TodoMoment } from "./todo-moment";
import { type LockTodo, type OpenTodo, TodoMarks, TodoTitle } from "./todo-row";
import { createTodoFeatures, LatestTodoHandlers, type TodoHandlers } from "./todo-table-features";
import { TodoToolbarContext, type TodoToolbarValue } from "./todo-toolbar";

/** The columns, the same for every render. */
const COLUMNS = createColumns();

/** Tells the table which todo a row is. */
function readId({ id }: Todo): string {
  return id;
}

/** What the title cell reads of a todo to tell whether it can be edited: the API refuses to change a locked one. */
const LockedSchema = TodoSchema.pick({ locked: true });

/** The columns of the table. Their IDs are what the API sorts by. The title edits in its cell, by the contract's rules. */
function createColumns(): readonly DataTableColumnDef<Todo>[] {
  return [
    {
      accessorKey: TODO_TITLE_COLUMN,
      header: "Title",
      enableHiding: false,
      meta: {
        editor: cellEditor("text", {}),
        validate: { schema: ReplaceTodoSchema.shape.title },
        editable: (row): boolean => LockedSchema.safeParse(row.original).data?.locked !== true,
      },
      cell: ({ row, getValue }): JSX.Element => <TodoTitle todo={row.original} title={getValue<string>()} />,
    },
    {
      accessorKey: "done",
      header: "Status",
      cell: ({ row }): JSX.Element => <TodoMarks todo={row.original} />,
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

/**
 * Whether the todos on screen are not all there yet: none was read, or all of this page were just deleted and those that
 * move up are on their way.
 */
function isIncomplete({ data }: TodoPageResult): boolean {
  return data === undefined || (data.data.length === 0 && data.meta.total !== 0);
}

/** What the table says instead of rows: that they are on their way, or that there are none yet. */
function EmptyTodos({ isLoading }: { readonly isLoading: boolean }): JSX.Element {
  if (isLoading) {
    return (
      <span role="status" className="inline-flex items-center gap-2">
        <Spinner aria-hidden="true" />
        Loading todos…
      </span>
    );
  }
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <ListTodo aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>Nothing to do yet</EmptyTitle>
        <EmptyDescription>Add the first todo with the field above.</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

/** The table's own words, about todos rather than rows. */
function labelsOf(isLoading: boolean): Partial<GridLabels> {
  return {
    loading: "Loading todos…",
    // A narrowed page without todos, although some match, is a page on its way.
    noResults: isLoading ? "Loading todos…" : "No todo matches",
    refreshing: "Updating the todos…",
    stale: "Showing the todos before while the new ones load",
    error: "The todos could not be loaded",
  };
}

/** The todos that are about to be deleted together, and what to tell the bulk bar when the dialog closes. */
interface Removal {
  /** Tells one dialog from the next. */
  readonly number: number;
  readonly todos: readonly Todo[];
  /** True when they are being deleted, false when they were kept. */
  readonly onSettled: (isRemoved: boolean) => void;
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
  const source = useTodoGridSource(page);
  const { run: updateAll } = useUpdateTodos(toastFailedChanges);
  const { run: setLocked } = useLockTodo();
  const { run: setAllLocked } = useLockTodos(toastFailedChanges);
  const [preferences, savePreferences] = useTablePreferences();
  const serverExport = useTodoServerExport(toApiFilter);
  const titleEdits = useTodoTitleEdits();
  const [typed, setTyped] = useState("");
  const [removal, setRemoval] = useState<Removal>();
  const [isRemoving, setIsRemoving] = useState(false);
  const [shownSearch, setShownSearch] = useState(search);
  if (search !== shownSearch) {
    // The Back button works while the dialog is open, and what was selected is no longer on screen then.
    setShownSearch(search);
    setIsRemoving(false);
  }

  // The address follows a moment later, and a second change can come before it does: the table follows a new search
  // with the first page, in the same update.
  const latestSearch = useRef(search);
  useLayoutEffect((): void => {
    latestSearch.current = search;
  }, [search]);
  const write = (next: TodosSearch, isTyping: boolean): void => {
    if (isSameSearch(next, latestSearch.current)) return;
    latestSearch.current = next;
    onSearchChange(next, isTyping);
  };
  const change = (next: TodoGridChange): void => write(withGridChange(latestSearch.current, next), next.slice === "globalFilter");
  const onOrderChange = (order: TodoOrder | undefined): void =>
    write(withoutDefaults({ ...latestSearch.current, sort: order?.sort, order: order?.order, page: undefined }), false);

  const todos = page.data?.data ?? [];
  const total = page.data?.meta.total ?? 0;
  const isLoading = isIncomplete(page);

  const mark = useMarkTodo(todos, fallbackFocus);
  const lock = useCallback<LockTodo>(({ id }, locked): void => setLocked({ id, locked }), [setLocked]);
  const calls: TodoBulkCalls = {
    shown: todos,
    markDone: (open): void => updateAll(open.map(({ id }) => ({ id, done: true }))),
    setLocked: (chosen, locked): void => setAllLocked(chosen.map(({ id }) => ({ id, locked }))),
    askToRemove: (selected): Promise<boolean> =>
      new Promise((resolve): void => {
        setRemoval((previous): Removal => ({ number: (previous?.number ?? 0) + 1, todos: selected, onSettled: resolve }));
        setIsRemoving(true);
      }),
  };
  const current: TodoHandlers = {
    todos,
    onOpen,
    onMark: mark,
    onLock: lock,
    runBulk: (command): Promise<GridCommandResult> => runTodoBulkAction(command, calls),
  };
  const [latest] = useState((): LatestTodoHandlers => new LatestTodoHandlers(current));
  useLayoutEffect((): void => {
    latest.keep(current);
  });
  // Once the dialog is closed, the bulk bar hears how it ended: kept, unless the todos are being deleted already. It
  // also closes when the address shows other todos.
  useEffect((): void => {
    if (!isRemoving) removal?.onSettled(false);
  }, [isRemoving, removal]);
  // Built once: the table reads its features on its first render. They act through the latest handlers.
  const [features] = useState((): readonly DataTableFeature[] => createTodoFeatures(latest, serverExport, titleEdits));
  const grid = toGridState(search, total, typed);
  const toolbar: TodoToolbarValue = { search, onOrderChange };

  // As they are now: some may have been locked or deleted since. While the dialog fades out, they stay as they were.
  const removing = isRemoving
    ? removal?.todos.flatMap((selected): Todo[] => todos.filter(({ id }): boolean => id === selected.id))
    : removal?.todos;

  return (
    <section aria-label="Todos">
      <TodoToolbarContext value={toolbar}>
        <DataTable
          aria-label="Todos"
          source={source}
          columns={COLUMNS}
          getRowId={readId}
          features={features}
          emptyMessage={<EmptyTodos isLoading={isLoading} />}
          labels={labelsOf(isLoading)}
          sorting={grid.sorting}
          onSortingChange={(value): void => change({ slice: "sorting", value })}
          columnFilters={grid.columnFilters}
          onColumnFiltersChange={(value): void => change({ slice: "columnFilters", value })}
          globalFilter={grid.globalFilter}
          onGlobalFilterChange={(value): void => {
            setTyped(value);
            change({ slice: "globalFilter", value });
          }}
          pagination={grid.pagination}
          onPaginationChange={(value): void => change({ slice: "pagination", value })}
          columnVisibility={preferences.columnVisibility}
          onColumnVisibilityChange={(value): void => savePreferences({ ...preferences, columnVisibility: value })}
          density={preferences.density}
          onDensityChange={(value): void => savePreferences({ ...preferences, density: value })}
        />
      </TodoToolbarContext>
      {removal === undefined || removing === undefined ? null : (
        <RemoveTodos
          key={removal.number}
          todos={removing}
          isOpen={isRemoving}
          onClose={(): void => {
            setRemoval({ ...removal, todos: removing });
            setIsRemoving(false);
          }}
          onRemoved={(): void => removal.onSettled(true)}
          fallbackFocus={fallbackFocus}
        />
      )}
    </section>
  );
}
