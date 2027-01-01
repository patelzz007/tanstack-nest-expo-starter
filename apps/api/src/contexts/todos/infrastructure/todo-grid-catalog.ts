import { defineGridCatalog, type GridCatalog } from "../../../platform/grid/grid-catalog.js";
import type { TodoRecord } from "./todo-records.js";

/**
 * The fields of a todo that a grid may filter, search, sort, count, group and export. A grid groups todos by whether
 * they are done or locked; a todo holds no number to aggregate, so its groups carry counts only. A todo that was never locked counts as
 * not locked, as a person reads it, and its status is exported as the table shows it.
 */
export const TODO_GRID_CATALOG: GridCatalog<TodoRecord> = defineGridCatalog<TodoRecord>(
  [
    { name: "id", kind: "text", nullable: false, sortable: true, read: (todo: TodoRecord): string => todo.id },
    { name: "title", kind: "text", nullable: false, sortable: true, read: (todo: TodoRecord): string => todo.title },
    {
      name: "done",
      kind: "boolean",
      nullable: false,
      sortable: true,
      groupable: true,
      read: (todo: TodoRecord): boolean => todo.done,
      // The words the todos table shows, so a downloaded file reads as the table does.
      exportText: (todo: TodoRecord): string => (todo.done ? "Done" : "To do"),
    },
    {
      name: "locked",
      kind: "boolean",
      nullable: false,
      sortable: true,
      groupable: true,
      read: (todo: TodoRecord): boolean => todo.locked ?? false,
    },
    { name: "createdAt", kind: "instant", nullable: false, sortable: true, read: (todo: TodoRecord): number => todo.createdAt },
    { name: "updatedAt", kind: "instant", nullable: false, sortable: true, read: (todo: TodoRecord): number => todo.updatedAt },
  ],
  { search: ["title"], id: "id" },
);
