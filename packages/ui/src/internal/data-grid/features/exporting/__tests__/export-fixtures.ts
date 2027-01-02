// Shared test data for the export glue and dialog: todos, their export columns, a grid source over them, and a sink
// that keeps what it saves.

import {
  emptyGridQuery,
  type ExportColumnDefinition,
  type ExportFile,
  type FileSink,
  type GridRowSelection,
} from "@repo/ui-kit-logic";

import type { DataTableExportSource } from "../export-plan";

/** A test row. */
export interface Todo {
  readonly id: string;
  readonly title: string;
  readonly points: number;
  readonly owner: string;
}

export const TODOS: readonly Todo[] = [
  { id: "1", title: "Buy milk", points: 1, owner: "Ana" },
  { id: "2", title: "Walk the dog", points: 2, owner: "Ben" },
  { id: "3", title: "File taxes", points: 8, owner: "Ana" },
];

/** Title and points shown; owner hidden but permitted. */
export const TODO_COLUMNS: readonly ExportColumnDefinition<Todo>[] = [
  { id: "title", header: "Title", value: (todo: Todo): string => todo.title },
  {
    id: "points",
    header: "Points",
    type: "number",
    value: (todo: Todo): number => todo.points,
    format: (value): string => (value.kind === "number" ? `${String(value.number)} pt` : ""),
  },
  { id: "owner", header: "Owner", value: (todo: Todo): string => todo.owner, visible: false, exportable: true },
];

/** A source over the todos: the first two on the page, all three loaded. */
export function todoSource(
  selection: GridRowSelection | null,
  overrides: Partial<DataTableExportSource<Todo>> = {},
): DataTableExportSource<Todo> {
  return {
    title: "Todos",
    columns: TODO_COLUMNS,
    rowId: (todo: Todo): string => todo.id,
    currentPage: TODOS.slice(0, 2),
    loadedRows: TODOS,
    selection,
    matchingCount: 40,
    query: emptyGridQuery(2),
    timeZone: "UTC",
    ...overrides,
  };
}

/** An explicit selection of `ids`. */
export function selectionOf(ids: readonly string[]): GridRowSelection {
  return { kind: "explicit", queryKey: "q", ids: new Set(ids) };
}

/** Everything matching selected, less `excluded`. */
export function allMatching(excluded: readonly string[], total: number | null): GridRowSelection {
  return { kind: "all-matching", queryKey: "q", excluded: new Set(excluded), total };
}

/** A sink that keeps each saved file. */
export function memorySink(): FileSink & { readonly files: ExportFile[] } {
  const files: ExportFile[] = [];
  return {
    files,
    save: (file: ExportFile): Promise<void> => {
      files.push(file);
      return Promise.resolve();
    },
  };
}

/** The text of a saved file. */
export function textOf(file: ExportFile | undefined): string {
  return file === undefined ? "" : new TextDecoder().decode(file.bytes);
}
