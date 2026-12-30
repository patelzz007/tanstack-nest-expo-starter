import { Inject, Injectable } from "@nestjs/common";
import type { Page, PageQuery, RemovedTodo, Todo } from "@repo/contracts";
import type { Activity, TodoOverview, TodosReset, TrashedTodo } from "@repo/contracts/admin";

import { ApiException } from "../../platform/errors/api-exception.js";
import { ActivityLog } from "./activity-log.js";
import { TodoEvents } from "./todo-events.js";
import { summarise } from "./todo-overview.js";
import { TodoTrash } from "./todo-trash.js";
import { TodosRepository } from "./todos.repository.js";
import { TodosService } from "./todos.service.js";

/** What only an administrator can do. Changes to the list are announced to the open streams, as anyone's are. */
@Injectable()
export class AdminService {
  public constructor(
    @Inject(TodosService) private readonly service: TodosService,
    @Inject(TodosRepository) private readonly todos: TodosRepository,
    @Inject(TodoTrash) private readonly trash: TodoTrash,
    @Inject(ActivityLog) private readonly activity: ActivityLog,
    @Inject(TodoEvents) private readonly events: TodoEvents,
  ) {}

  /** The numbers about all todos at this moment. */
  public overview(): TodoOverview {
    return summarise(this.todos.all(), this.trash.size);
  }

  /** One page of what happened, the newest first. */
  public listActivity(page: PageQuery): Page<Activity> {
    return this.activity.findPage(page);
  }

  /** One page of the trash, the latest deleted first. */
  public listTrash(page: PageQuery): Page<TrashedTodo> {
    return this.trash.findPage(page);
  }

  /** Puts a deleted todo back as it was. When there is no place for it, it stays in the trash. */
  public restore(id: string): Todo {
    const todo = this.getTrashed(id);
    if (this.todos.find(id) !== undefined) throw new ApiException("CONFLICT", "There is a new todo with the same ID");
    if (this.todos.isFull()) throw new ApiException("CONFLICT", "The list is full. Remove a todo first");

    this.todos.save(todo);
    this.trash.delete(id);
    this.activity.record("restored", todo);
    this.events.publish({ type: "todo.created.v1", todo });

    return todo;
  }

  /**
   * Deletes a todo in the trash for good. The log keeps its title. The open streams learn only that something changed,
   * because everyone can read them and the trash is for administrators.
   */
  public purge(id: string): RemovedTodo {
    const todo = this.getTrashed(id);
    this.trash.delete(id);
    this.activity.record("purged", todo);
    this.events.publish({ type: "todos.changed.v1" });

    return { id: todo.id };
  }

  /** Locks or unlocks a todo. Its content stays as it is, so `updatedAt` does too. Doing it twice changes nothing. */
  public setLocked(id: string, locked: boolean): Todo {
    const current = this.service.get(id);
    if ((current.locked ?? false) === locked) return current;

    const todo: Todo = { ...current, locked };
    this.todos.save(todo);
    this.activity.record(locked ? "locked" : "unlocked", todo);
    this.events.publish({ type: "todo.updated.v1", todo });

    return todo;
  }

  /** Puts the starting data back and empties the trash. The log stays, and says that it happened. */
  public reset(): TodosReset {
    const changes = this.todos.reset();
    this.trash.clear();
    this.activity.record("reset", null);
    for (const change of changes) this.events.publish(change);
    // The trash and the log changed as well, also when no todo did.
    this.events.publish({ type: "todos.changed.v1" });

    return { total: this.todos.all().length };
  }

  /** A todo in the trash. Fails when it is not there. */
  private getTrashed(id: string): Todo {
    const todo = this.trash.find(id);
    if (todo === undefined) throw new ApiException("NOT_FOUND", "This todo is not in the trash");

    return todo;
  }
}
