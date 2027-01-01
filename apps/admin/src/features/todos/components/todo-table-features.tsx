// The todos table's features, built once by the table: the table reads its feature list on its first render. The
// handlers change with every render, so the features read the latest ones when they act, never while rendering.

import { type Todo, TodoSchema } from "@repo/contracts";
import type { GridCellEditCommand } from "@repo/ui-kit-logic";
import {
  type BulkAction,
  bulkActions,
  columnVisibility,
  type DataTableFeature,
  density,
  editing,
  filtering,
  globalSearch,
  type GridBulkActionCommand,
  type GridCommandPort,
  type GridCommandResult,
  keyboardNavigation,
  mobileCards,
  pagination,
  type RowAction,
  rowActions,
  rowSelection,
  sorting,
} from "@repo/ui/components/data-table";
import { CircleCheck, CircleDashed, Eye, Lock, LockOpen, Pencil, Trash2 } from "lucide-react";

import type { TodoServerExport } from "../application/export-todos";
import { PAGE_SIZES } from "../models/todos-search";
import { describeRange, describeSelected } from "../utils/table-labels";
import { STATUS_FILTER } from "../utils/table-query";
import { TODO_BULK_ACTION } from "../utils/todo-bulk-actions";
import { createTodoExport } from "./export-todos";
import type { LockTodo, MarkTodo, OpenTodo } from "./todo-row";
import { TODO_TOOLBAR } from "./todo-toolbar";

/** What the row menus read of a todo: whether it is done, and whether it is locked. */
const TodoFlagsSchema = TodoSchema.pick({ done: true, locked: true });

/** Whether the todo in `original` is done and locked; neither when it cannot be read. */
function flagsOf(original: object): { readonly done: boolean; readonly isLocked: boolean } {
  const flags = TodoFlagsSchema.safeParse(original).data;
  return { done: flags?.done === true, isLocked: flags?.locked === true };
}

/** Whether a todo can be changed and deleted: the API refuses to for a locked one. */
function isFree(original: object): boolean {
  return !flagsOf(original).isLocked;
}

/** The handlers the features call. They change with every render; the features, built once, read the latest. */
export interface TodoHandlers {
  readonly todos: readonly Todo[];
  readonly onOpen: OpenTodo;
  readonly onMark: MarkTodo;
  readonly onLock: LockTodo;
  readonly runBulk: (command: GridBulkActionCommand) => Promise<GridCommandResult>;
}

/** What the features do with the latest handlers, when they act. */
export interface TodoTableActs {
  /** Calls `act` with the todo a row shows, as it is now, and the latest handlers. */
  readonly withTodo: (rowId: string, act: (todo: Todo, current: TodoHandlers) => void) => void;
  readonly runBulk: (command: GridBulkActionCommand) => Promise<GridCommandResult>;
}

/** Calls `act` with the todo a row shows, as it is now. A row whose todo is gone does nothing. */
function withShownTodo(current: TodoHandlers, rowId: string, act: (todo: Todo, current: TodoHandlers) => void): void {
  for (const todo of current.todos) if (todo.id === rowId) act(todo, current);
}

/**
 * The handlers of the table's last render. The table keeps them here after each render; the features, built once, act
 * through them, so they always use the latest.
 */
export class LatestTodoHandlers implements TodoTableActs {
  #current: TodoHandlers;

  public constructor(first: TodoHandlers) {
    this.#current = first;
  }

  /** Keeps the handlers of the render that just committed. */
  public keep(current: TodoHandlers): void {
    this.#current = current;
  }

  /** Calls `act` with the todo a row shows, as it is now. */
  public withTodo(rowId: string, act: (todo: Todo, current: TodoHandlers) => void): void {
    withShownTodo(this.#current, rowId, act);
  }

  /** Runs a bulk action with the latest todos. */
  public runBulk(command: GridBulkActionCommand): Promise<GridCommandResult> {
    return this.#current.runBulk(command);
  }
}

/** The name of a row in its checkbox, its menu and the announcements: the title of its todo. */
function rowLabel(row: { getValue: (columnId: string) => string }): string {
  return row.getValue("title");
}

/** The menu at the end of each row. The API refuses to change or delete a locked todo, so there it offers to unlock it. */
function createRowActions(handlers: TodoTableActs): readonly RowAction[] {
  return [
    {
      id: "view",
      label: "View",
      icon: <Eye />,
      onSelect: (row): void => handlers.withTodo(row.id, (todo, { onOpen }): void => onOpen("view", todo)),
    },
    {
      id: "edit",
      label: "Edit",
      icon: <Pencil />,
      visible: (row): boolean => isFree(row.original),
      onSelect: (row): void => handlers.withTodo(row.id, (todo, { onOpen }): void => onOpen("edit", todo)),
    },
    {
      id: "done",
      label: "Mark as done",
      icon: <CircleCheck />,
      visible: (row): boolean => isFree(row.original) && !flagsOf(row.original).done,
      onSelect: (row): void => handlers.withTodo(row.id, (todo, { onMark }): void => onMark(todo, true)),
    },
    {
      id: "not-done",
      label: "Mark as not done",
      icon: <CircleDashed />,
      visible: (row): boolean => isFree(row.original) && flagsOf(row.original).done,
      onSelect: (row): void => handlers.withTodo(row.id, (todo, { onMark }): void => onMark(todo, false)),
    },
    {
      id: "lock",
      label: "Lock",
      icon: <Lock />,
      visible: (row): boolean => isFree(row.original),
      onSelect: (row): void => handlers.withTodo(row.id, (todo, { onLock }): void => onLock(todo, true)),
    },
    {
      id: "unlock",
      label: "Unlock",
      icon: <LockOpen />,
      visible: (row): boolean => flagsOf(row.original).isLocked,
      onSelect: (row): void => handlers.withTodo(row.id, (todo, { onLock }): void => onLock(todo, false)),
    },
    {
      id: "remove",
      label: "Delete",
      icon: <Trash2 />,
      destructive: true,
      visible: (row): boolean => isFree(row.original),
      onSelect: (row): void => handlers.withTodo(row.id, (todo, { onOpen }): void => onOpen("remove", todo)),
    },
  ];
}

/** Whether the bulk actions can run: on todos picked one by one, not on every todo that matches. */
function onlyPicked(target: { readonly kind: string }): boolean {
  return target.kind === "rows";
}

/** The actions on the selected todos. They work on the todos this page has, so not on every todo that matches. */
const BULK_ACTIONS: readonly BulkAction[] = [
  { id: TODO_BULK_ACTION.done, label: "Mark as done", icon: <CircleCheck />, enabled: onlyPicked },
  { id: TODO_BULK_ACTION.lock, label: "Lock", icon: <Lock />, enabled: onlyPicked },
  { id: TODO_BULK_ACTION.unlock, label: "Unlock", icon: <LockOpen />, enabled: onlyPicked },
  // The page asks itself (`RemoveTodos`: the count, locked todos, todos deleted meanwhile), so the kit does not ask too.
  {
    id: TODO_BULK_ACTION.remove,
    label: "Delete",
    icon: <Trash2 />,
    destructive: true,
    confirm: "all-matching",
    enabled: onlyPicked,
  },
];

/**
 * The features of the table, built once: the table reads them on its first render. The API searches, filters, sorts and
 * pages the todos, so each of these is over all todos. Sorting is by one column, in the API's cycle: up, down, as fetched.
 * The export writes this page or the selection itself, and asks `serverExport` for every todo that matches. A title
 * edits in its cell and goes to the API through `titleEdits`.
 */
export function createTodoFeatures(
  handlers: TodoTableActs,
  serverExport: TodoServerExport,
  titleEdits: GridCommandPort<GridCellEditCommand>,
): readonly DataTableFeature[] {
  return [
    // First, so the features listed after it (the row menus) also wrap the cards it draws.
    mobileCards({ breakpoint: "sm" }),
    globalSearch({ debounceMs: 300, labels: { label: "Search todos", placeholder: "Search todos" } }),
    filtering({
      columns: {
        [STATUS_FILTER.column]: {
          kind: "select",
          label: "Status",
          options: [
            { value: STATUS_FILTER.toDo, label: "To do" },
            { value: STATUS_FILTER.done, label: "Done" },
          ],
        },
      },
    }),
    sorting({ multi: false, descFirst: false }),
    pagination({
      pageSizes: PAGE_SIZES,
      labels: {
        range: describeRange,
      },
    }),
    columnVisibility({ headerMenu: false }),
    density(),
    rowSelection({
      rowLabel,
      labels: { selectRow: (title: string): string => `Select ${title}`, selectPage: "Select all todos on this page" },
    }),
    bulkActions({
      port: { execute: (command): Promise<GridCommandResult> => handlers.runBulk(command) },
      actions: BULK_ACTIONS,
      labels: {
        bar: "Selected todos",
        selected: describeSelected,
        rejected: (_action: string, reason: string): string => reason,
      },
    }),
    // The grid keys, which the title's editing needs: Enter, F2 or typing edits it, and Enter saves.
    keyboardNavigation(),
    editing({ port: titleEdits, rowLabel }),
    rowActions({
      actions: createRowActions(handlers),
      rowLabel,
      labels: { menu: (title: string): string => `Open the menu of ${title}` },
    }),
    TODO_TOOLBAR,
    createTodoExport(serverExport),
  ];
}
