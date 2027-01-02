import type { Type } from "@nestjs/common";

import { BulkRemoveTodosHandler } from "./commands/bulk-remove-todos.js";
import { BulkUpdateTodosHandler } from "./commands/bulk-update-todos.js";
import { CountTodoFacetsHandler } from "./queries/count-todo-facets.js";
import { ExportTodosHandler } from "./queries/export-todos.js";
import { GetTodoAnalyticsHandler } from "./queries/get-todo-analytics.js";
import { ReadTodoGridHandler } from "./queries/read-todo-grid.js";

/** Every handler of the todos' grid (#51): its reads, and the bulk commands on a selection. */
export const TODO_GRID_HANDLERS: readonly Type[] = [
  ReadTodoGridHandler,
  CountTodoFacetsHandler,
  GetTodoAnalyticsHandler,
  ExportTodosHandler,
  BulkUpdateTodosHandler,
  BulkRemoveTodosHandler,
];
