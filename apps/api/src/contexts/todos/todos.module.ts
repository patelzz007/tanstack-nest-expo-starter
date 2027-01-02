import { Module } from "@nestjs/common";

import { Clock as SystemClock } from "../../platform/clock.js";
import { ActivityLog, ActivityReader } from "./application/ports/activity-log.js";
import { Clock } from "./application/ports/clock.js";
import { IdGenerator } from "./application/ports/id-generator.js";
import { TodoChangeFeed, TodoChangePublisher } from "./application/ports/todo-changes.js";
import { TodoGridReader, TodoSelector } from "./application/ports/todo-grid.js";
import { OverviewReader, TodoReader, TrashReader } from "./application/ports/todo-readers.js";
import { StartingTodos, TodoRepository } from "./application/ports/todo-repository.js";
import { TrashRepository } from "./application/ports/trash-repository.js";
import { TODO_GRID_HANDLERS } from "./application/todo-grid-handlers.js";
import { TODO_HANDLERS } from "./application/todo-handlers.js";
import { InMemoryActivityLog } from "./infrastructure/in-memory-activity-log.js";
import { InMemoryOverview } from "./infrastructure/in-memory-overview.js";
import { InMemoryTodoGrid } from "./infrastructure/in-memory-todo-grid.js";
import { InMemoryTodos } from "./infrastructure/in-memory-todos.js";
import { InMemoryTrash } from "./infrastructure/in-memory-trash.js";
import { RandomTodoIds } from "./infrastructure/random-todo-ids.js";
import { TodoChangeStream } from "./infrastructure/todo-change-stream.js";
import { readSeed } from "./infrastructure/todo-records.js";
import { AdminController } from "./presentation/http/admin.controller.js";
import { TodoGridController } from "./presentation/http/todo-grid.controller.js";
import { TodosController } from "./presentation/http/todos.controller.js";

const SEED_FILE = new URL("./todos.seed.json", import.meta.url);

/**
 * The todos demo, and the one place that chooses its adapters: every port of the application is bound here. The data
 * starts from a file and is kept in memory. The CQRS buses come from `CqrsModule.forRoot()` in the application module.
 */
@Module({
  controllers: [TodosController, TodoGridController, AdminController],
  providers: [
    ...TODO_HANDLERS,
    ...TODO_GRID_HANDLERS,
    { provide: InMemoryTodos, useFactory: async (): Promise<InMemoryTodos> => new InMemoryTodos(await readSeed(SEED_FILE)) },
    { provide: InMemoryTrash, useFactory: (): InMemoryTrash => new InMemoryTrash() },
    { provide: InMemoryActivityLog, useFactory: (): InMemoryActivityLog => new InMemoryActivityLog() },
    { provide: TodoChangeStream, useFactory: (): TodoChangeStream => new TodoChangeStream() },
    {
      provide: OverviewReader,
      useFactory: (todos: InMemoryTodos, trash: InMemoryTrash): InMemoryOverview => new InMemoryOverview(todos, trash),
      inject: [InMemoryTodos, InMemoryTrash],
    },
    { provide: TodoRepository, useExisting: InMemoryTodos },
    { provide: StartingTodos, useExisting: InMemoryTodos },
    { provide: TodoReader, useExisting: InMemoryTodos },
    {
      provide: InMemoryTodoGrid,
      useFactory: (todos: InMemoryTodos): InMemoryTodoGrid => new InMemoryTodoGrid(todos),
      inject: [InMemoryTodos],
    },
    { provide: TodoGridReader, useExisting: InMemoryTodoGrid },
    { provide: TodoSelector, useExisting: InMemoryTodoGrid },
    { provide: TrashRepository, useExisting: InMemoryTrash },
    { provide: TrashReader, useExisting: InMemoryTrash },
    { provide: ActivityLog, useExisting: InMemoryActivityLog },
    { provide: ActivityReader, useExisting: InMemoryActivityLog },
    { provide: TodoChangePublisher, useExisting: TodoChangeStream },
    { provide: TodoChangeFeed, useExisting: TodoChangeStream },
    { provide: IdGenerator, useFactory: (): RandomTodoIds => new RandomTodoIds() },
    { provide: Clock, useExisting: SystemClock },
  ],
})
export class TodosModule {}
