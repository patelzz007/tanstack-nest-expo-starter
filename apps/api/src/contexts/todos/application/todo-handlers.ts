import type { Type } from "@nestjs/common";

import { CreateTodoHandler } from "./commands/create-todo.js";
import { LockTodoHandler } from "./commands/lock-todo.js";
import { PurgeTodoHandler } from "./commands/purge-todo.js";
import { RemoveTodoHandler } from "./commands/remove-todo.js";
import { ReplaceTodoHandler } from "./commands/replace-todo.js";
import { ResetTodosHandler } from "./commands/reset-todos.js";
import { RestoreTodoHandler } from "./commands/restore-todo.js";
import { UnlockTodoHandler } from "./commands/unlock-todo.js";
import { UpdateTodoHandler } from "./commands/update-todo.js";
import { AnnounceTodoChanges } from "./events/announce-changes.js";
import { RecordTodoActivity } from "./events/record-activity.js";
import { GetOverviewHandler } from "./queries/get-overview.js";
import { GetTodoHandler } from "./queries/get-todo.js";
import { ListActivityHandler } from "./queries/list-activity.js";
import { ListTodosHandler } from "./queries/list-todos.js";
import { ListTrashHandler } from "./queries/list-trash.js";
import { SearchTodosHandler } from "./queries/search-todos.js";

/**
 * Every handler of the todos. A module that provides them, the ports and the CQRS buses can carry out every use case,
 * with or without HTTP. The log is written before the stream hears of a change, as the handlers are listed, which
 * `todo-commands.spec.ts` checks.
 */
export const TODO_HANDLERS: readonly Type[] = [
  CreateTodoHandler,
  ReplaceTodoHandler,
  UpdateTodoHandler,
  RemoveTodoHandler,
  RestoreTodoHandler,
  PurgeTodoHandler,
  LockTodoHandler,
  UnlockTodoHandler,
  ResetTodosHandler,
  ListTodosHandler,
  SearchTodosHandler,
  GetTodoHandler,
  GetOverviewHandler,
  ListActivityHandler,
  ListTrashHandler,
  RecordTodoActivity,
  AnnounceTodoChanges,
];
