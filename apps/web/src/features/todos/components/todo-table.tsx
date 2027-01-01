// The todos, all of them, in the kit's DataTable (#51): the reference page of the data grid. The API searches,
// filters, sorts, counts, pages and exports them, so each of these is over all todos; the grid sends it one query and
// shows the page that comes back. The query stays in the address, so a filtered list can be shared and survives a
// reload, and Back steps through what changed.

import { ReplaceTodoSchema, type Todo } from "@repo/contracts";
import type { GridUrlState } from "@repo/ui-kit-logic";
import {
  bulkActions,
  columnVisibility,
  DataTable,
  type DataTableColumnDef,
  type DataTableFeature,
  type DataTableStateProps,
  density,
  editing,
  exporting,
  faceting,
  filtering,
  globalSearch,
  keyboardNavigation,
  mobileCards,
  pagination,
  rowActions,
  rowSelection,
  sorting,
  urlState,
  useDataTablePreferences,
} from "@repo/ui/components/data-table";
import { cellEditor } from "@repo/ui/components/data-table-cells/data-table-cells";
import { CircleCheck, CircleDashed, Trash2 } from "lucide-react";
import { type JSX, useMemo } from "react";

import { useUpdateTodo } from "../application/todo-commands";
import { TODO_BULK_ACTIONS, useTodoGridPorts } from "../application/todo-grid";
import { FIRST_TODO_FACETS, FIRST_TODO_GRID_PAGE, TODO_STATUS } from "../application/todo-grid-query";
import { TODO_TITLE_COLUMN, useTodoTitleEdits } from "../application/todo-title-edits";
import { TodoMoment } from "./todo-moment";
import { type OpenTodo, TodoStatus, TodoTitle } from "./todo-row";
import { createRowActions, rowIsLocked, rowTitle } from "./todo-row-actions";

/** The page sizes the table offers. */
export const PAGE_SIZES: readonly number[] = [10, 20, 50, 100];

/** What the table says with no todos at all, or none that match. */
const LABELS = {
  empty: "Nothing to do yet. Add the first todo with the field above.",
  noResults: "No todo matches",
  loading: "Loading todos…",
  error: "The todos could not be loaded",
};

/**
 * The columns of the table. Their ids are the API's fields, which it filters, sorts and exports by. The title edits in
 * its cell, by the contract's rules, unless the todo is locked.
 */
const COLUMNS: readonly DataTableColumnDef<Todo>[] = [
  {
    accessorKey: TODO_TITLE_COLUMN,
    header: "Title",
    enableHiding: false,
    meta: {
      editor: cellEditor("text", {}),
      validate: { schema: ReplaceTodoSchema.shape.title },
      editable: (row): boolean => !rowIsLocked(row),
    },
    cell: ({ row, getValue }): JSX.Element => <TodoTitle todo={row.original} title={getValue<string>()} />,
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

/** The ids of the table's own columns, whose visibility is remembered. */
const TODO_COLUMN_IDS: readonly string[] = ["title", "done", "createdAt", "updatedAt"];

/**
 * The columns shown and the density, as the person last chose them, kept in this browser under the grid's id. They are
 * read after mount, so the server and the first client render agree, and applied in one update.
 */
function useRememberedLayout(): Pick<
  DataTableStateProps,
  "columnVisibility" | "onColumnVisibilityChange" | "density" | "onDensityChange"
> {
  const { preferences, update } = useDataTablePreferences({ scope: { gridId: "todos" }, columnIds: TODO_COLUMN_IDS });
  return {
    columnVisibility: preferences.columns.visibility,
    onColumnVisibilityChange: (visibility): void =>
      update((current) => ({ ...current, columns: { ...current.columns, visibility } })),
    density: preferences.density ?? "default",
    onDensityChange: (chosen): void => update((current) => ({ ...current, density: chosen })),
  };
}

interface TodoTableProps {
  /** The address bar, where the grid keeps its query. */
  readonly address: GridUrlState;
  /** Keep it the same between renders: a new one remakes every row's menu. */
  readonly onOpen: OpenTodo;
}

/** All todos in a table, page by page. */
export function TodoTable({ address, onOpen }: TodoTableProps): JSX.Element {
  const { source, facets, commands, serverExport } = useTodoGridPorts();
  const { run: update } = useUpdateTodo();
  const titleEdits = useTodoTitleEdits();
  const layout = useRememberedLayout();
  const features = useMemo(
    (): readonly DataTableFeature[] => [
      mobileCards({ breakpoint: "sm" }),
      filtering({
        columns: {
          [TODO_STATUS.field]: {
            kind: "select",
            label: "Status",
            // The API's `done` is a boolean: the select holds one, and sends "done eq true/false".
            valueType: "boolean",
            options: [
              { value: TODO_STATUS.toDo, label: "To do" },
              { value: TODO_STATUS.done, label: "Done" },
            ],
          },
        },
      }),
      globalSearch({ labels: { label: "Search todos", placeholder: "Search todos" } }),
      faceting({ port: facets, columns: FIRST_TODO_FACETS.fields }),
      sorting({ multi: false, descFirst: false }),
      pagination({ pageSizes: PAGE_SIZES }),
      rowSelection({ rowLabel: rowTitle, enableRow: (row) => !rowIsLocked(row) }),
      bulkActions({
        port: commands,
        actions: [
          { id: TODO_BULK_ACTIONS.done, label: "Mark as done", icon: <CircleCheck /> },
          { id: TODO_BULK_ACTIONS.notDone, label: "Mark as not done", icon: <CircleDashed /> },
          { id: TODO_BULK_ACTIONS.remove, label: "Delete", icon: <Trash2 />, destructive: true },
        ],
      }),
      // The grid keys, which the title's editing needs: Enter, F2 or typing edits it, and Enter saves.
      keyboardNavigation(),
      editing({ port: titleEdits, rowLabel: rowTitle }),
      rowActions({
        actions: createRowActions(onOpen, (todo, done) => update({ id: todo.id, done })),
        rowLabel: rowTitle,
        labels: { menu: (row: string): string => `Open the menu of ${row}` },
      }),
      columnVisibility(),
      density(),
      exporting({ formats: ["csv"], serverExport, title: "todos" }),
      urlState({ state: address }),
    ],
    [address, commands, facets, onOpen, serverExport, titleEdits, update],
  );

  return (
    <DataTable
      source={source}
      columns={COLUMNS}
      getRowId={(todo: Todo): string => todo.id}
      aria-label="Todos"
      features={features}
      labels={LABELS}
      initialState={{ pagination: FIRST_TODO_GRID_PAGE }}
      {...layout}
    />
  );
}
