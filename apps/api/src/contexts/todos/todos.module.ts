import { Module } from "@nestjs/common";

import { ActivityLog } from "./activity-log.js";
import { AdminController } from "./admin.controller.js";
import { AdminService } from "./admin.service.js";
import { TodoEvents } from "./todo-events.js";
import { TodoTrash } from "./todo-trash.js";
import { TodosController } from "./todos.controller.js";
import { readSeed, TodosRepository } from "./todos.repository.js";
import { TodosService } from "./todos.service.js";

const SEED_FILE = new URL("./todos.seed.json", import.meta.url);

/** The todos demo. It starts from a file and keeps changes in memory. */
@Module({
  controllers: [TodosController, AdminController],
  providers: [
    TodosService,
    AdminService,
    TodoEvents,
    TodoTrash,
    ActivityLog,
    {
      provide: TodosRepository,
      useFactory: async (): Promise<TodosRepository> => new TodosRepository(await readSeed(SEED_FILE)),
    },
  ],
})
export class TodosModule {}
