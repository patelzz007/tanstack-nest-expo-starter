import {
  compareTodosBy,
  DEFAULT_TODO_ORDER,
  DEFAULT_TODO_SORT,
  lastPageNumber,
  type Page,
  type TodoFilters,
  type TodoPageQuery,
} from "@repo/contracts";

import { decodeCursor, pageOf } from "../../../platform/pagination/cursor.js";
import type { TodoReader } from "../application/ports/todo-readers.js";
import type { StartingTodos, TodoRepository } from "../application/ports/todo-repository.js";
import type { Todo } from "../domain/todo.js";
import { compareTodos, type TodoPosition, TodoPositionSchema } from "./todo-position.js";
import { MAX_TODOS, type TodoRecord, toRecord, toTodo } from "./todo-records.js";

/** Whether a todo passes every filter that is set. */
function matches({ title, done }: TodoRecord, filters: TodoFilters): boolean {
  if (filters.done !== undefined && filters.done !== done) return false;
  return filters.text === undefined || title.toLowerCase().includes(filters.text.toLowerCase());
}

/** The todos after the cursor, newest first. */
function pageAfter(todos: readonly TodoRecord[], { cursor, limit }: TodoPageQuery): Page<TodoRecord> {
  const start = cursor === undefined ? undefined : decodeCursor(TodoPositionSchema, cursor);
  const found = todos.filter((todo): boolean => start === undefined || compareTodos(todo, start) > 0).toSorted(compareTodos);

  return pageOf(found, limit, ({ createdAt, id }): TodoPosition => ({ createdAt, id }));
}

/** The page with this number, in the order that was asked for. A number past the end gives the last page. */
function numberedPage(
  todos: readonly TodoRecord[],
  { page, limit, sort = DEFAULT_TODO_SORT, order = DEFAULT_TODO_ORDER }: TodoPageQuery & { readonly page: number },
): Page<TodoRecord> {
  const start = (Math.min(page, lastPageNumber(todos.length, limit)) - 1) * limit;
  const data = todos.toSorted(compareTodosBy(sort, order)).slice(start, start + limit);

  return { data, meta: { nextCursor: null, limit, total: todos.length } };
}

/**
 * Holds the list in memory, in place of a database: the write side as aggregates, the read side as the records
 * themselves. Changes are lost when the process stops. Every method finishes before it returns, so no use case is
 * interleaved with another.
 */
export class InMemoryTodos implements TodoRepository, StartingTodos, TodoReader {
  /** By ID, in the order in which they were first stored. */
  private readonly records: Map<string, TodoRecord>;

  public constructor(private readonly seed: readonly TodoRecord[]) {
    this.records = new Map(seed.map((record): [string, TodoRecord] => [record.id, record]));
  }

  /** The todo with this ID, if there is one. */
  public find(id: string): Todo | undefined {
    const record = this.records.get(id);
    return record === undefined ? undefined : toTodo(record);
  }

  /** Whether there is room for another todo. */
  public hasRoom(): boolean {
    return this.records.size < MAX_TODOS;
  }

  /** Adds a todo, or puts it in the place of the one with the same ID. */
  public save(todo: Todo): void {
    this.records.set(todo.id, toRecord(todo));
  }

  /** Removes a todo. */
  public delete(id: string): void {
    this.records.delete(id);
  }

  /** Every todo, in the order in which they were first stored. */
  public all(): Todo[] {
    return this.snapshot().map((record): Todo => toTodo(record));
  }

  /** Makes these the only todos, in this order. */
  public replaceAll(todos: readonly Todo[]): void {
    this.records.clear();
    for (const todo of todos) this.save(todo);
  }

  /** New aggregates of the todos it started with. */
  public load(): Todo[] {
    return this.seed.map((record): Todo => toTodo(record));
  }

  /** The stored todo with this ID, if there is one. */
  public byId(id: string): TodoRecord | undefined {
    return this.records.get(id);
  }

  /** One page of the todos that pass the filters: the one with the number that was asked for, or else the next by cursor. */
  public page(filters: TodoFilters, query: TodoPageQuery): Page<TodoRecord> {
    const matching = this.snapshot().filter((todo): boolean => matches(todo, filters));

    return query.page === undefined ? pageAfter(matching, query) : numberedPage(matching, { ...query, page: query.page });
  }

  /** Every stored todo, in the order in which they were first stored. */
  public snapshot(): TodoRecord[] {
    return [...this.records.values()];
  }
}
