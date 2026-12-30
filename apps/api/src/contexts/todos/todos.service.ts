import { randomUUID } from "node:crypto";

import { Inject, Injectable } from "@nestjs/common";
import type { CreateTodo, Page, RemovedTodo, ReplaceTodo, Todo, TodoFilters, TodoPageQuery, UpdateTodo } from "@repo/contracts";

import { Clock } from "../../platform/clock.js";
import { ApiException } from "../../platform/errors/api-exception.js";
import { ActivityLog } from "./activity-log.js";
import { TodoEvents } from "./todo-events.js";
import { TodoTrash } from "./todo-trash.js";
import { TodosRepository } from "./todos.repository.js";

/** What anyone can do with todos. Every change is logged and announced to the open streams. */
@Injectable()
export class TodosService {
  public constructor(
    @Inject(TodosRepository) private readonly todos: TodosRepository,
    @Inject(TodoEvents) private readonly events: TodoEvents,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(TodoTrash) private readonly trash: TodoTrash,
    @Inject(ActivityLog) private readonly activity: ActivityLog,
  ) {}

  /** One page of the todos that pass the filters. */
  public list(filters: TodoFilters, page: TodoPageQuery): Page<Todo> {
    return this.todos.findPage(filters, page);
  }

  /** One todo. Fails when it does not exist. */
  public get(id: string): Todo {
    const todo = this.todos.find(id);
    if (todo === undefined) throw new ApiException("NOT_FOUND", "This todo does not exist");

    return todo;
  }

  /** Adds a todo, under the caller's ID if it chose one. An ID that is taken is a conflict and changes nothing. */
  public create({ id = randomUUID(), title, done }: CreateTodo): Todo {
    if (this.todos.find(id) !== undefined) throw new ApiException("CONFLICT", "A todo with this ID already exists");
    if (this.todos.isFull()) throw new ApiException("CONFLICT", "The list is full. Remove a todo first");

    const now = this.clock.now();
    const todo: Todo = { id, title, done, createdAt: now, updatedAt: now };
    this.todos.save(todo);
    this.activity.record("created", todo);
    this.events.publish({ type: "todo.created.v1", todo });

    return todo;
  }

  /** Replaces everything about a todo that can be changed. It does not create one that is missing. */
  public replace(id: string, content: ReplaceTodo): Todo {
    return this.change(id, content);
  }

  /** Changes only the fields that were sent. */
  public update(id: string, { title, done }: UpdateTodo): Todo {
    const current = this.get(id);

    return this.change(id, { title: title ?? current.title, done: done ?? current.done });
  }

  /** Moves a todo to the trash. Removing it again fails, because to everyone but an administrator it no longer exists. */
  public remove(id: string): RemovedTodo {
    const todo = this.getUnlocked(id);
    this.todos.delete(todo.id);
    this.trash.add(todo, this.clock.now());
    this.activity.record("deleted", todo);
    this.events.publish({ type: "todo.removed.v1", id: todo.id });

    return { id: todo.id };
  }

  /** One todo that may be changed. Fails when an administrator has locked it. */
  private getUnlocked(id: string): Todo {
    const todo = this.get(id);
    if (todo.locked) throw new ApiException("CONFLICT", "This todo is locked, so it cannot be changed or deleted");

    return todo;
  }

  /** Stores new content for an existing todo and announces it. */
  private change(id: string, content: ReplaceTodo): Todo {
    const previous = this.getUnlocked(id);
    const todo: Todo = { ...previous, ...content, updatedAt: this.clock.now() };
    this.todos.save(todo);
    this.activity.record("updated", todo, previous);
    this.events.publish({ type: "todo.updated.v1", todo });

    return todo;
  }
}
