import { defineGridCatalog, type GridCatalog } from "../../../platform/grid/grid-catalog.js";
import type { TodoRecord } from "./todo-records.js";

/**
 * The fields of a todo that a grid may filter, search, sort, count and export. A todo that was never locked counts as
 * not locked, as a person reads it.
 */
export const TODO_GRID_CATALOG: GridCatalog<TodoRecord> = defineGridCatalog<TodoRecord>(
  [
    { name: "id", kind: "text", nullable: false, sortable: true, read: (todo: TodoRecord): string => todo.id },
    { name: "title", kind: "text", nullable: false, sortable: true, read: (todo: TodoRecord): string => todo.title },
    { name: "done", kind: "boolean", nullable: false, sortable: true, read: (todo: TodoRecord): boolean => todo.done },
    {
      name: "locked",
      kind: "boolean",
      nullable: false,
      sortable: true,
      read: (todo: TodoRecord): boolean => todo.locked ?? false,
    },
    { name: "createdAt", kind: "instant", nullable: false, sortable: true, read: (todo: TodoRecord): number => todo.createdAt },
    { name: "updatedAt", kind: "instant", nullable: false, sortable: true, read: (todo: TodoRecord): number => todo.updatedAt },
  ],
  { search: ["title"], id: "id" },
);
