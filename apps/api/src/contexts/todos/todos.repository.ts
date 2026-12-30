import { readFile } from "node:fs/promises";

import {
  compareTodosBy,
  DEFAULT_TODO_ORDER,
  DEFAULT_TODO_SORT,
  lastPageNumber,
  type Page,
  type Todo,
  type TodoChange,
  type TodoFilters,
  type TodoPageQuery,
  TodoSchema,
} from "@repo/contracts";
import { z } from "zod";

import { decodeCursor, pageOf } from "../../platform/pagination/cursor.js";
import { compareTodos, type TodoPosition, TodoPositionSchema } from "./todo-cursor.js";

/** How many todos fit in memory. */
export const MAX_TODOS = 1000;

const SeedSchema = z
  .array(TodoSchema)
  .max(MAX_TODOS)
  .refine((todos): boolean => new Set(todos.map(({ id }): string => id)).size === todos.length, { error: "IDs must be unique" });

/** Reads the todos the API starts with. A file that does not match the contract stops the application from starting. */
export async function readSeed(file: URL): Promise<Todo[]> {
  return SeedSchema.parse(JSON.parse(await readFile(file, "utf8")));
}

/** Whether a todo passes every filter that is set. */
function matches({ title, done }: Todo, filters: TodoFilters): boolean {
  if (filters.done !== undefined && filters.done !== done) return false;
  return filters.text === undefined || title.toLowerCase().includes(filters.text.toLowerCase());
}

/** The todos after the cursor, newest first. */
function pageAfter(todos: readonly Todo[], { cursor, limit }: TodoPageQuery): Page<Todo> {
  const start = cursor === undefined ? undefined : decodeCursor(TodoPositionSchema, cursor);
  const found = todos.filter((todo): boolean => start === undefined || compareTodos(todo, start) > 0).toSorted(compareTodos);

  return pageOf(found, limit, ({ createdAt, id }): TodoPosition => ({ createdAt, id }));
}

/** The page with this number, in the order that was asked for. A number past the end gives the last page. */
function numberedPage(
  todos: readonly Todo[],
  { page, limit, sort = DEFAULT_TODO_SORT, order = DEFAULT_TODO_ORDER }: TodoPageQuery & { readonly page: number },
): Page<Todo> {
  const start = (Math.min(page, lastPageNumber(todos.length, limit)) - 1) * limit;
  const data = todos.toSorted(compareTodosBy(sort, order)).slice(start, start + limit);

  return { data, meta: { nextCursor: null, limit, total: todos.length } };
}

/** Holds the todos in memory, in place of a database. Changes are lost when the process stops. */
export class TodosRepository {
  private readonly todos: Map<string, Todo>;

  public constructor(private readonly seed: readonly Todo[]) {
    this.todos = new Map(seed.map((todo): [string, Todo] => [todo.id, todo]));
  }

  /** Whether there is no room for another todo. */
  public isFull(): boolean {
    return this.todos.size >= MAX_TODOS;
  }

  /** Every todo, in no particular order. */
  public all(): Todo[] {
    return [...this.todos.values()];
  }

  /** The todo with this ID, if there is one. */
  public find(id: string): Todo | undefined {
    return this.todos.get(id);
  }

  /** One page of the todos that pass the filters: the one with the number that was asked for, or else the next by cursor. */
  public findPage(filters: TodoFilters, query: TodoPageQuery): Page<Todo> {
    const matching = this.all().filter((todo): boolean => matches(todo, filters));

    return query.page === undefined ? pageAfter(matching, query) : numberedPage(matching, { ...query, page: query.page });
  }

  /** Adds a todo, or puts it in the place of the one with the same ID. */
  public save(todo: Todo): void {
    this.todos.set(todo.id, todo);
  }

  /** Removes a todo. */
  public delete(id: string): void {
    this.todos.delete(id);
  }

  /** Goes back to the todos it started with, and returns what that changed. Removals come first, so no list overflows. */
  public reset(): TodoChange[] {
    const before = new Map(this.todos);
    this.todos.clear();
    for (const todo of this.seed) this.save(todo);

    const removed = [...before.keys()].filter((id): boolean => !this.todos.has(id));
    // Changing a todo replaces the object, so one that is still the same object has not changed.
    const changed = this.seed.filter((todo): boolean => before.get(todo.id) !== todo);

    return [
      ...removed.map((id): TodoChange => ({ type: "todo.removed.v1", id })),
      ...changed.map((todo): TodoChange => ({ type: before.has(todo.id) ? "todo.updated.v1" : "todo.created.v1", todo })),
    ];
  }
}
